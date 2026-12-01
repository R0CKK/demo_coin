const express = require('express');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');

const createClusterSchema = z.object({
  name: z.string().trim().min(2).max(160),
  fpoCode: z.string().trim().min(2).max(64),
  district: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100)
});

const assignParcelsSchema = z.object({
  parcelIds: z.array(z.string().uuid()).min(1)
});

async function fetchPooledUncertaintyPct(mlEngineUrl, areaHa) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const resp = await fetch(`${mlEngineUrl}/api/v1/uncertainty-lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ areaHa }),
        signal: controller.signal
      });
      if (resp.ok) {
        const data = await resp.json();
        return {
          uncertaintyPct: Number(data.uncertaintyDiscountPct),
          curve: data.curve || {}
        };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fallback curve if ML engine is unreachable
  }
  const fallback = areaHa >= 25 ? 23.21 : areaHa >= 5 ? 23.62 : 40.0;
  return {
    uncertaintyPct: fallback,
    curve: { '0.5': 40.0, '1.5': 40.0, '5.0': 23.62, '25.0': 23.21 }
  };
}

function createClustersRouter({ pool, mlEngineUrl = process.env.ML_ENGINE_URL || 'http://localhost:8000' }) {
  const router = express.Router();

  router.get('/', requireAuth, async (req, res) => {
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.fpo_code, c.district, c.state, c.status, c.created_at,
              COUNT(p.id)::int AS member_count,
              COALESCE(SUM(p.verified_area_ha), 0) AS aggregate_ha
       FROM parcel_clusters c
       LEFT JOIN parcels p ON p.cluster_id = c.id AND p.status = 'VERIFIED'
       WHERE c.owner_id = $1
       GROUP BY c.id
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    return res.json({
      clusters: rows.map((r) => ({
        id: r.id,
        name: r.name,
        fpoCode: r.fpo_code,
        district: r.district,
        state: r.state,
        status: r.status,
        memberCount: Number(r.member_count || 0),
        aggregateHa: Number(Number(r.aggregate_ha || 0).toFixed(4)),
        createdAt: r.created_at
      }))
    });
  });

  router.post('/', requireAuth, async (req, res) => {
    const parsed = createClusterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid cluster payload.', details: parsed.error.flatten() });
    }
    const { name, fpoCode, district, state } = parsed.data;
    try {
      const { rows } = await pool.query(
        `INSERT INTO parcel_clusters (name, fpo_code, district, state, owner_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, fpo_code, district, state, status, created_at`,
        [name, fpoCode.toUpperCase(), district, state, req.user.id]
      );
      const c = rows[0];
      return res.status(201).json({
        cluster: {
          id: c.id,
          name: c.name,
          fpoCode: c.fpo_code,
          district: c.district,
          state: c.state,
          status: c.status,
          memberCount: 0,
          aggregateHa: 0
        }
      });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'FPO cluster code already exists.' });
      }
      throw err;
    }
  });

  router.post('/:id/assign', requireAuth, async (req, res) => {
    const parsed = assignParcelsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'parcelIds array (UUIDs) is required.' });
    }

    const clusterRes = await pool.query(
      `SELECT * FROM parcel_clusters WHERE id = $1 AND owner_id = $2 LIMIT 1`,
      [req.params.id, req.user.id]
    );
    const cluster = clusterRes.rows[0];
    if (!cluster) {
      return res.status(404).json({ error: 'Cluster not found.' });
    }

    await pool.query(
      `UPDATE parcels SET cluster_id = $1, updated_at = NOW()
       WHERE id = ANY($2::uuid[]) AND owner_id = $3 AND status = 'VERIFIED'`,
      [cluster.id, parsed.data.parcelIds, req.user.id]
    );

    const { rows: members } = await pool.query(
      `SELECT p.id, p.verified_area_ha, vr.carbon_balance_json
       FROM parcels p
       LEFT JOIN LATERAL (
         SELECT carbon_balance_json FROM verification_runs r WHERE r.parcel_id = p.id ORDER BY r.created_at DESC LIMIT 1
       ) vr ON TRUE
       WHERE p.cluster_id = $1 AND p.status = 'VERIFIED'`,
      [cluster.id]
    );

    if (members.length === 0) {
      return res.status(400).json({ error: 'No verified parcels assigned to this cluster.' });
    }

    const aggregateHa = Number(
      members.reduce((sum, m) => sum + Number(m.verified_area_ha || 0), 0).toFixed(4)
    );

    const { uncertaintyPct: pooledUncertaintyPct, curve } = await fetchPooledUncertaintyPct(
      mlEngineUrl,
      Math.max(0.5, aggregateHa)
    );

    let soloTotalTco2eYr = 0;
    let pooledTotalTco2eYr = 0;
    let soloUncertaintyWeighted = 0;

    for (const m of members) {
      const bal = m.carbon_balance_json || {};
      const gross = Number(bal.grossRemovalsCentral || 0);
      const ownEm = Number(bal.parcelOwnEmissions?.total || 0);
      const netCentral = Math.max(0, gross - ownEm);
      const bufferPct = Number(bal.bufferPoolPct ?? 15);
      const soloUncPct = Number(bal.uncertaintyDiscountPct ?? 40);
      const soloNet = Number(
        bal.netCreditableTco2eYr ??
          Math.max(0, netCentral * (1 - soloUncPct / 100) * (1 - bufferPct / 100))
      );
      const effectivePooledUnc = Math.min(soloUncPct, pooledUncertaintyPct);
      const pooledNet =
        effectivePooledUnc < soloUncPct
          ? (netCentral > 0
              ? Math.max(soloNet, netCentral * (1 - effectivePooledUnc / 100) * (1 - bufferPct / 100))
              : soloNet * ((1 - effectivePooledUnc / 100) / Math.max(0.1, 1 - soloUncPct / 100)))
          : soloNet;

      soloTotalTco2eYr += soloNet;
      pooledTotalTco2eYr += pooledNet;
      soloUncertaintyWeighted += soloUncPct;
    }

    soloTotalTco2eYr = Number(soloTotalTco2eYr.toFixed(3));
    pooledTotalTco2eYr = Number(pooledTotalTco2eYr.toFixed(3));
    const upliftTco2eYr = Number(Math.max(0, pooledTotalTco2eYr - soloTotalTco2eYr).toFixed(3));
    const upliftPct = soloTotalTco2eYr > 0 ? Number(((upliftTco2eYr / soloTotalTco2eYr) * 100).toFixed(1)) : 0;

    return res.json({
      cluster: {
        id: cluster.id,
        name: cluster.name,
        fpoCode: cluster.fpo_code,
        district: cluster.district,
        state: cluster.state
      },
      memberCount: members.length,
      aggregateHa,
      soloUncertaintyPct: Number((soloUncertaintyWeighted / members.length).toFixed(2)),
      pooledUncertaintyPct,
      soloTotalTco2eYr,
      pooledTotalTco2eYr,
      upliftTco2eYr,
      upliftPct,
      curve
    });
  });

  return router;
}

module.exports = { createClustersRouter };
