const CRC_TABLE = (() => {
  const table = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    }
    table[i] = crc;
  }
  return table;
})();

function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  }
  return crc;
}

class ByteWriter {
  constructor(littleEndian = true) {
    this.bytes = [];
    this.littleEndian = littleEndian;
  }

  u8(value) {
    this.bytes.push(value & 0xff);
  }

  u16(value) {
    if (this.littleEndian) {
      this.u8(value);
      this.u8(value >>> 8);
    } else {
      this.u8(value >>> 8);
      this.u8(value);
    }
  }

  u32(value) {
    if (this.littleEndian) {
      this.u16(value & 0xffff);
      this.u16(Math.floor(value / 65536) & 0xffff);
    } else {
      this.u16(Math.floor(value / 65536) & 0xffff);
      this.u16(value & 0xffff);
    }
  }

  raw(array) {
    for (const b of array) this.bytes.push(b & 0xff);
  }

  toUint8() {
    return new Uint8Array(this.bytes);
  }
}

function writeDefinition(writer, localNum, globalNum, fields, devFields = []) {
  writer.u8(0x40 | (devFields.length ? 0x20 : 0) | localNum);
  writer.u8(0);
  writer.u8(writer.littleEndian ? 0 : 1);
  writer.u16(globalNum);
  writer.u8(fields.length);
  for (const f of fields) {
    writer.u8(f.num);
    writer.u8(f.size);
    writer.u8(f.baseType);
  }
  if (devFields.length) {
    writer.u8(devFields.length);
    for (const f of devFields) {
      writer.u8(f.num);
      writer.u8(f.size);
      writer.u8(f.devIndex || 0);
    }
  }
}

function writeField(writer, field, value) {
  const size = field.size;
  for (let i = 0; i < size; i++) {
    const shift = writer.littleEndian ? i * 8 : (size - 1 - i) * 8;
    writer.u8(Math.floor(value / 2 ** shift));
  }
}

export function buildFitBuffer({
  records = [],
  coursePoints = [],
  bigEndian = false,
  headerSize = 14,
  compressedTimestamps = false,
  withDeveloperField = false,
  withUnknownMessage = false,
} = {}) {
  const littleEndian = !bigEndian;
  const writer = new ByteWriter(littleEndian);

  const fileIdFields = [{ num: 0, size: 1, baseType: 0 }];
  const recordFields = [
    { num: 253, size: 4, baseType: 0x85 },
    { num: 0, size: 4, baseType: 0x86 },
    { num: 1, size: 4, baseType: 0x86 },
    { num: 3, size: 1, baseType: 0x01 },
  ];
  const courseFields = [
    { num: 1, size: 4, baseType: 0x85 },
    { num: 2, size: 4, baseType: 0x86 },
    { num: 3, size: 4, baseType: 0x86 },
  ];
  const devFields = withDeveloperField ? [{ num: 0, size: 2, baseType: 0x83, devIndex: 0 }] : [];

  writeDefinition(writer, 0, 0, fileIdFields);
  writer.u8(0);
  writer.u8(4);

  const recordValueFields = recordFields.slice(1);
  writeDefinition(writer, 4, 20, recordFields, devFields);
  if (compressedTimestamps) {
    writeDefinition(writer, 1, 20, recordValueFields, devFields);
  }

  let lastTimestamp = null;
  records.forEach((r, index) => {
    const time = r.timestamp ?? 1000 + index * 10;
    const degToSemi = (deg) => Math.round((deg * 2147483648) / 180) >>> 0;
    if (compressedTimestamps && lastTimestamp !== null && time > lastTimestamp && time - lastTimestamp < 32) {
      writer.u8(0x80 | (1 << 5) | (time & 0x1f));
      lastTimestamp = (lastTimestamp & 0xffffffe0) + (time & 0x1f) + ((time & 0x1f) < (lastTimestamp & 0x1f) ? 0x20 : 0);
    } else {
      writer.u8(4);
      writeField(writer, recordFields[0], time);
      lastTimestamp = time;
    }
    for (const field of recordValueFields) {
      if (field.num === 0) writeField(writer, field, degToSemi(r.lat));
      else if (field.num === 1) writeField(writer, field, degToSemi(r.lng));
      else writer.u8(r.hr || 0);
    }
    if (withDeveloperField) writer.u16(0x1234);
  });

  if (coursePoints.length) {
    writeDefinition(writer, 2, 32, courseFields);
    for (const cp of coursePoints) {
      writer.u8(2);
      writeField(writer, courseFields[0], cp.timestamp ?? 1000);
      writeField(writer, courseFields[1], Math.round((cp.lat * 2147483648) / 180) >>> 0);
      writeField(writer, courseFields[2], Math.round((cp.lng * 2147483648) / 180) >>> 0);
    }
  }

  if (withUnknownMessage) {
    writeDefinition(writer, 3, 49, [{ num: 0, size: 4, baseType: 0x85 }]);
    writer.u8(3);
    writer.u32(12345);
  }

  const data = writer.toUint8();
  const dataSize = data.byteLength;
  const fullSize = headerSize + dataSize + 2;
  const out = new Uint8Array(fullSize);
  out[0] = headerSize;
  out[1] = 0x20;
  new DataView(out.buffer).setUint16(2, 21223, true);
  new DataView(out.buffer).setUint32(4, dataSize, true);
  out.set([0x2e, 0x46, 0x49, 0x54], 8);
  if (headerSize >= 14) {
    new DataView(out.buffer).setUint16(12, crc16(out.subarray(0, 12)), true);
  }
  out.set(data, headerSize);
  new DataView(out.buffer).setUint16(headerSize + dataSize, crc16(out.subarray(0, headerSize + dataSize)), true);
  return out.buffer;
}
