/**
 * Overlay geometry & styling builders for /methodology interactive Leaflet canvas.
 */

export const WORLDCOVER_META = {
  10: { label: 'Tree Cover', color: '#15803d', fillOpacity: 0.56 },
  20: { label: 'Shrubland', color: '#65a30d', fillOpacity: 0.45 },
  30: { label: 'Grassland', color: '#84cc16', fillOpacity: 0.45 },
  40: { label: 'Cropland', color: '#eab308', fillOpacity: 0.5 },
  50: { label: 'Built-Up / Urban', color: '#dc2626', fillOpacity: 0.62 },
  60: { label: 'Bare Soil', color: '#a16207', fillOpacity: 0.45 },
  80: { label: 'Open Water', color: '#0288d1', fillOpacity: 0.6 },
  95: { label: 'Mangrove', color: '#0f766e', fillOpacity: 0.58 }
};

export function ndviToColor(ndvi) {
  const v = Number(ndvi) || 0;
  if (v >= 0.68) return '#15803d';
  if (v >= 0.52) return '#4d7c0f';
  if (v >= 0.35) return '#ca8a04';
  return '#dc2626';
}

function pointInRing(ptLon, ptLat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > ptLat !== yj > ptLat && ptLon < ((xj - xi) * (ptLat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildSimulatedSpatialGrid(geometry, inputs, forestLoss5yrPct = 0) {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 4) return [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < minX) minX = lon;
    if (lat < minY) minY = lat;
    if (lon > maxX) maxX = lon;
    if (lat > maxY) maxY = lat;
  }

  const gridN = 6;
  const dx = (maxX - minX) / gridN;
  const dy = (maxY - minY) / gridN;
  if (dx <= 0 || dy <= 0) return [];

  const insideCells = [];
  for (let r = 0; r < gridN; r += 1) {
    for (let c = 0; c < gridN; c += 1) {
      const x0 = minX + c * dx;
      const x1 = x0 + dx;
      const y0 = minY + r * dy;
      const y1 = y0 + dy;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (pointInRing(cx, cy, ring)) {
        insideCells.push({
          geometry: {
            type: 'Polygon',
            coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]
          }
        });
      }
    }
  }
  if (insideCells.length === 0) return [];

  // Allocate exact proportions matching slider land-cover %
  const weights = [
    { wcClass: 50, pct: Number(inputs.builtUpPct) || 0 },
    { wcClass: 80, pct: Number(inputs.waterPct) || 0 },
    { wcClass: 95, pct: Number(inputs.mangrovePct) || 0 },
    { wcClass: 10, pct: Number(inputs.treeCoverPct) || 0 },
    { wcClass: 40, pct: Number(inputs.croplandPct) || 0 }
  ];
  const assignedClasses = [];
  for (const w of weights) {
    const count = Math.round((w.pct / 100) * insideCells.length);
    for (let k = 0; k < count && assignedClasses.length < insideCells.length; k += 1) {
      assignedClasses.push(w.wcClass);
    }
  }
  while (assignedClasses.length < insideCells.length) {
    assignedClasses.push(30);
  }

  const lossCount = Math.round((Math.max(0, Math.min(100, forestLoss5yrPct)) / 100) * insideCells.length);
  const baseNdvi = Number(inputs.ndviMean12m) || 0.65;

  return insideCells.map((cell, idx) => {
    const wcClass = assignedClasses[idx];
    const jitter = ((idx * 7) % 5 - 2) * 0.025;
    const ndviOffset = wcClass === 50 || wcClass === 80 ? -0.35 : wcClass === 40 ? -0.14 : 0.04;
    const cellNdvi = Number(Math.max(0.05, Math.min(0.92, baseNdvi + ndviOffset + jitter)).toFixed(3));
    return {
      geometry: cell.geometry,
      wcClass,
      ndvi: cellNdvi,
      canopyHeightM: wcClass === 10 || wcClass === 95 ? Number((7.2 + ((idx % 4) * 1.1)).toFixed(1)) : 0.4,
      clearingLost: idx < lossCount
    };
  });
}

export function buildFpoPoolingMosaic(geometry, clusterHa = 25.0) {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 4) return [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < minX) minX = lon;
    if (lat < minY) minY = lat;
    if (lon > maxX) maxX = lon;
    if (lat > maxY) maxY = lat;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= 0 || h <= 0) return [];

  const offsets = clusterHa >= 15
    ? [
        [-1.08, 0.02],
        [1.08, -0.02],
        [0.02, 1.08],
        [0.02, -1.08],
        [-1.06, 1.06],
        [1.06, 1.06],
        [1.06, -1.06]
      ]
    : [
        [-1.08, 0.0],
        [1.08, 0.0],
        [0.0, 1.08],
        [0.0, -1.08]
      ];

  return offsets.map(([ox, oy], idx) => {
    const x0 = minX + ox * w;
    const y0 = minY + oy * h;
    return {
      label: `Cooperative Plot #${idx + 2} (~${(clusterHa / (offsets.length + 1)).toFixed(1)} ha)`,
      latLngs: [
        [y0, x0],
        [y0, x0 + w * 0.92],
        [y0 + h * 0.92, x0 + w * 0.92],
        [y0 + h * 0.92, x0]
      ]
    };
  });
}

export function buildBoundaryFirewallData({ lat, lng, geometry, nearbyEmitters = [], neighborFactoryDistanceKm = 4.8 }) {
  const emittersWithCoords = (nearbyEmitters || [])
    .filter((e) => Number.isFinite(Number(e.latitude)) && Number.isFinite(Number(e.longitude)))
    .map((e) => ({
      name: e.name,
      sector: e.sector || 'industrial',
      distanceKm: Number(e.distanceKm) || 5.0,
      annualCo2eTons: e.annualCo2eTons,
      lat: Number(e.latitude),
      lng: Number(e.longitude),
      source: e.source || 'Regional Registry'
    }));

  if (emittersWithCoords.length === 0) {
    const distKm = Math.max(0.4, Number(neighborFactoryDistanceKm) || 4.8);
    // Offset northeast by distKm * 0.707 per axis
    const dLat = (distKm * 0.707) / 111.32;
    const dLng = (distKm * 0.707) / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    emittersWithCoords.push({
      name: 'Regional Thermal Facility (Simulated)',
      sector: 'power',
      distanceKm: Number(distKm.toFixed(1)),
      annualCo2eTons: 185000,
      lat: Number((lat + dLat).toFixed(5)),
      lng: Number((lng + dLng).toFixed(5)),
      source: 'Sandbox Area Context'
    });
  }

  // Stop connector just outside NE corner of parcel
  const ring = geometry?.coordinates?.[0] || [];
  let maxX = lng + 0.0012;
  let maxY = lat + 0.0012;
  for (const [x, y] of ring) {
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const edgeLat = maxY + 0.0004;
  const edgeLng = maxX + 0.0004;

  const primary = emittersWithCoords[0];
  return {
    ringRadiusMeters: 15000,
    emitters: emittersWithCoords,
    firewallEdge: [edgeLat, edgeLng],
    connectorLine: [
      [primary.lat, primary.lng],
      [edgeLat, edgeLng]
    ]
  };
}
