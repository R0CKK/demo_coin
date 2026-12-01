const express = require('express');
const { z } = require('zod');
const { requireAuth, requireRole } = require('../middleware/auth');
const { generateBatchSerial } = require('./assets');

const reviewDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'BLOCKED']),
  notes: z.string().trim().max(1000).optional()
});

const reverifySchema = z.object({
  parcelId: z.string().uuid().optional(),
  simulatedNdviDrop: z.coerce.number().min(-1).max(0.5).optional(),
  threshold: z.coerce.number().min(-0.9).max(0).default(-0.18)
});

function createReviewRouter({ pool, mlEngineUrl = process.env.ML_ENGINE_URL || 'http://localhost:8000' }) {
  const router = express.Router();

  router.get('/queue', requireAuth, requireRole('reviewer', 'admin'), async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT p.id, p.owner_id, u.name AS owner_name, p.species, p.declared_tree_count,
              p.verified_area_ha, p.state, p.district, p.status, p.last_ndvi,
              vr.id AS verification_run_id, vr.flags, vr.carbon_balance_json, vr.created_at
       FROM parcels p
       JOIN users u ON u.id = p.owner_id
       LEFT JOIN LATERAL (
         SELECT * FROM verification_runs r WHERE r.parcel_id = p.id ORDER BY r.created_at DESC LIMIT 1
       ) vr ON TRUE
       WHERE p.status IN ('MANUAL_REVIEW', 'REVERSAL_FLAGGED')
       ORDER BY p.created_at ASC`
    );
    return res.json({ queue: rows });
  });

  router.post('/run-reverify', requireAuth, requireRole('reviewer', 'admin'), async (req, res) => {
    const parsed = reverifySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid re-verification payload.' });
    }
    const { parcelId, simulatedNdviDrop, threshold } = parsed.data;

    const { rows: verifiedParcels } = await pool.query(
      `SELECT p.id, p.owner_id, p.species, p.declared_tree_count, p.declared_age_years,
              p.declared_area_acres, p.last_ndvi, ST_AsGeoJSON(p.geom)::json AS geometry
       FROM parcels p
       WHERE p.status = 'VERIFIED'
         AND ($1::uuid IS NULL OR p.id = $1::uuid)`,
      [parcelId || null]
    );

    const flaggedParcels = [];
    for (const p of verifiedParcels) {
      const baseline = p.last_ndvi !== null ? Number(p.last_ndvi) : 0.74;
      let currentNdvi = baseline;

      if (typeof simulatedNdviDrop === 'number') {
        currentNdvi = Number((baseline + simulatedNdviDrop).toFixed(3));
      } else {
        try {
          const resp = await fetch(`${mlEngineUrl}/api/v1/analyze-parcel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              geometry: p.geometry,
              declared: {
                species: p.species || 'neem',
                treeCount: Number(p.declared_tree_count || 100),
                treeAgeYears: Number(p.declared_age_years || 5),
                landAreaAcres: Number(p.declared_area_acres || 1)
              },
              options: { provider: 'auto', includeAreaContext: false }
            })
          });
          if (resp.ok) {
            const data = await resp.json();
            currentNdvi = Number(data.vegetationEvidence?.ndviMean12m ?? baseline);
          }
        } catch {
          // Keep baseline if satellite engine unreachable during batch check
        }
      }

      const delta = Number((currentNdvi - baseline).toFixed(3));
      if (delta < threshold) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query(
            `UPDATE parcels SET status = 'REVERSAL_FLAGGED', updated_at = NOW() WHERE id = $1`,
            [p.id]
          );
          await client.query(
            `UPDATE credit_batches SET status = 'FROZEN'
             WHERE parcel_id = $1 AND status IN ('ACTIVE', 'PARTIALLY_RETIRED')`,
            [p.id]
          );
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
        flaggedParcels.push({
          parcelId: p.id,
          baselineNdvi: baseline,
          currentNdvi,
          delta,
          newStatus: 'REVERSAL_FLAGGED',
          batchesFrozen: true
        });
      }
    }

    return res.json({
      checkedCount: verifiedParcels.length,
      flaggedParcels
    });
  });

  router.post('/:parcelId/decision', requireAuth, requireRole('reviewer', 'admin'), async (req, res) => {
    const parsed = reviewDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid review decision payload.' });
    }

    const { parcelId } = req.params;
    const { decision, notes } = parsed.data;
    const nextStatus = decision === 'APPROVED' ? 'VERIFIED' : 'BLOCKED';

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const pRes = await client.query(
        `UPDATE parcels SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [nextStatus, parcelId]
      );
      const parcel = pRes.rows[0];
      if (!parcel) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Parcel not found.' });
      }

      await client.query(
        `UPDATE verification_runs
         SET decision = $1, eligible = $2, reviewer_notes = $3, reviewed_by = $4, reviewed_at = NOW()
         WHERE id = (SELECT id FROM verification_runs WHERE parcel_id = $5 ORDER BY created_at DESC LIMIT 1)`,
        [decision, decision === 'APPROVED', notes || null, req.user.id, parcelId]
      );

      let batch = null;
      if (decision === 'APPROVED') {
        const runRes = await client.query(
          `SELECT id, carbon_balance_json FROM verification_runs WHERE parcel_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [parcelId]
        );
        const latestRun = runRes.rows[0];
        const bal = latestRun?.carbon_balance_json || {};
        const issuedQty = Number(bal.provisionalCreditableTco2eYr ?? bal.netCreditableTco2eYr ?? 0);
        const bufferWithheld = Number(bal.bufferDeduction || 0);

        if (issuedQty > 0) {
          const vintageYear = new Date().getFullYear();
          const serialId = await generateBatchSerial(client, parcel.state, vintageYear);
          const batchIns = await client.query(
            `INSERT INTO credit_batches (
               serial_id, parcel_id, verification_run_id, owner_id, vintage_year,
               tco2e_issued, tco2e_available, buffer_withheld_tco2e, status
             )
             VALUES ($1, $2, $3, $4, $5, $6, $6, $7, 'ACTIVE')
             ON CONFLICT (parcel_id, vintage_year) DO NOTHING
             RETURNING id, serial_id, vintage_year, tco2e_issued, tco2e_available, status`,
            [serialId, parcelId, latestRun?.id || null, parcel.owner_id, vintageYear, issuedQty, bufferWithheld]
          );
          if (batchIns.rows[0]) {
            batch = batchIns.rows[0];
          } else {
            const existingBatch = await client.query(
              `SELECT id, serial_id, vintage_year, tco2e_issued, tco2e_available, status
               FROM credit_batches WHERE parcel_id = $1 AND vintage_year = $2 LIMIT 1`,
              [parcelId, vintageYear]
            );
            batch = existingBatch.rows[0] || null;
          }
        }
      } else if (decision === 'BLOCKED') {
        await client.query(
          `UPDATE credit_batches SET status = 'FROZEN' WHERE parcel_id = $1 AND status IN ('ACTIVE', 'PARTIALLY_RETIRED')`,
          [parcelId]
        );
      }

      await client.query('COMMIT');
      return res.json({ success: true, parcelId, status: nextStatus, batch });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  return router;
}

module.exports = { createReviewRouter };
