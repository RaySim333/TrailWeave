const EARTH_RADIUS_M = 6371008.8;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(a, b) {
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function segmentsDistanceMeters(segments) {
  let total = 0;
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) {
      total += haversineMeters(seg[i - 1], seg[i]);
    }
  }
  return total;
}

export function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function countPoints(segments) {
  return segments.reduce((sum, s) => sum + s.length, 0);
}

export function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildGpx(layers) {
  const tracks = layers
    .map((layer) => {
      const segs = layer.segments
        .filter((seg) => seg.length > 0)
        .map((seg) => {
          const pts = seg
            .map(
              ([lat, lng]) =>
                `        <trkpt lat="${Number(lat).toFixed(6)}" lon="${Number(lng).toFixed(6)}"></trkpt>`
            )
            .join('\n');
          return `      <trkseg>\n${pts}\n      </trkseg>`;
        })
        .join('\n');
      if (!segs) return '';
      return `  <trk>\n    <name>${escapeXml(layer.name || 'Route')}</name>\n${segs}\n  </trk>`;
    })
    .filter(Boolean)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="TrailWeave" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata>\n    <name>${escapeXml(layers.length === 1 ? layers[0].name : 'Routes')}</name>\n  </metadata>\n${tracks}\n</gpx>\n`;
}

export function safeFilename(name) {
  return String(name || 'route')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 120) || 'route';
}
