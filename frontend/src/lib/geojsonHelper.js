/**
 * Pure GeoJSON RFC-7946 Polygon Helpers for Leaflet & MRV API
 */

export const PARCEL_STATUS_STYLES = {
  VERIFIED: { color: '#2e7d32', fillColor: '#81c784', label: 'Verified' },
  MANUAL_REVIEW: { color: '#d97706', fillColor: '#fcd34d', label: 'Manual Review' },
  REVERSAL_FLAGGED: { color: '#ea580c', fillColor: '#fdba74', label: 'Reversal Flagged' },
  BLOCKED: { color: '#dc2626', fillColor: '#fca5a5', label: 'Blocked' },
  PENDING: { color: '#2563eb', fillColor: '#93c5fd', label: 'Pending' }
};

export function getParcelStatusStyle(status) {
  const key = (status || '').toUpperCase();
  if (PARCEL_STATUS_STYLES[key]) return PARCEL_STATUS_STYLES[key];
  if (key.includes('VERIFIED')) return PARCEL_STATUS_STYLES.VERIFIED;
  return PARCEL_STATUS_STYLES.PENDING;
}

export function geoJsonToLatLngRing(geometry) {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 3) return [];
  return ring.map(([lng, lat]) => [Number(lat), Number(lng)]);
}

export function buildParcelCornersLatLng(lat, lng, acres) {
  const areaM2 = (Number(acres) || 2) * 4046.86;
  const radiusMeters = Math.sqrt(areaM2 / Math.PI);
  const latDelta = radiusMeters / 111320;
  const lngDelta = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));

  return [
    [Number((lat + latDelta * 0.95).toFixed(6)), Number((lng - lngDelta * 0.9).toFixed(6))],
    [Number((lat + latDelta * 1.05).toFixed(6)), Number((lng + lngDelta * 0.85).toFixed(6))],
    [Number((lat - latDelta * 0.85).toFixed(6)), Number((lng + lngDelta * 1.1).toFixed(6))],
    [Number((lat - latDelta * 1.0).toFixed(6)), Number((lng - lngDelta * 0.75).toFixed(6))]
  ];
}

export function latLngRingToClosedGeoJson(latLngRing) {
  if (!Array.isArray(latLngRing) || latLngRing.length < 3) {
    throw new Error('Polygon ring requires at least 3 vertices.');
  }
  const ring = latLngRing.map(([lat, lng]) => [Number(Number(lng).toFixed(6)), Number(Number(lat).toFixed(6))]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  return {
    type: 'Polygon',
    coordinates: [ring]
  };
}

export function buildClosedParcelGeoJson(lat, lng, acres) {
  return latLngRingToClosedGeoJson(buildParcelCornersLatLng(lat, lng, acres));
}
