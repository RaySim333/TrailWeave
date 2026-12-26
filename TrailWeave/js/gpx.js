import { t } from './i18n.js';

function directChildren(el, localName) {
  return Array.from(el.children || []).filter((c) => c.localName === localName);
}

function firstDirectChildText(el, localName) {
  const found = directChildren(el, localName)[0];
  return found ? found.textContent.trim() : '';
}

function readPoint(el) {
  const lat = Number(el.getAttribute('lat'));
  const lng = Number(el.getAttribute('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
}

export function parseGpxText(text, sourceName = 'import.gpx') {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error(t('errInvalidGpxXml', { name: sourceName }));
  }

  const root = doc.documentElement;
  if (!root || root.localName !== 'gpx') {
    throw new Error(t('errNotGpx', { name: sourceName }));
  }

  const results = [];
  const baseName = sourceName.replace(/\.gpx$/i, '');
  const allTracks = Array.from(root.getElementsByTagName('*')).filter(
    (el) => el.localName === 'trk'
  );
  const allRoutes = Array.from(root.getElementsByTagName('*')).filter(
    (el) => el.localName === 'rte'
  );
  const totalNamed = allTracks.length + allRoutes.length;

  let index = 0;
  for (const trk of allTracks) {
    index += 1;
    const name = firstDirectChildText(trk, 'name');
    let segs = directChildren(trk, 'trkseg').map((seg) =>
      directChildren(seg, 'trkpt').map(readPoint).filter(Boolean)
    );
    segs = segs.filter((s) => s.length > 0);
    if (segs.length === 0) {
      const pts = Array.from(trk.getElementsByTagName('*'))
        .filter((el) => el.localName === 'trkpt')
        .map(readPoint)
        .filter(Boolean);
      if (pts.length > 0) segs = [pts];
    }
    if (segs.length === 0) continue;
    results.push({
      name: name || (totalNamed > 1 ? t('fallbackTrack', { base: baseName, index }) : baseName),
      source: sourceName,
      segments: segs,
    });
  }

  index = 0;
  for (const rte of allRoutes) {
    index += 1;
    const name = firstDirectChildText(rte, 'name');
    const pts = directChildren(rte, 'rtept').map(readPoint).filter(Boolean);
    if (pts.length === 0) continue;
    results.push({
      name: name || t('fallbackRoute', { base: baseName, index }),
      source: sourceName,
      segments: [pts],
    });
  }

  return results;
}
