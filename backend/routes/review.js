const express = require('express');
const { z } = require('zod');
const { requireAuth, requireRole } = require('../middleware/auth');

const reviewDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'BLOCKED']),
  notes: z.string().trim().max(1000).optional()
});

function createReviewRouter({ pool }) {
  const router = express.Router();

  router.get('/queue', requireAuth, requireRole('reviewer', 'admin'), async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT p.id, p.owner_id, u.name AS owner_name, p.species, p.declared_tree_count,
              p.verified_area_ha, p.state, p.district, p.status,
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
      if (!pRes.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Parcel not found.' });
      }

      await client.query(
        `UPDATE verification_runs
         SET decision = $1, eligible = $2, reviewer_notes = $3, reviewed_by = $4, reviewed_at = NOW()
         WHERE id = (SELECT id FROM verification_runs WHERE parcel_id = $5 ORDER BY created_at DESC LIMIT 1)`,
        [decision, decision === 'APPROVED', notes || null, req.user.id, parcelId]
      );

      if (decision === 'BLOCKED') {
        await client.query(
          `UPDATE credit_batches SET status = 'FROZEN' WHERE parcel_id = $1 AND status IN ('ACTIVE', 'PARTIALLY_RETIRED')`,
          [parcelId]
        );
      }

      await client.query('COMMIT');
      return res.json({ success: true, parcelId, status: nextStatus });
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
