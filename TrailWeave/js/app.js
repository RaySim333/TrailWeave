import { parseGpxText } from './gpx.js';
import { parseFitBuffer } from './fit.js';
import { applyTranslations, onLanguageChange, setLanguage, t } from './i18n.js';
import {
  buildGpx,
  segmentsDistanceMeters,
  formatDistance,
  countPoints,
  safeFilename,
} from './route.js';

const STORAGE_KEY = 'trailweave-drawings-v1';
const LEGACY_STORAGE_KEY = 'route-workshop-drawings-v1';

const REF_COLORS = [
  '#d6452d', '#d9951a', '#3f8a47', '#c96b24', '#8b4f9e',
  '#b53c55', '#2d7b68', '#7d6244', '#667433', '#c23b6b',
];
const DRAW_COLORS = ['#c94f32', '#3d7a45', '#a44d78', '#c7881d', '#5f6f32'];

let idCounter = 1;
function nextId(prefix) {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

function safeColor(value, fallback = DRAW_COLORS[0]) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function validPoint(point) {
  return (
    Array.isArray(point) &&
    point.length >= 2 &&
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1]) &&
    Math.abs(point[0]) <= 90 &&
    Math.abs(point[1]) <= 180
  );
}

export function createApp() {
  applyTranslations();

  const map = L.map('map', {
    zoomControl: true,
    maxZoom: 21,
    preferCanvas: true,
    worldCopyJump: true,
  }).setView([45.92, 6.88], 12);

  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      maxNativeZoom: 18,
      maxZoom: 21,
      attribution: 'Imagery &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
    }
  ).addTo(map);

  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  });

  const labelsGroup = L.layerGroup([
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxNativeZoom: 18, maxZoom: 21, opacity: 0.9 }
    ),
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      { maxNativeZoom: 18, maxZoom: 21, opacity: 0.85 }
    ),
  ]).addTo(map);

  const handleGroup = L.layerGroup().addTo(map);

  const state = {
    layers: [],
    activeLayerId: null,
    tool: 'draw',
    selectedVertex: null,
    basemap: 'satellite',
    undoStack: [],
    refColorIdx: 0,
    drawColorIdx: 0,
    drawingCount: 0,
  };

  const els = {
    fileInput: document.getElementById('file-input'),
    loadDemo: document.getElementById('load-demo'),
    statusBox: document.getElementById('status-box'),
    basemapSat: document.getElementById('basemap-satellite'),
    basemapOsm: document.getElementById('basemap-osm'),
    toggleLabels: document.getElementById('toggle-labels'),
    labelsRow: document.getElementById('labels-row'),
    newDrawing: document.getElementById('new-drawing'),
    toolBtns: Array.from(document.querySelectorAll('.tool-btn')),
    undoBtn: document.getElementById('undo-btn'),
    reverseBtn: document.getElementById('reverse-btn'),
    clearBtn: document.getElementById('clear-btn'),
    deletePointBtn: document.getElementById('delete-point-btn'),
    toolHint: document.getElementById('tool-hint'),
    activeLabel: document.getElementById('active-layer-label'),
    layerList: document.getElementById('layer-list'),
    layerCount: document.getElementById('layer-count'),
    exportAllBtn: document.getElementById('export-all-btn'),
    mapEl: document.getElementById('map'),
    mapWrap: document.getElementById('map-wrap'),
    dropOverlay: document.getElementById('drop-overlay'),
  };

  function activeDrawing() {
    return (
      state.layers.find(
        (l) => l.id === state.activeLayerId && l.kind === 'drawing'
      ) || null
    );
  }

  function showStatus(message, ok = false) {
    els.statusBox.textContent = message;
    els.statusBox.classList.toggle('ok', ok);
    els.statusBox.classList.remove('hidden');
  }

  function setBasemap(which) {
    state.basemap = which;
    if (which === 'satellite') {
      map.removeLayer(osm);
      satellite.addTo(map);
      if (els.toggleLabels.checked) labelsGroup.addTo(map);
      els.labelsRow.style.opacity = '1';
    } else {
      map.removeLayer(satellite);
      map.removeLayer(labelsGroup);
      osm.addTo(map);
      els.labelsRow.style.opacity = '0.5';
    }
    els.basemapSat.classList.toggle('active', which === 'satellite');
    els.basemapOsm.classList.toggle('active', which === 'osm');
  }

  function syncPolyline(layer) {
    const hasPts = layer.segments.some((s) => s.length > 0);
    if (!layer.visible || !hasPts) {
      if (layer.polyline) {
        map.removeLayer(layer.polyline);
      }
      return;
    }
    const opts = {
      color: layer.color,
      weight: layer.id === state.activeLayerId ? 4 : 3,
      opacity: layer.id === state.activeLayerId ? 1 : 0.9,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    };
    if (!layer.polyline) {
      layer.polyline = L.polyline(layer.segments, opts).addTo(map);
    } else {
      layer.polyline.setLatLngs(layer.segments);
      layer.polyline.setStyle(opts);
      if (!map.hasLayer(layer.polyline)) layer.polyline.addTo(map);
    }
    if (layer.id === state.activeLayerId) layer.polyline.bringToFront();
  }

  function syncAllPolylines() {
    for (const layer of state.layers) syncPolyline(layer);
  }

  function pushUndo(layer) {
    state.undoStack.push({
      layerId: layer.id,
      points: layer.segments[0].map((p) => [p[0], p[1]]),
    });
    if (state.undoStack.length > 100) state.undoStack.shift();
  }

  function undo() {
    const entry = state.undoStack.pop();
    if (!entry) return;
    const layer = state.layers.find((l) => l.id === entry.layerId);
    if (layer && layer.kind === 'drawing') {
      layer.segments[0] = entry.points.map((p) => [p[0], p[1]]);
      if (state.activeLayerId !== layer.id) state.activeLayerId = layer.id;
      state.selectedVertex = null;
      afterDrawingChange(layer);
    }
  }

  function makeHandleIcon(layer, idx) {
    const selected =
      state.selectedVertex &&
      state.selectedVertex.layerId === layer.id &&
      state.selectedVertex.index === idx;
    const size = selected ? 17 : 13;
    return L.divIcon({
      className: 'route-marker-icon',
      html: `<div class="vertex-handle${selected ? ' selected' : ''}" style="--marker-color:${safeColor(layer.color)}"></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  function refreshHandles() {
    handleGroup.clearLayers();
    const layer = activeDrawing();
    if (!layer || state.tool !== 'edit' || !layer.visible) return;

    const pts = layer.segments[0];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const midMarker = L.marker(mid, {
        keyboard: false,
        bubblingMouseEvents: false,
        icon: L.divIcon({
          className: 'route-marker-icon',
          html: '<div class="midpoint-handle"></div>',
          iconSize: [9, 9],
          iconAnchor: [4.5, 4.5],
        }),
      });
      midMarker.bindTooltip(t('insertPointTip'), {
        direction: 'top',
        offset: [0, -6],
        className: 'point-tip',
      });
      midMarker.on('click', (e) => {
        const oe = e.originalEvent || e;
        if (oe.preventDefault) oe.preventDefault();
        if (oe.stopPropagation) oe.stopPropagation();
        insertPoint(layer.id, i + 1, mid);
      });
      handleGroup.addLayer(midMarker);
    }

    pts.forEach((p, idx) => {
      const marker = L.marker(p, {
        draggable: true,
        bubblingMouseEvents: false,
        icon: makeHandleIcon(layer, idx),
      });
      let snapshot = null;
      marker.on('dragstart', () => {
        snapshot = pts.map((c) => [c[0], c[1]]);
      });
      marker.on('drag', (e) => {
        pts[idx] = [e.latlng.lat, e.latlng.lng];
        if (layer.polyline) layer.polyline.setLatLngs(layer.segments);
        updateLayerStatsDOM(layer);
      });
      marker.on('dragend', () => {
        if (snapshot) {
          state.undoStack.push({ layerId: layer.id, points: snapshot });
        }
        state.selectedVertex = { layerId: layer.id, index: idx };
        afterDrawingChange(layer);
      });
      marker.on('contextmenu', (e) => {
        const oe = e.originalEvent || e;
        if (oe.preventDefault) oe.preventDefault();
        if (oe.stopPropagation) oe.stopPropagation();
        deletePointAt(layer.id, idx);
      });
      marker.on('click', (e) => {
        const oe = e.originalEvent || e;
        if (oe.preventDefault) oe.preventDefault();
        if (oe.stopPropagation) oe.stopPropagation();
        state.selectedVertex = { layerId: layer.id, index: idx };
        refreshHandles();
        updateToolbarUI();
      });
      handleGroup.addLayer(marker);
    });
  }

  function afterDrawingChange(layer) {
    syncPolyline(layer);
    refreshHandles();
    updateLayerStatsDOM(layer);
    updateToolbarUI();
    renderLayerCardsSelection();
    scheduleSave();
  }

  function insertPoint(layerId, index, latlngPair) {
    const layer = state.layers.find((l) => l.id === layerId);
    if (!layer || layer.kind !== 'drawing') return;
    pushUndo(layer);
    layer.segments[0].splice(index, 0, [round6(latlngPair[0]), round6(latlngPair[1])]);
    state.selectedVertex = { layerId: layer.id, index };
    afterDrawingChange(layer);
  }

  function deletePointAt(layerId, index) {
    const layer = state.layers.find((l) => l.id === layerId);
    if (!layer || layer.kind !== 'drawing') return;
    if (index < 0 || index >= layer.segments[0].length) return;
    pushUndo(layer);
    layer.segments[0].splice(index, 1);
    state.selectedVertex = null;
    afterDrawingChange(layer);
  }

  function deleteSelectedPoint() {
    if (!state.selectedVertex) return;
    const { layerId, index } = state.selectedVertex;
    deletePointAt(layerId, index);
  }

  function addPointToActive(latlng) {
    let layer = activeDrawing();
    if (!layer) {
      layer = createDrawingLayer();
    }
    pushUndo(layer);
    layer.segments[0].push([round6(latlng.lat), round6(latlng.lng)]);
    state.selectedVertex = null;
    afterDrawingChange(layer);
  }

  function createDrawingLayer(name) {
    state.drawingCount += 1;
    const layer = {
      id: nextId('draw'),
      kind: 'drawing',
      name: name || t('drawingDefault', { count: state.drawingCount }),
      source: null,
      color: DRAW_COLORS[state.drawColorIdx % DRAW_COLORS.length],
      visible: true,
      segments: [[]],
      polyline: null,
    };
    state.drawColorIdx += 1;
    state.layers.push(layer);
    state.activeLayerId = layer.id;
    state.selectedVertex = null;
    renderLayerList();
    refreshHandles();
    updateToolbarUI();
    scheduleSave();
    return layer;
  }

  function addReferenceLayer({ name, source, segments }, color) {
    const layer = {
      id: nextId('ref'),
      kind: 'reference',
      name: String(name || source || 'route'),
      source: source ? String(source) : null,
      color: safeColor(color, REF_COLORS[state.refColorIdx % REF_COLORS.length]),
      visible: true,
      segments: segments.map((s) => s.map((p) => [p[0], p[1]])),
      polyline: null,
    };
    state.refColorIdx += 1;
    state.layers.push(layer);
    syncPolyline(layer);
    return layer;
  }

  function deleteLayer(layerId) {
    const idx = state.layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    const layer = state.layers[idx];
    if (layer.polyline) map.removeLayer(layer.polyline);
    state.layers.splice(idx, 1);
    if (state.activeLayerId === layerId) {
      const nextDraw = state.layers.find((l) => l.kind === 'drawing');
      state.activeLayerId = nextDraw ? nextDraw.id : null;
    }
    if (state.selectedVertex && state.selectedVertex.layerId === layerId) {
      state.selectedVertex = null;
    }
    syncAllPolylines();
    renderLayerList();
    refreshHandles();
    updateToolbarUI();
    scheduleSave();
  }

  function setActiveLayer(layerId) {
    const layer = state.layers.find((l) => l.id === layerId);
    if (!layer || layer.kind !== 'drawing') return;
    state.activeLayerId = layer.id;
    state.selectedVertex = null;
    syncAllPolylines();
    renderLayerList();
    refreshHandles();
    updateToolbarUI();
  }

  function setTool(tool) {
    state.tool = tool;
    els.toolBtns.forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    els.mapEl.classList.toggle('tool-pan', tool === 'pan');
    els.mapEl.classList.toggle('tool-edit', tool === 'edit');
    if (tool !== 'edit') state.selectedVertex = null;
    refreshHandles();
    updateToolbarUI();
  }

  function updateToolbarUI() {
    const active = activeDrawing();
    const label = active ? active.name : t('activeNone');
    els.activeLabel.textContent = t('activeDrawingLabel', { label });
    els.undoBtn.disabled = state.undoStack.length === 0;
    els.reverseBtn.disabled = !active || active.segments[0].length < 2;
    els.clearBtn.disabled = !active || active.segments[0].length === 0;
    els.deletePointBtn.disabled = !(
      state.tool === 'edit' &&
      state.selectedVertex &&
      active &&
      state.selectedVertex.layerId === active.id
    );
    els.exportAllBtn.disabled = !state.layers.some(
      (l) => l.kind === 'drawing' && l.segments[0].length > 0
    );

    if (state.tool === 'draw') {
      els.toolHint.textContent = t('toolHintDraw');
    } else if (state.tool === 'edit') {
      els.toolHint.textContent = t('toolHintEdit');
    } else {
      els.toolHint.textContent = t('toolHintPan');
    }
  }

  function statsHtml(layer) {
    const dist = segmentsDistanceMeters(layer.segments);
    const pts = countPoints(layer.segments);
    return `${formatDistance(dist)} · ${pts.toLocaleString()} ${t('pointsUnit')}`;
  }

  function updateLayerStatsDOM(layer) {
    const el = document.querySelector(`[data-stats-for="${layer.id}"]`);
    if (el) el.textContent = statsHtml(layer);
    if (layer._exportBtn) layer._exportBtn.disabled = layer.segments[0].length === 0;
  }

  function renderLayerCardsSelection() {
    const cards = els.layerList.querySelectorAll('.layer-card');
    cards.forEach((card) => {
      card.classList.toggle('active', card.dataset.layerId === state.activeLayerId);
    });
  }

  function renderLayerList() {
    els.layerList.innerHTML = '';
    els.layerCount.textContent = t('layerCount', { count: state.layers.length });
    if (state.layers.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = t('emptyLayers');
      els.layerList.appendChild(empty);
      updateToolbarUI();
      return;
    }

    for (const layer of [...state.layers].reverse()) {
      const card = document.createElement('div');
      card.className = `layer-card${layer.id === state.activeLayerId ? ' active' : ''}`;
      card.dataset.layerId = layer.id;
      card.style.setProperty('--layer-color', layer.color);
      card.title = layer.kind === 'drawing'
        ? t('cardTitleDrawing')
        : t('cardTitleReference', { source: layer.source || 'file' });

      const top = document.createElement('div');
      top.className = 'layer-top';

      const vis = document.createElement('input');
      vis.type = 'checkbox';
      vis.className = 'layer-vis';
      vis.checked = layer.visible;
      vis.title = t('showHideLayer');
      vis.addEventListener('click', (e) => e.stopPropagation());
      vis.addEventListener('change', () => {
        layer.visible = vis.checked;
        syncPolyline(layer);
        if (layer.id === state.activeLayerId) refreshHandles();
      });

      const color = document.createElement('input');
      color.type = 'color';
      color.className = 'color-input';
      color.value = layer.color;
      color.title = t('layerColor');
      color.addEventListener('click', (e) => e.stopPropagation());
      color.addEventListener('input', () => {
        layer.color = color.value;
        card.style.setProperty('--layer-color', layer.color);
        syncPolyline(layer);
        refreshHandles();
      });

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'layer-name-input';
      nameInput.value = layer.name;
      nameInput.title = t('layerNameTitle');
      nameInput.addEventListener('click', (e) => e.stopPropagation());
      nameInput.addEventListener('input', () => {
        layer.name = nameInput.value;
        updateToolbarUI();
      });
      nameInput.addEventListener('change', scheduleSave);

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'icon-btn';
      zoomBtn.textContent = '⌖';
      zoomBtn.title = t('zoomToLayer');
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        zoomToLayer(layer);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn delete';
      delBtn.textContent = '✕';
      delBtn.title = t('removeLayer');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteLayer(layer.id);
      });

      top.append(vis, color, nameInput, zoomBtn, delBtn);

      const meta = document.createElement('div');
      meta.className = 'layer-meta';
      const left = document.createElement('span');
      const badge = document.createElement('span');
      badge.className = `badge ${layer.kind}`;
      badge.textContent = layer.kind === 'drawing' ? t('badgeDraw') : t('badgeRef');
      const statsSpan = document.createElement('span');
      statsSpan.dataset.statsFor = layer.id;
      statsSpan.textContent = statsHtml(layer);
      left.append(badge, statsSpan);

      const sourceSpan = document.createElement('span');
      sourceSpan.className = 'layer-source';
      sourceSpan.textContent = layer.source || (layer.id === state.activeLayerId ? t('activeShort') : '');
      sourceSpan.title = layer.source || '';
      meta.append(left, sourceSpan);

      card.append(top, meta);

      if (layer.kind === 'drawing') {
        const actions = document.createElement('div');
        actions.className = 'layer-actions';
        const exportBtn = document.createElement('button');
        exportBtn.type = 'button';
        exportBtn.className = 'btn';
        exportBtn.textContent = t('exportGpx');
        exportBtn.disabled = layer.segments[0].length === 0;
        layer._exportBtn = exportBtn;
        exportBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          downloadGpx([layer], `${safeFilename(layer.name)}.gpx`);
        });
        actions.appendChild(exportBtn);
        card.appendChild(actions);
        card.addEventListener('click', (e) => {
          if (e.target.closest('button, input')) return;
          setActiveLayer(layer.id);
        });
      }

      els.layerList.appendChild(card);
    }
    updateToolbarUI();
  }

  function zoomToLayer(layer) {
    const bounds = L.latLngBounds([]);
    layer.segments.forEach((seg) => seg.forEach((p) => bounds.extend(p)));
    if (bounds.isValid()) {
      map.fitBounds(bounds.pad(0.2), { maxZoom: 16 });
    }
  }

  async function importFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const errors = [];
    const added = [];
    const newBounds = L.latLngBounds([]);

    for (const file of files) {
      try {
        let items;
        if (/\.fit$/i.test(file.name)) {
          const buf = await file.arrayBuffer();
          items = parseFitBuffer(buf, file.name);
        } else {
          const text = await file.text();
          items = parseGpxText(text, file.name);
        }
        if (!items.length) {
          errors.push(t('noTracksFound', { name: file.name }));
          continue;
        }
        for (const item of items) {
          const layer = addReferenceLayer(item);
          added.push(layer);
          layer.segments.forEach((seg) => seg.forEach((p) => newBounds.extend(p)));
        }
      } catch (err) {
        errors.push(err.message || String(err));
      }
    }

    renderLayerList();
    updateToolbarUI();
    scheduleSave();

    if (added.length && newBounds.isValid()) {
      map.fitBounds(newBounds.pad(0.15), { maxZoom: 16 });
      showStatus(
        t('importedStatus', { count: added.length, fileCount: files.length }) +
          (errors.length ? `\n${t('errorListTitle')}\n${errors.join('\n')}` : ''),
        errors.length === 0
      );
    } else if (errors.length) {
      showStatus(errors.join('\n'), false);
    }
  }

  async function downloadGpx(layers, filename) {
    const content = buildGpx(layers);
    const invoke = window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke;
    if (invoke) {
      try {
        const savedPath = await invoke('save_gpx', {
          defaultName: filename,
          content,
        });
        if (savedPath) showStatus(t('exportSaved', { path: savedPath }), true);
      } catch (err) {
        showStatus(t('exportError', { message: err && err.message ? err.message : String(err) }), false);
      }
      return;
    }

    const blob = new Blob([content], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function loadDemoLayers() {
    const ref1 = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      ref1.push([
        45.918 + t * 0.035 + Math.sin(t * 14) * 0.0018,
        6.865 + t * 0.045 + Math.cos(t * 10) * 0.002,
      ]);
    }
    const ref2 = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      ref2.push([
        45.945 + t * 0.025 + Math.sin(t * 12 + 1) * 0.002,
        6.925 + t * 0.04 + Math.cos(t * 9) * 0.002,
      ]);
    }
    addReferenceLayer({ name: t('demoValley'), source: 'sample-a.gpx', segments: [ref1] });
    addReferenceLayer({ name: t('demoRidge'), source: 'sample-b.gpx', segments: [ref2] });

    const draw = createDrawingLayer(t('demoBridge'));
    draw.segments[0] = [
      [45.9408, 6.9062],
      [45.9445, 6.911],
      [45.9462, 6.9165],
      [45.945, 6.925],
      ...ref2.slice(6, 35),
    ];
    draw.color = DRAW_COLORS[0];
    syncAllPolylines();
    setTool('draw');
    renderLayerList();
    const allBounds = L.latLngBounds([]);
    state.layers.forEach((l) => l.segments.forEach((s) => s.forEach((p) => allBounds.extend(p))));
    if (allBounds.isValid()) map.fitBounds(allBounds.pad(0.2), { maxZoom: 14 });
  }

  let saveTimer = null;
  function saveNow() {
    try {
      const drawings = state.layers
        .filter((l) => l.kind === 'drawing')
        .map((l) => ({
          id: l.id,
          name: l.name,
          color: l.color,
          visible: l.visible,
          points: l.segments[0],
        }));
      const center = map.getCenter();
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          drawings,
          activeLayerId: state.activeLayerId,
          camera: { lat: center.lat, lng: center.lng, zoom: map.getZoom() },
        })
      );
    } catch (_) {
      // storage quota or disabled storage — drawings remain in memory
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 300);
  }

  function restoreSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.drawings)) return false;
      let restoredAny = false;
      const usedIds = new Set();
      for (const d of data.drawings.slice(0, 500)) {
        if (!d || typeof d !== 'object') continue;
        const id =
          typeof d.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(d.id) && !usedIds.has(d.id)
            ? d.id
            : nextId('draw');
        usedIds.add(id);
        const points = Array.isArray(d.points)
          ? d.points.filter(validPoint).slice(0, 200000).map((p) => [p[0], p[1]])
          : [];
        const layer = {
          id,
          kind: 'drawing',
          name: typeof d.name === 'string' && d.name ? d.name.slice(0, 200) : t('drawingFallback'),
          source: null,
          color: safeColor(d.color, DRAW_COLORS[state.layers.length % DRAW_COLORS.length]),
          visible: d.visible !== false,
          segments: [points],
          polyline: null,
        };
        state.layers.push(layer);
        state.drawingCount += 1;
        syncPolyline(layer);
        restoredAny = true;
      }
      if (data.activeLayerId && activeLayerExists(data.activeLayerId)) {
        state.activeLayerId = data.activeLayerId;
      } else {
        const firstDraw = state.layers.find((l) => l.kind === 'drawing');
        state.activeLayerId = firstDraw ? firstDraw.id : null;
      }
      if (
        data.camera &&
        Number.isFinite(data.camera.lat) &&
        Number.isFinite(data.camera.lng) &&
        Math.abs(data.camera.lat) <= 90 &&
        Math.abs(data.camera.lng) <= 180
      ) {
        const zoom = Number.isFinite(data.camera.zoom) ? Math.min(19, Math.max(1, data.camera.zoom)) : 12;
        map.setView([data.camera.lat, data.camera.lng], zoom);
      }
      return restoredAny;
    } catch (_) {
      return false;
    }
  }

  function activeLayerExists(id) {
    return state.layers.some((l) => l.id === id && l.kind === 'drawing');
  }

  map.on('click', (e) => {
    if (state.tool === 'draw') {
      addPointToActive(e.latlng);
    }
  });

  map.on('contextmenu', (e) => {
    if (e.originalEvent) e.originalEvent.preventDefault();
  });

  els.fileInput.addEventListener('change', () => {
    importFiles(els.fileInput.files);
    els.fileInput.value = '';
  });
  els.loadDemo.addEventListener('click', loadDemoLayers);
  els.basemapSat.addEventListener('click', () => setBasemap('satellite'));
  els.basemapOsm.addEventListener('click', () => setBasemap('osm'));
  els.toggleLabels.addEventListener('change', () => {
    if (state.basemap !== 'satellite') return;
    if (els.toggleLabels.checked) labelsGroup.addTo(map);
    else map.removeLayer(labelsGroup);
  });

  els.newDrawing.addEventListener('click', () => {
    createDrawingLayer();
    setTool('draw');
  });
  els.toolBtns.forEach((btn) => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });
  els.undoBtn.addEventListener('click', undo);
  els.reverseBtn.addEventListener('click', () => {
    const layer = activeDrawing();
    if (!layer) return;
    pushUndo(layer);
    layer.segments[0] = layer.segments[0].slice().reverse();
    state.selectedVertex = null;
    afterDrawingChange(layer);
  });
  els.clearBtn.addEventListener('click', () => {
    const layer = activeDrawing();
    if (!layer || !layer.segments[0].length) return;
    pushUndo(layer);
    layer.segments[0] = [];
    state.selectedVertex = null;
    afterDrawingChange(layer);
  });
  els.deletePointBtn.addEventListener('click', deleteSelectedPoint);
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.langBtn));
  });
  onLanguageChange(() => {
    renderLayerList();
    refreshHandles();
    updateToolbarUI();
  });
  els.exportAllBtn.addEventListener('click', () => {
    const drawings = state.layers.filter(
      (l) => l.kind === 'drawing' && l.segments[0].length > 0
    );
    if (drawings.length) downloadGpx(drawings, 'drawings.gpx');
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const typing =
      e.target &&
      (e.target.isContentEditable ||
        tag === 'TEXTAREA' ||
        (tag === 'INPUT' && e.target.type === 'text'));
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      undo();
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.tool === 'edit' && state.selectedVertex) {
        e.preventDefault();
        deleteSelectedPoint();
      }
    } else if (e.key.toLowerCase() === 'd') setTool('draw');
    else if (e.key.toLowerCase() === 'e') setTool('edit');
    else if (e.key.toLowerCase() === 'p') setTool('pan');
    else if (e.key === 'Escape') {
      state.selectedVertex = null;
      refreshHandles();
      updateToolbarUI();
    }
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      dragDepth += 1;
      els.dropOverlay.classList.remove('hidden');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.classList.add('hidden');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.classList.add('hidden');
    if (e.dataTransfer && e.dataTransfer.files.length) {
      importFiles(e.dataTransfer.files);
    }
  });

  window.addEventListener('pagehide', saveNow);

  const params = new URLSearchParams(location.search);
  if (params.get('demo') === '1') {
    loadDemoLayers();
  } else {
    restoreSaved();
  }
  renderLayerList();
  refreshHandles();
  updateToolbarUI();

  return {
    map,
    state,
    get layers() {
      return state.layers;
    },
    createDrawingLayer,
    addReferenceLayer,
    importFiles,
    addPointToActive,
    insertPoint,
    deletePointAt,
    deleteLayer,
    setActiveLayer,
    setTool,
    undo,
    zoomToLayer,
    loadDemoLayers,
    buildGpx,
  };
}

if (typeof window !== 'undefined' && document.getElementById('map')) {
  window.__app = createApp();
}
