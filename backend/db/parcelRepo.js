const defaultPool = require('./pool');

function normalizeGeoJsonPolygon(geometry) {
  if (!geometry || geometry.type !== 'Polygon' || !Array.isArray(geometry.coordinates)) {
    return null;
  }
  const outer = geometry.coordinates[0];
  if (!Array.isArray(outer) || outer.length < 4) {
    return null;
  }
  const first = outer[0];
  const last = outer[outer.length - 1];
  if (!Array.isArray(first) || !Array.isArray(last) || first[0] !== last[0] || first[1] !== last[1]) {
    return null;
  }
  return geometry;
}

async function validateSinglePolygonGeometry(geojsonPolygon, db = defaultPool) {
  const { rows } = await db.query(
    `WITH candidate AS (
       SELECT ST_SetSRID(ST_MakeValid(ST_GeomFromGeoJSON($1)), 4326) AS g
     )
     SELECT
       ST_IsValid(g) AS is_valid,
       ST_GeometryType(g) AS geom_type,
       ST_Area(g::geography) / 10000.0 AS area_ha
     FROM candidate;`,
    [JSON.stringify(geojsonPolygon)]
  );
  const row = rows[0];
  if (!row || !row.is_valid || row.geom_type !== 'ST_Polygon' || Number(row.area_ha) <= 0) {
    const err = new Error('Geometry must resolve to a single valid closed Polygon.');
    err.statusCode = 400;
    err.code = 'INVALID_POLYGON';
    throw err;
  }
  return Number(row.area_ha);
}

async function findOverlappingParcels(geojsonPolygon, excludeParcelId = null, db = defaultPool) {
  const sql = `
    WITH candidate AS (
      SELECT ST_SetSRID(ST_MakeValid(ST_GeomFromGeoJSON($1)), 4326) AS g
    )
    SELECT
      p.id,
      p.owner_id,
      p.survey_number,
      ST_Area(ST_Intersection(p.geom, c.g)::geography) / 10000.0 AS overlap_ha,
      ST_Area(c.g::geography) / 10000.0 AS candidate_ha,
      ST_Area(p.geom::geography) / 10000.0 AS existing_ha
    FROM parcels p, candidate c
    WHERE p.status IN ('VERIFIED', 'PENDING', 'MANUAL_REVIEW')
      AND ($2::uuid IS NULL OR p.id <> $2::uuid)
      AND ST_Intersects(p.geom, c.g)
      AND (
        (ST_Area(ST_Intersection(p.geom, c.g)::geography) / NULLIF(ST_Area(c.g::geography), 0)) > 0.02
        OR
        (ST_Area(ST_Intersection(p.geom, c.g)::geography) / NULLIF(ST_Area(p.geom::geography), 0)) > 0.02
      );
  `;
  const { rows } = await db.query(sql, [JSON.stringify(geojsonPolygon), excludeParcelId]);
  return rows;
}

async function computePolygonAreaHa(geojsonPolygon, db = defaultPool) {
  const { rows } = await db.query(
    `SELECT ST_Area(ST_SetSRID(ST_MakeValid(ST_GeomFromGeoJSON($1)), 4326)::geography) / 10000.0 AS area_ha`,
    [JSON.stringify(geojsonPolygon)]
  );
  return Number(rows[0]?.area_ha || 0);
}

module.exports = {
  normalizeGeoJsonPolygon,
  validateSinglePolygonGeometry,
  findOverlappingParcels,
  computePolygonAreaHa
};
