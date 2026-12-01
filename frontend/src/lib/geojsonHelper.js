/**
 * Pure GeoJSON RFC-7946 Polygon Helpers for Leaflet & MRV API
 */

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
