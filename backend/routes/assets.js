const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { findOverlappingParcels, validateSinglePolygonGeometry } = require('../db/parcelRepo');

const STATE_CODES = {
  maharashtra: 'MH',
  kerala: 'KL',
  punjab: 'PB',
  karnataka: 'KA',
  'uttar pradesh': 'UP',
  'madhya pradesh': 'MP',
  'west bengal': 'WB',
  uttarakhand: 'UK',
  gujarat: 'GJ',
  rajasthan: 'RJ',
  assam: 'AS',
  'tamil nadu': 'TN'
};

const polygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.array(z.number()).min(2)).min(4)).min(1)
});

const verifyAssetSchema = z.object({
  assetType: z.string().trim().min(2).default('Agroforestry & Tree Plantation'),
  species: z.string().trim().min(1).default('neem'),
  treeCount: z.coerce.number().int().min(0).max(500000),
  landArea: z.coerce.number().positive().max(10000),
  treeAgeYears: z.coerce.number().min(0).max(150).default(5),
  state: z.string().trim().default('Maharashtra'),
  district: z.string().trim().default('Nagpur'),
  surveyNumber: z.string().trim().optional(),
  hasRicePaddy: z.boolean().default(false),
  hasFarmPond: z.boolean().default(false),
  provider: z.enum(['auto', 'gee', 'planetary_computer']).default('auto'),
  geometry: polygonSchema
});

function stateToCode(stateName) {
  const key = (stateName || '').trim().toLowerCase();
  return STATE_CODES[key] || 'IN';
}

async function generateBatchSerial(client, stateName, vintageYear = new Date().getFullYear()) {
  const code = stateToCode(stateName);
  try {
    const seqRes = await client.query(`SELECT nextval('credit_batch_serial_seq') AS seq`);
    const seq = seqRes.rows[0]?.seq;
    if (seq !== undefined && seq !== null) {
      return `IN-CC-${vintageYear}-${code}-${String(seq).padStart(6, '0')}`;
    }
  } catch {
    // Fallback if sequence is not provisioned in a unit test stub
  }
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `IN-CC-${vintageYear}-${code}-${suffix}`;
}

async function callMlEngine(mlEngineUrl, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const resp = await fetch(`${mlEngineUrl}/api/v1/analyze-parcel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!resp.ok) {
      const detail = await resp.text();
      const err = new Error(`Satellite engine error (${resp.status}): ${detail}`);
      err.statusCode = 502;
      err.code = 'ML_ENGINE_ERROR';
      throw err;
    }
    return await resp.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Satellite verification timed out after 45 seconds.');
      timeoutErr.statusCode = 504;
      timeoutErr.code = 'ML_ENGINE_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function createAssetsRouter({ pool, mlEngineUrl }) {
  const router = express.Router();

  router.get('/', requireAuth, async (req, res) => {
    const { rows } = await pool.query(
      `SELECT
         p.id, p.asset_type, p.species, p.declared_tree_count, p.declared_age_years,
         p.declared_area_acres, p.verified_area_ha, p.state, p.district, p.survey_number,
         p.status, p.last_ndvi, p.created_at,
         ST_AsGeoJSON(p.geom)::json AS geometry,
         vr.decision, vr.flags, vr.provider_used, vr.degraded_mode,
         vr.land_cover_json, vr.carbon_balance_json, vr.area_context_json,
         cb.id AS batch_id, cb.serial_id, cb.tco2e_issued, cb.tco2e_available, cb.status AS batch_status
       FROM parcels p
       LEFT JOIN LATERAL (
         SELECT * FROM verification_runs r WHERE r.parcel_id = p.id ORDER BY r.created_at DESC LIMIT 1
       ) vr ON TRUE
       LEFT JOIN LATERAL (
         SELECT * FROM credit_batches b WHERE b.parcel_id = p.id ORDER BY b.issued_at DESC LIMIT 1
       ) cb ON TRUE
       WHERE p.owner_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );

    const assets = rows.map((r) => ({
      id: r.id,
      assetType: r.asset_type,
      species: r.species,
      treeCount: r.declared_tree_count,
      treeAgeYears: Number(r.declared_age_years),
      landArea: Number(r.declared_area_acres),
      verifiedAreaHa: Number(r.verified_area_ha),
      state: r.state,
      district: r.district,
      surveyNumber: r.survey_number,
      status: r.status,
      decision: r.decision,
      flags: r.flags || [],
      providerUsed: r.provider_used,
      degradedMode: Boolean(r.degraded_mode),
      ndviScore: r.last_ndvi !== null ? Number(r.last_ndvi) : null,
      co2OffsetTons: Number(r.carbon_balance_json?.netCreditableTco2eYr || 0),
      carbonCoinsEarned: Number(r.tco2e_issued || r.carbon_balance_json?.eligibleCarbonCoins || 0),
      serialId: r.serial_id || null,
      batchId: r.batch_id || null,
      tco2eAvailable: r.tco2e_available !== null ? Number(r.tco2e_available) : 0,
      landCover: r.land_cover_json || null,
      carbonAccounting: r.carbon_balance_json || null,
      areaContext: r.area_context_json || null,
      geometry: r.geometry,
      verifiedAt: r.created_at
    }));

    return res.json({ assets });
  });

  // Step 3: Non-minting live satellite scan + PostGIS overlap check
  router.post('/scan', requireAuth, async (req, res) => {
    const parsed = verifyAssetSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid parcel payload.', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    await validateSinglePolygonGeometry(data.geometry, pool);

    const overlaps = await findOverlappingParcels(data.geometry, null, pool);
    if (overlaps.length > 0) {
      return res.status(409).json({
        error: 'Parcel overlaps an existing registered polygon by more than 2%.',
        code: 'HARD_BLOCK_OVERLAP',
        overlaps
      });
    }

    const analysis = await callMlEngine(mlEngineUrl, {
      geometry: data.geometry,
      declared: {
        species: data.species,
        treeCount: data.treeCount,
        treeAgeYears: data.treeAgeYears,
        landAreaAcres: data.landArea,
        hasRicePaddy: data.hasRicePaddy,
        hasFarmPond: data.hasFarmPond
      },
      options: { provider: data.provider, includeAreaContext: true }
    });

    return res.json(analysis);
  });

  // Step 4: Full verification, persistence & credit batch issuance (KYC required)
  router.post('/verify', requireAuth, async (req, res) => {
    const parsed = verifyAssetSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid parcel payload.', details: parsed.error.flatten() });
    }

    const userRes = await pool.query(`SELECT kyc_verified FROM users WHERE id = $1`, [req.user.id]);
    if (!userRes.rows[0]?.kyc_verified) {
      return res.status(403).json({
        error: 'Identity verification (KYC) is required before minting Carbon Coins.',
        code: 'KYC_REQUIRED'
      });
    }

    const data = parsed.data;
    await validateSinglePolygonGeometry(data.geometry, pool);

    const overlaps = await findOverlappingParcels(data.geometry, null, pool);
    if (overlaps.length > 0) {
      return res.status(409).json({
        error: 'Parcel overlaps an existing registered polygon by more than 2%.',
        code: 'HARD_BLOCK_OVERLAP',
        overlaps
      });
    }

    const analysis = await callMlEngine(mlEngineUrl, {
      geometry: data.geometry,
      declared: {
        species: data.species,
        treeCount: data.treeCount,
        treeAgeYears: data.treeAgeYears,
        landAreaAcres: data.landArea,
        hasRicePaddy: data.hasRicePaddy,
        hasFarmPond: data.hasFarmPond
      },
      options: { provider: data.provider, includeAreaContext: true }
    });

    const parcelStatus =
      analysis.decision === 'APPROVED'
        ? 'VERIFIED'
        : analysis.decision === 'MANUAL_REVIEW'
          ? 'MANUAL_REVIEW'
          : 'BLOCKED';

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const surveyNo = data.surveyNumber || `IN-SRV-${Math.floor(1000 + Math.random() * 9000)}`;

      const parcelIns = await client.query(
        `INSERT INTO parcels (
           owner_id, asset_type, species, declared_tree_count, declared_age_years,
           declared_area_acres, verified_area_ha, state, district, survey_number,
           geom, status, last_ndvi
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, ST_SetSRID(ST_MakeValid(ST_GeomFromGeoJSON($11)), 4326), $12, $13)
         RETURNING id`,
        [
          req.user.id,
          data.assetType,
          data.species,
          data.treeCount,
          data.treeAgeYears,
          data.landArea,
          analysis.parcelAreaHa,
          data.state,
          data.district,
          surveyNo,
          JSON.stringify(data.geometry),
          parcelStatus,
          analysis.vegetationEvidence?.ndviMean12m ?? null
        ]
      );
      const parcelId = parcelIns.rows[0].id;

      const runIns = await client.query(
        `INSERT INTO verification_runs (
           parcel_id, analysis_date, engine_version, provider_used, degraded_mode,
           eligible, decision, flags, land_cover_json, vegetation_evidence_json,
           carbon_balance_json, area_context_json, data_sources
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb, $12::jsonb, $13)
         RETURNING id`,
        [
          parcelId,
          analysis.analysisDate,
          analysis.engineVersion,
          analysis.providerUsed,
          Boolean(analysis.degradedMode),
          Boolean(analysis.eligible),
          analysis.decision,
          analysis.flags || [],
          JSON.stringify(analysis.landCover),
          JSON.stringify(analysis.vegetationEvidence),
          JSON.stringify(analysis.carbonAccounting),
          JSON.stringify(analysis.areaContext || {}),
          analysis.dataSources || []
        ]
      );
      const runId = runIns.rows[0].id;

      let batch = null;
      const issuedQty = Number(analysis.carbonAccounting?.eligibleCarbonCoins || 0);
      if (analysis.decision === 'APPROVED' && issuedQty > 0) {
        const vintageYear = new Date().getFullYear();
        const serialId = await generateBatchSerial(client, data.state, vintageYear);
        const bufferWithheld = Number(analysis.carbonAccounting?.bufferDeduction || 0);

        const batchIns = await client.query(
          `INSERT INTO credit_batches (
             serial_id, parcel_id, verification_run_id, owner_id, vintage_year,
             tco2e_issued, tco2e_available, buffer_withheld_tco2e, status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $6, $7, 'ACTIVE')
           ON CONFLICT (parcel_id, vintage_year) DO NOTHING
           RETURNING id, serial_id, vintage_year, tco2e_issued, tco2e_available, status`,
          [serialId, parcelId, runId, req.user.id, vintageYear, issuedQty, bufferWithheld]
        );
        batch = batchIns.rows[0] || null;
      }

      const balRes = await client.query(
        `SELECT COALESCE(SUM(tco2e_available) FILTER (WHERE status IN ('ACTIVE', 'PARTIALLY_RETIRED')), 0) AS total
         FROM credit_batches WHERE owner_id = $1`,
        [req.user.id]
      );

      await client.query('COMMIT');
      return res.status(analysis.decision === 'APPROVED' ? 201 : 200).json({
        parcelId,
        parcelStatus,
        batch,
        updatedWalletBalance: Number(Number(balRes.rows[0]?.total || 0).toFixed(3)),
        ...analysis
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  return router;
}

module.exports = { createAssetsRouter, generateBatchSerial, callMlEngine };
