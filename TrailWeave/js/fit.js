import { t } from './i18n.js';

const SEMICIRCLE_TO_DEG = 180 / 2147483648;
const GAP_SPLIT_SECONDS = 300;
const FIT_CRC_POLY = 0xa001;
const INVALID_SINT32 = 0x7fffffff;
const INVALID_UINT32 = 0xffffffff;

const GLOBAL_MESG_RECORD = 20;
const GLOBAL_MESG_COURSE_POINT = 32;
const RECORD_POSITION_LAT_FIELD = 0;
const RECORD_POSITION_LONG_FIELD = 1;
const RECORD_TIMESTAMP_FIELD = 253;
const COURSE_TIMESTAMP_FIELD = 1;
const COURSE_POSITION_LAT_FIELD = 2;
const COURSE_POSITION_LONG_FIELD = 3;

const CRC_TABLE = (() => {
  const table = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ FIT_CRC_POLY : crc >>> 1;
    }
    table[i] = crc;
  }
  return table;
})();

function crc16(bytes, start, end) {
  let crc = 0;
  for (let i = start; i < end; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff];
  }
  return crc;
}

function invalidFile(sourceName) {
  return new Error(t('errInvalidFit', { name: sourceName }));
}

function toCoord(latRaw, lngRaw) {
  if (latRaw === undefined || lngRaw === undefined) return null;
  if (latRaw === INVALID_SINT32 || lngRaw === INVALID_SINT32 || latRaw === -1 || lngRaw === -1) return null;
  const lat = latRaw * SEMICIRCLE_TO_DEG;
  const lng = lngRaw * SEMICIRCLE_TO_DEG;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
}

function parseFitMessages(bytes, sourceName) {
  if (bytes.length < 14 || bytes[0] < 12 || bytes[0] > bytes.length - 2) {
    throw invalidFile(sourceName);
  }
  const headerSize = bytes[0];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes[8] !== 0x2e ||
    bytes[9] !== 0x46 ||
    bytes[10] !== 0x49 ||
    bytes[11] !== 0x54
  ) {
    throw invalidFile(sourceName);
  }

  const dataSize = view.getUint32(4, true);
  const dataEnd = headerSize + dataSize;
  if (dataEnd + 2 > bytes.length) throw invalidFile(sourceName);

  if (
    headerSize === 14 &&
    (bytes[12] !== 0 || bytes[13] !== 0) &&
    crc16(bytes, 0, 12) !== view.getUint16(12, true)
  ) {
    throw invalidFile(sourceName);
  }
  if (crc16(bytes, 0, dataEnd) !== view.getUint16(dataEnd, true)) {
    throw invalidFile(sourceName);
  }

  const definitions = new Array(16).fill(null);
  const records = [];
  const coursePoints = [];
  let offset = headerSize;
  let lastTimestamp = null;

  const readDataMessage = (def, compressedOffset) => {
    const isRecord = def.globalMsgNum === GLOBAL_MESG_RECORD;
    const isCoursePoint = def.globalMsgNum === GLOBAL_MESG_COURSE_POINT;
    const latField = isRecord ? RECORD_POSITION_LAT_FIELD : COURSE_POSITION_LAT_FIELD;
    const lngField = isRecord ? RECORD_POSITION_LONG_FIELD : COURSE_POSITION_LONG_FIELD;
    const timeField = isRecord ? RECORD_TIMESTAMP_FIELD : COURSE_TIMESTAMP_FIELD;

    let latRaw;
    let lngRaw;
    let timestamp;
    for (const field of def.fields) {
      const skipTimestamp = compressedOffset !== null && field.num === timeField;
      const fieldBytes = skipTimestamp ? 0 : field.size;
      if (offset + fieldBytes > dataEnd) throw invalidFile(sourceName);
      if (!skipTimestamp && field.size === 4 && (isRecord || isCoursePoint)) {
        if (field.num === latField) {
          latRaw = view.getInt32(offset, def.littleEndian);
        } else if (field.num === lngField) {
          lngRaw = view.getInt32(offset, def.littleEndian);
        } else if (field.num === timeField) {
          const value = view.getUint32(offset, def.littleEndian);
          if (value !== INVALID_UINT32) timestamp = value;
        }
      }
      offset += fieldBytes;
    }
    for (const field of def.devFields) {
      if (offset + field.size > dataEnd) throw invalidFile(sourceName);
      offset += field.size;
    }

    if (compressedOffset !== null && isRecord) {
      if (lastTimestamp === null) {
        timestamp = undefined;
      } else {
        timestamp = (lastTimestamp & 0xffffffe0) + compressedOffset;
        if (compressedOffset < (lastTimestamp & 0x1f)) timestamp += 0x20;
      }
    }
    if (timestamp !== undefined && isRecord) lastTimestamp = timestamp;

    if (isRecord) {
      const coord = toCoord(latRaw, lngRaw);
      if (coord) records.push({ coord, timestamp });
    } else if (isCoursePoint) {
      const coord = toCoord(latRaw, lngRaw);
      if (coord) coursePoints.push(coord);
    }
  };

  while (offset < dataEnd) {
    const recordHeader = bytes[offset++];
    if (recordHeader & 0x80) {
      const def = definitions[(recordHeader >>> 5) & 0x03];
      if (!def) throw invalidFile(sourceName);
      readDataMessage(def, recordHeader & 0x1f);
      continue;
    }

    const localNum = recordHeader & 0x0f;
    if (recordHeader & 0x40) {
      if (offset + 5 > dataEnd) throw invalidFile(sourceName);
      const littleEndian = bytes[offset + 1] !== 1;
      const globalMsgNum = littleEndian
        ? view.getUint16(offset + 2, true)
        : view.getUint16(offset + 2, false);
      const numFields = bytes[offset + 4];
      offset += 5;
      if (offset + numFields * 3 > dataEnd) throw invalidFile(sourceName);

      const fields = [];
      for (let i = 0; i < numFields; i++) {
        fields.push({
          num: bytes[offset],
          size: bytes[offset + 1],
          baseType: bytes[offset + 2],
        });
        offset += 3;
      }

      const devFields = [];
      if (recordHeader & 0x20) {
        if (offset >= dataEnd) throw invalidFile(sourceName);
        const numDevFields = bytes[offset++];
        if (offset + numDevFields * 3 > dataEnd) throw invalidFile(sourceName);
        for (let i = 0; i < numDevFields; i++) {
          devFields.push({
            num: bytes[offset],
            size: bytes[offset + 1],
          });
          offset += 3;
        }
      }

      definitions[localNum] = { globalMsgNum, littleEndian, fields, devFields };
      continue;
    }

    const def = definitions[localNum];
    if (!def) throw invalidFile(sourceName);
    readDataMessage(def, null);
  }

  if (offset !== dataEnd) throw invalidFile(sourceName);
  return { records, coursePoints };
}

export function parseFitBuffer(arrayBuffer, sourceName = 'import.fit') {
  let bytes;
  if (arrayBuffer instanceof ArrayBuffer) {
    bytes = new Uint8Array(arrayBuffer);
  } else if (ArrayBuffer.isView(arrayBuffer)) {
    bytes = new Uint8Array(arrayBuffer.buffer, arrayBuffer.byteOffset, arrayBuffer.byteLength);
  } else {
    throw invalidFile(sourceName);
  }

  const { records, coursePoints } = parseFitMessages(bytes, sourceName);
  const baseName = sourceName.replace(/\.fit$/i, '');

  if (records.length >= 2) {
    const segments = [[]];
    let prevTime = null;
    for (const r of records) {
      const lastSeg = segments[segments.length - 1];
      if (
        lastSeg.length > 0 &&
        prevTime !== null &&
        r.timestamp !== undefined &&
        r.timestamp - prevTime > GAP_SPLIT_SECONDS
      ) {
        segments.push([]);
      }
      segments[segments.length - 1].push(r.coord);
      if (r.timestamp !== undefined) prevTime = r.timestamp;
    }
    return [
      {
        name: baseName,
        source: sourceName,
        segments: segments.filter((s) => s.length > 0),
      },
    ];
  }

  if (coursePoints.length >= 2) {
    return [
      {
        name: `${baseName}${t('coursePointsSuffix')}`,
        source: sourceName,
        segments: [coursePoints],
      },
    ];
  }

  throw new Error(t('errNoFitGps', { name: sourceName, detail: '' }));
}
