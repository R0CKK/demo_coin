import { describe, it, expect } from 'vitest';
import {
  buildClosedParcelGeoJson,
  latLngRingToClosedGeoJson,
  geoJsonToLatLngRing,
  getParcelStatusStyle
} from '../lib/geojsonHelper';

describe('GeoJSON RFC-7946 Parcel Helpers', () => {
  it('builds a closed GeoJSON Polygon around Katol Nagpur with [lng, lat] order', () => {
    const poly = buildClosedParcelGeoJson(21.2721, 78.5869, 3.5);
    expect(poly.type).toBe('Polygon');
    const ring = poly.coordinates[0];
    expect(ring.length).toBe(5);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(ring[0][0]).toBeCloseTo(78.5869, 2);
    expect(ring[0][1]).toBeCloseTo(21.2721, 2);
  });

  it('auto-closes unclosed [lat, lng] rings into RFC-7946 [lng, lat] Polygon', () => {
    const poly = latLngRingToClosedGeoJson([
      [21.1, 79.0],
      [21.1, 79.1],
      [21.2, 79.1]
    ]);
    expect(poly.coordinates[0].length).toBe(4);
    expect(poly.coordinates[0][0]).toEqual([79.0, 21.1]);
    expect(poly.coordinates[0][3]).toEqual([79.0, 21.1]);
  });

  it('converts PostGIS GeoJSON Polygon to Leaflet [lat, lng] ring and assigns status colors', () => {
    const ring = geoJsonToLatLngRing({
      type: 'Polygon',
      coordinates: [[[78.58, 21.27], [78.59, 21.27], [78.59, 21.28], [78.58, 21.27]]]
    });
    expect(ring.length).toBe(4);
    expect(ring[0]).toEqual([21.27, 78.58]);
    expect(getParcelStatusStyle('VERIFIED').color).toBe('#2e7d32');
    expect(getParcelStatusStyle('MANUAL_REVIEW').color).toBe('#d97706');
    expect(getParcelStatusStyle('BLOCKED').color).toBe('#dc2626');
  });
});
