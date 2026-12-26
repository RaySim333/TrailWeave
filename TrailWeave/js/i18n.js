export const LANGUAGE_STORAGE_KEY = 'trailweave-language';

const messages = {
  zh: {
    appTitle: '织径 TrailWeave — 手绘 GPX / FIT 路线规划工具',
    brandSubtitle: '手工编织路线 · 参考轨迹分层 · 不自动寻路',
    languageTitle: '切换界面语言',
    backgroundMap: '背景地图',
    satellite: '卫星影像',
    streets: '街道地图',
    labelsOverlay: '地名与参考路径叠加（仅供参考）',
    basemapAria: '底图类型',
    importSection: '导入参考轨迹',
    importButton: '+ 导入 GPX / FIT 文件',
    importHint: '或将 .gpx / .fit 文件拖到地图上。每条轨迹会成为独立图层。',
    loadDemo: '加载示例图层',
    handDrawing: '手绘路线',
    newDrawing: '+ 新建手绘图层',
    draw: '绘制 (D)',
    edit: '编辑 (E)',
    pan: '平移 (P)',
    shortcutD: '快捷键：D',
    shortcutE: '快捷键：E',
    shortcutP: '快捷键：P',
    undo: '撤销',
    undoTitle: 'Ctrl/Cmd+Z',
    reverse: '反转方向',
    reverseTitle: '反转当前手绘路线的方向',
    clear: '清空',
    clearTitle: '清空当前手绘路线（可撤销）',
    deletePoint: '删除点',
    deletePointTitle: '删除选中的节点（Delete 键）',
    toolGroupAria: '绘图工具',
    layers: '图层',
    exportAll: '导出全部手绘路线为 GPX',
    dropOverlay: '松开鼠标，将 GPX 或 FIT 文件添加为图层',
    activeNone: '无（点击地图或点击“新建手绘图层”开始）',
    activeDrawingLabel: '当前手绘：{label}',
    toolHintDraw: '在地图上点击以向当前手绘路线追加点。原始参考轨迹不会被修改。',
    toolHintEdit: '拖动彩色圆点移动 · 点击小中点插入节点 · 右键圆点或选中后按 Delete 删除。点击下方手绘图层卡片可切换编辑对象。',
    toolHintPan: '平移模式：自由拖动和缩放地图，不会添加节点。',
    pointsUnit: '点',
    layerCount: '{count} 个图层',
    emptyLayers: '还没有图层。请导入 GPX/FIT 参考文件，或直接在地图上开始绘制。',
    drawingDefault: '手绘路线 {count}',
    drawingFallback: '手绘路线',
    cardTitleDrawing: '点击设为当前手绘图层',
    cardTitleReference: '参考图层，来源：{source}',
    showHideLayer: '显示 / 隐藏图层',
    layerColor: '图层颜色',
    layerNameTitle: '图层名称（用于导出的 GPX）',
    zoomToLayer: '缩放到图层范围',
    removeLayer: '移除图层',
    badgeDraw: '手绘',
    badgeRef: '参考',
    activeShort: '当前',
    exportGpx: '导出 GPX',
    insertPointTip: '点击此处插入一个节点',
    noTracksFound: '{name}：未找到轨迹或路线',
    importedStatus: '已从 {fileCount} 个文件导入 {count} 个参考图层。',
    errorListTitle: '错误：',
    exportSaved: '已保存：{path}',
    exportError: '导出失败：{message}',
    errInvalidGpxXml: '{name}：GPX XML 格式无效',
    errNotGpx: '{name} 不是有效的 GPX 文件',
    fallbackTrack: '{base} 轨迹 {index}',
    fallbackRoute: '{base} 路线 {index}',
    errInvalidFit: '{name} 不是有效的 FIT 文件',
    coursePointsSuffix: '（航点）',
    errNoFitGps: '{name}：未找到 GPS 点{detail}',
    demoValley: '山谷参考线 A',
    demoRidge: '山脊参考线 B',
    demoBridge: '手绘连接路线',
  },
  en: {
    appTitle: 'TrailWeave — Manual GPX/FIT Route Planner',
    brandSubtitle: 'Hand-drawn routes · reference layers · no auto-routing',
    languageTitle: 'Switch interface language',
    backgroundMap: 'Background map',
    satellite: 'Satellite',
    streets: 'Streets',
    labelsOverlay: 'Labels & trails overlay (reference only)',
    basemapAria: 'Basemap',
    importSection: 'Import reference routes',
    importButton: '+ Import GPX / FIT files',
    importHint: 'Or drag & drop .gpx / .fit files onto the map. Each track becomes its own layer.',
    loadDemo: 'Load sample layers',
    handDrawing: 'Hand drawing',
    newDrawing: '+ New drawing layer',
    draw: 'Draw (D)',
    edit: 'Edit (E)',
    pan: 'Pan (P)',
    shortcutD: 'Shortcut: D',
    shortcutE: 'Shortcut: E',
    shortcutP: 'Shortcut: P',
    undo: 'Undo',
    undoTitle: 'Ctrl/Cmd+Z',
    reverse: 'Reverse',
    reverseTitle: 'Reverse active drawing direction',
    clear: 'Clear',
    clearTitle: 'Remove all points from active drawing (undoable)',
    deletePoint: 'Delete point',
    deletePointTitle: 'Delete selected vertex (Delete key)',
    toolGroupAria: 'Drawing tool',
    layers: 'Layers',
    exportAll: 'Export all drawings as GPX',
    dropOverlay: 'Drop GPX or FIT files to add them as layers',
    activeNone: 'none (click map or press "+ New drawing layer" to start)',
    activeDrawingLabel: 'Active drawing: {label}',
    toolHintDraw: 'Click on the map to append points to the active drawing. Original tracks are never modified.',
    toolHintEdit: 'Drag colored dots to move · click small midpoints to insert · right-click a dot or select it and press Delete. Click a drawing layer card below to choose which drawing to edit.',
    toolHintPan: 'Pan mode: drag and zoom freely without adding points.',
    pointsUnit: 'pts',
    layerCount: '{count} layer{suffix}',
    emptyLayers: 'No layers yet. Import GPX/FIT reference files or start drawing.',
    drawingDefault: 'Drawing {count}',
    drawingFallback: 'Drawing',
    cardTitleDrawing: 'Click to make this the active drawing',
    cardTitleReference: 'Reference layer from {source}',
    showHideLayer: 'Show / hide layer',
    layerColor: 'Layer color',
    layerNameTitle: 'Layer name (used in exported GPX)',
    zoomToLayer: 'Zoom to layer',
    removeLayer: 'Remove layer',
    badgeDraw: 'Draw',
    badgeRef: 'Ref',
    activeShort: 'Active',
    exportGpx: 'Export GPX',
    insertPointTip: 'Click to insert a point here',
    noTracksFound: '{name}: no tracks or routes found',
    importedStatus: 'Imported {count} reference layer{suffix} from {fileCount} file(s).',
    errorListTitle: 'Errors:',
    exportSaved: 'Saved to {path}',
    exportError: 'Export failed: {message}',
    errInvalidGpxXml: 'Invalid GPX XML in {name}',
    errNotGpx: '{name} is not a GPX file',
    fallbackTrack: '{base} track {index}',
    fallbackRoute: '{base} route {index}',
    errInvalidFit: '{name} is not a valid FIT file',
    coursePointsSuffix: ' (course points)',
    errNoFitGps: '{name}: no GPS points found{detail}',
    demoValley: 'Valley track A',
    demoRidge: 'Ridge track B',
    demoBridge: 'Hand route bridge',
  },
};

function detectInitialLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch (_) {}
  return 'zh';
}

let currentLanguage = detectInitialLanguage();
const listeners = new Set();

export function getLanguage() {
  return currentLanguage;
}

export function t(key, vars = {}) {
  const dict = messages[currentLanguage] || messages.zh;
  let text = dict[key] ?? messages.en[key] ?? key;
  if (key === 'layerCount' || key === 'importedStatus') {
    vars = { ...vars, suffix: Number(vars.count) === 1 ? '' : 's' };
  }
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  document.documentElement.lang = currentLanguage === 'zh' ? 'zh-CN' : 'en';
  document.title = t('appTitle');
  root.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    const active = btn.dataset.langBtn === currentLanguage;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

export function setLanguage(lang) {
  if (!messages[lang]) return;
  currentLanguage = lang;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch (_) {}
  applyTranslations();
  listeners.forEach((fn) => fn(lang));
}

export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
