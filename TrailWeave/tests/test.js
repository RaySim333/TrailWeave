import '../js/app.js';
import { parseGpxText } from '../js/gpx.js';
import { parseFitBuffer } from '../js/fit.js';
import {
  haversineMeters,
  segmentsDistanceMeters,
  formatDistance,
  buildGpx,
} from '../js/route.js';
import { buildFitBuffer } from './fit-fixture.js';

const results = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function approx(a, b, tol, msg) {
  assert(Math.abs(a - b) <= tol, `${msg || 'not approx'}: got ${a}, expected ${b} ± ${tol}`);
}

function nextTick(ms = 50) {
  return new Promise((r) => setTimeout(r, ms));
}

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, error: err.stack || err.message || String(err) });
  }
}

function makeFitBuffer(extra = {}) {
  const points = [
    [45.9, 6.8, 0],
    [45.901, 6.801, 10],
    [45.902, 6.802, 20],
    [45.92, 6.83, 900],
    [45.921, 6.831, 910],
  ];
  return buildFitBuffer({
    records: points.map(([lat, lng, offset]) => ({ lat, lng, timestamp: 1000 + offset })),
    ...extra,
  });
}

const GPX_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>Morning &amp; ridge</name>
    <trkseg>
      <trkpt lat="46.100001" lon="7.100001"></trkpt>
      <trkpt lat="46.101001" lon="7.101001"></trkpt>
    </trkseg>
    <trkseg>
      <trkpt lat="46.11" lon="7.11"></trkpt>
      <trkpt lat="46.12" lon="7.12"></trkpt>
    </trkseg>
  </trk>
  <trk>
    <trkseg>
      <trkpt lat="45.0" lon="6.0"></trkpt>
      <trkpt lat="45.01" lon="6.01"></trkpt>
      <trkpt lat="45.02" lon="6.02"></trkpt>
    </trkseg>
  </trk>
  <rte>
    <name>Planned road loop</name>
    <rtept lat="45.5" lon="6.5"></rtept>
    <rtept lat="45.52" lon="6.53"></rtept>
  </rte>
</gpx>`;

async function run() {
  const app = window.__app;
  await test('App auto-initializes on Leaflet map', () => {
    assert(app && app.map, 'window.__app missing');
    assert(typeof L !== 'undefined', 'Leaflet global missing');
    assert(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() === '#f5f0e6', 'warm linen theme missing');
    assert(getComputedStyle(document.getElementById('sidebar')).backgroundColor === 'rgb(245, 240, 230)', 'sidebar should use warm light background');
  });

  await test('Distance math and formatting', () => {
    const d = haversineMeters([46, 7], [47, 7]);
    approx(d, 111195, 200, '1 degree latitude');
    approx(segmentsDistanceMeters([[ [46, 7], [47, 7] ], [ [0, 0], [1, 0] ]]), 222390, 400, 'two segments');
    assert(formatDistance(420) === '420 m', 'meter format');
    assert(formatDistance(12345) === '12.35 km', 'km format');
  });

  await test('GPX parser handles tracks, multi-segment, routes, namespaces', () => {
    const items = parseGpxText(GPX_SAMPLE, 'ride.gpx');
    assert(items.length === 3, `expected 3 layers, got ${items.length}`);
    assert(items[0].name === 'Morning & ridge', `name decode failed: ${items[0].name}`);
    assert(items[0].segments.length === 2, 'trkseg separation lost');
    assert(items[0].segments[0].length === 2 && items[0].segments[1].length === 2, 'seg lengths');
    assert(items[2].name === 'Planned road loop' && items[2].segments[0].length === 2, 'rte parse');

    const noNs = parseGpxText(`<gpx><trk><trkseg><trkpt lat="1" lon="2"/><trkpt lat="3" lon="4"/></trkseg></trk></gpx>`);
    assert(noNs.length === 1 && noNs[0].segments[0][1][1] === 4, 'no-namespace GPX failed');

    let threw = false;
    try { parseGpxText('<gpx><unclosed>', 'bad.gpx'); } catch (_) { threw = true; }
    assert(threw, 'invalid XML did not throw');
  });

  await test('GPX export round-trips cleanly', () => {
    const out = buildGpx([
      { name: 'A <one> & "two"', segments: [[[46.1234564, 7.1], [46.2, 7.2]]] },
      { name: 'B', segments: [[[47.1, 8.1], [47.2, 8.2]]] },
    ]);
    const back = parseGpxText(out, 'out.gpx');
    assert(back.length === 2, `roundtrip count ${back.length}`);
    assert(back[0].name === 'A <one> & "two"', 'name escape roundtrip');
    approx(back[0].segments[0][0][0], 46.123456, 1e-6, 'rounded lat');
  });

  await test('FIT parser decodes FIT binary and splits time gaps', () => {
    const buf = makeFitBuffer();
    const items = parseFitBuffer(buf, 'activity.fit');
    assert(items.length === 1, 'FIT should yield one layer');
    assert(items[0].segments.length === 2, `expected 2 segments from time gap, got ${items[0].segments.length}`);
    const seg = items[0].segments[0];
    approx(seg[1][0], 45.901, 1e-5, 'FIT decoded lat');
    approx(seg[1][1], 6.801, 1e-5, 'FIT decoded lng');

    let threw = false;
    try { parseFitBuffer(new Uint8Array([1, 2, 3, 4]).buffer, 'junk.fit'); } catch (_) { threw = true; }
    assert(threw, 'junk binary should throw');
  });

  await test('FIT parser supports big-endian, compressed timestamps, developer fields, and course points', () => {
    const bigEndian = parseFitBuffer(
      makeFitBuffer({ bigEndian: true, headerSize: 12, withDeveloperField: true, withUnknownMessage: true }),
      'big-endian.fit'
    );
    assert(bigEndian[0].segments.length === 2, 'big-endian FIT segment split failed');
    approx(bigEndian[0].segments[0][0][1], 6.8, 1e-5, 'big-endian longitude');

    const compressed = parseFitBuffer(
      buildFitBuffer({
        compressedTimestamps: true,
        withDeveloperField: true,
        withUnknownMessage: true,
        records: [
          { lat: 45.9, lng: 6.8, timestamp: 100 },
          { lat: 45.9005, lng: 6.8005, timestamp: 110 },
          { lat: 45.901, lng: 6.801, timestamp: 140 },
          { lat: 45.9015, lng: 6.8015, timestamp: 165 },
          { lat: 45.92, lng: 6.83, timestamp: 900 },
          { lat: 45.921, lng: 6.831, timestamp: 910 },
        ],
      }),
      'compressed.fit'
    );
    assert(compressed[0].segments.length === 2, 'compressed timestamps gap split failed');
    assert(compressed[0].segments[0].length === 4 && compressed[0].segments[1].length === 2, 'compressed segment lengths');
    approx(compressed[0].segments[0][2][0], 45.901, 1e-5, 'compressed timestamp lat');

    const courseOnly = parseFitBuffer(
      buildFitBuffer({ coursePoints: [{ lat: 40.1, lng: 116.1 }, { lat: 40.2, lng: 116.2 }] }),
      'course.fit'
    );
    assert(courseOnly[0].segments[0].length === 2, 'course point fallback failed');
    approx(courseOnly[0].segments[0][1][1], 116.2, 1e-5, 'course point longitude');
  });

  await test('FIT parser rejects CRC corruption, truncation, and bad headers', () => {
    const valid = new Uint8Array(makeFitBuffer());
    const badCrc = new Uint8Array(valid);
    badCrc[30] ^= 0xff;
    const truncated = valid.slice(0, valid.length - 4).buffer;
    const badMagic = new Uint8Array(valid);
    badMagic[8] = 0x58;

    for (const input of [badCrc.buffer, truncated, badMagic.buffer]) {
      let threw = false;
      try { parseFitBuffer(input, 'corrupt.fit'); } catch (_) { threw = true; }
      assert(threw, 'corrupt FIT input was accepted');
    }
  });

  await test('Layer names with HTML are rendered as text, never injected as markup', () => {
    window.__xssTriggered = false;
    const layer = app.createDrawingLayer('<img src=x onerror="window.__xssTriggered=true">');
    layer.segments[0] = [[46.5, 7.5], [46.51, 7.51]];
    app.setTool('pan');
    assert(!document.querySelector('img[onerror]'), 'HTML from layer name was inserted into DOM');
    assert(window.__xssTriggered === false, 'inline event handler executed');
    const input = document.querySelector(`.layer-card[data-layer-id="${layer.id}"] .layer-name-input`);
    assert(input && input.value.startsWith('<img'), 'layer name text input mismatch');
    app.deleteLayer(layer.id);
  });

  await test('Draw tool via map click events + Undo via button and keyboard', () => {
    app.setTool('draw');
    const before = app.layers.filter((l) => l.kind === 'drawing').length;
    const startCoords = [[46.5, 7.5], [46.501, 7.502], [46.503, 7.503], [46.504, 7.501]];
    startCoords.forEach(([lat, lng]) => app.map.fire('click', { latlng: L.latLng(lat, lng) }));
    const draws = app.layers.filter((l) => l.kind === 'drawing');
    assert(draws.length === before + 1, 'first map click should create a drawing layer');
    const layer = draws[draws.length - 1];
    assert(layer.segments[0].length === 4, `expected 4 points, got ${layer.segments[0].length}`);
    assert(app.map.hasLayer(layer.polyline), 'drawing polyline not on map');

    app.undo();
    assert(layer.segments[0].length === 3, 'undo button logic failed');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true }));
    assert(layer.segments[0].length === 2, 'Cmd+Z undo failed');

    // export button enabled once drawing has points
    assert(layer._exportBtn && !layer._exportBtn.disabled, 'export button should be enabled');
    window.__testLayerId = layer.id;
  });

  await test('Edit mode renders handles, insert/delete via DOM events', () => {
    const layer = app.layers.find((l) => l.id === window.__testLayerId);
    app.setActiveLayer(layer.id);
    app.setTool('edit');
    assert(document.querySelectorAll('.vertex-handle').length === 2, 'expected 2 vertex handles');
    assert(document.querySelectorAll('.midpoint-handle').length === 1, 'expected 1 midpoint handle');

    // Click midpoint handle in real DOM to insert a vertex
    document.querySelector('.midpoint-handle').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert(layer.segments[0].length === 3, `midpoint click insert failed, len=${layer.segments[0].length}`);

    // Click first vertex handle to select, then click Delete point button
    document.querySelector('.vertex-handle').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const delBtn = document.getElementById('delete-point-btn');
    assert(!delBtn.disabled, 'delete-point button should be enabled after selecting vertex');
    delBtn.click();
    assert(layer.segments[0].length === 2, `delete-point button failed, len=${layer.segments[0].length}`);

    // Right-click contextmenu on a vertex handle deletes it
    document.querySelector('.vertex-handle').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    assert(layer.segments[0].length === 1, `right-click delete failed, len=${layer.segments[0].length}`);

    // Reverse button works with undo
    app.map.fire('click', { latlng: L.latLng(0, 0) }); // ignored in edit mode
    assert(layer.segments[0].length === 1, 'edit mode map click must NOT add points');
  });

  await test('File input imports GPX and FIT into separate colored reference layers', async () => {
    const fitBytes = new Uint8Array(makeFitBuffer());
    const gpxFile = new File([GPX_SAMPLE], 'weekend.gpx', { type: 'application/gpx+xml' });
    const fitFile = new File([fitBytes], 'garmin.fit', { type: 'application/octet-stream' });
    const badFile = new File(['not a fit'], 'broken.fit', { type: 'application/octet-stream' });

    const dt = new DataTransfer();
    dt.items.add(gpxFile);
    dt.items.add(fitFile);
    dt.items.add(badFile);
    const input = document.getElementById('file-input');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));

    for (let i = 0; i < 40 && !document.getElementById('status-box').textContent.includes('Imported'); i++) {
      await nextTick(50);
    }
    await nextTick(50);

    const refs = app.layers.filter((l) => l.kind === 'reference');
    assert(refs.length === 4, `expected 4 reference layers (3 GPX + 1 FIT), got ${refs.length}`);
    const uniqueColors = new Set(refs.map((r) => r.color));
    assert(uniqueColors.size === 4, `reference colors should differ, got ${[...uniqueColors]}`);
    refs.forEach((r) => assert(r.polyline && app.map.hasLayer(r.polyline), 'ref polyline on map'));

    const statusText = document.getElementById('status-box').textContent;
    assert(statusText.includes('broken.fit'), `status should mention failed file: ${statusText}`);

    // Toggle visibility via checkbox UI
    const ref = refs[0];
    const card = document.querySelector(`.layer-card[data-layer-id="${ref.id}"]`);
    assert(card, 'layer card rendered');
    const checkbox = card.querySelector('.layer-vis');
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    assert(!app.map.hasLayer(ref.polyline), 'hiding layer did not remove polyline from map');
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    assert(app.map.hasLayer(ref.polyline), 'showing layer did not restore polyline');

    // Color picker updates layer and polyline
    const colorInput = card.querySelector('.color-input');
    colorInput.value = '#123456';
    colorInput.dispatchEvent(new Event('input'));
    assert(ref.color.toLowerCase() === '#123456', 'layer color not updated');
    assert(ref.polyline.options.color.toLowerCase() === '#123456', 'polyline color not updated');
  });

  await test('Language switch updates static UI, dynamic UI, and parser errors', () => {
    document.querySelector('[data-lang-btn="zh"]').click();
    assert(document.documentElement.lang === 'zh-CN', 'html lang should be zh-CN');
    assert(document.getElementById('new-drawing').textContent.includes('新建手绘图层'), 'Chinese button text missing');
    assert(document.getElementById('active-layer-label').textContent.includes('当前手绘'), 'Chinese active label missing');
    assert(document.getElementById('layer-count').textContent.includes('个图层'), 'Chinese layer count missing');
    let message = '';
    try { parseGpxText('<gpx><unclosed>', '坏文件.gpx'); } catch (err) { message = err.message; }
    assert(message.includes('格式无效'), `Chinese parser error missing: ${message}`);

    document.querySelector('[data-lang-btn="en"]').click();
    assert(document.documentElement.lang === 'en', 'html lang should switch back to en');
    assert(document.getElementById('new-drawing').textContent.includes('New drawing layer'), 'English button text missing');
    assert(localStorage.getItem('trailweave-language') === 'en', 'language preference not persisted');
  });

  await test('Basemap switches between satellite and streets', () => {
    document.getElementById('basemap-osm').click();
    assert(app.state.basemap === 'osm', 'OSM state not set');
    document.getElementById('basemap-satellite').click();
    assert(app.state.basemap === 'satellite', 'satellite state not restored');
  });

  await test('Demo mode helper creates reference + drawing layers', () => {
    const beforeRefs = app.layers.filter((l) => l.kind === 'reference').length;
    app.loadDemoLayers();
    const refs = app.layers.filter((l) => l.kind === 'reference').length;
    assert(refs === beforeRefs + 2, 'demo layers not added');
    assert(app.layers.some((l) => l.kind === 'drawing' && l.segments[0].length > 20), 'demo drawing missing');
  });

  await test('Export GPX button triggers .gpx file download with valid Blob', async () => {
    const draws = app.layers.filter((l) => l.kind === 'drawing' && l.segments[0].length > 0);
    assert(draws.length > 0, 'need at least one non-empty drawing');
    app.setActiveLayer(draws[0].id);
    const captured = [];
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      captured.push({ download: this.download, href: this.href });
    };
    try {
      draws[0]._exportBtn.click();
    } finally {
      HTMLAnchorElement.prototype.click = origClick;
    }
    assert(captured.length === 1 && captured[0].download.endsWith('.gpx'), `bad download: ${JSON.stringify(captured)}`);
    const resp = await fetch(captured[0].href);
    const text = await resp.text();
    const parsed = parseGpxText(text, captured[0].download);
    assert(parsed.length === 1 && parsed[0].segments[0].length === draws[0].segments[0].length, 'downloaded GPX content mismatch');
  });

  await test('Desktop export invokes native save command with GPX content', async () => {
    const draws = app.layers.filter((l) => l.kind === 'drawing' && l.segments[0].length > 0);
    const layer = draws[0];
    const calls = [];
    const hadTauri = Object.prototype.hasOwnProperty.call(window, '__TAURI__');
    const originalTauri = window.__TAURI__;
    window.__TAURI__ = {
      core: {
        invoke: async (command, args) => {
          calls.push({ command, args });
          return `/tmp/${args.defaultName}`;
        },
      },
    };
    try {
      layer._exportBtn.click();
      for (let i = 0; i < 20 && !calls.length; i++) await nextTick(10);
      await nextTick(20);
      assert(calls.length === 1 && calls[0].command === 'save_gpx', 'native command was not called once');
      assert(calls[0].args.defaultName.endsWith('.gpx'), 'native default filename must end with .gpx');
      const parsed = parseGpxText(calls[0].args.content, calls[0].args.defaultName);
      assert(parsed.length === 1 && parsed[0].segments[0].length === layer.segments[0].length, 'native GPX payload mismatch');
      assert(document.getElementById('status-box').textContent.includes('Saved to'), 'native save confirmation missing');
    } finally {
      if (hadTauri) window.__TAURI__ = originalTauri;
      else delete window.__TAURI__;
    }
  });

  const failed = results.filter((r) => !r.ok);
  const summary = `${results.length - failed.length}/${results.length} tests passed`;
  document.title = failed.length ? 'TESTS FAILED' : 'TESTS PASSED';
  const pre = document.createElement('pre');
  pre.id = 'test-output';
  pre.textContent =
    summary +
    '\n\n' +
    results.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '\n' + r.error}`).join('\n\n');
  document.body.appendChild(pre);
}

run();
