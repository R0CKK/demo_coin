const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');

const retireSchema = z.object({
  batchId: z.string().uuid(),
  tco2eToSell: z.coerce.number().positive(),
  buyerName: z.string().trim().min(2).max(160),
  buyerId: z.string().trim().optional(),
  pricePerTco2eInr: z.coerce.number().positive().max(100000).optional()
});

function createCreditsRouter({ pool }) {
  const router = express.Router();

  router.get('/balance', requireAuth, async (req, res) => {
    const [batchesRes, buyersRes, retRes] = await Promise.all([
      pool.query(
        `SELECT cb.id, cb.serial_id, cb.parcel_id, cb.vintage_year,
                cb.tco2e_issued, cb.tco2e_available, cb.buffer_withheld_tco2e, cb.status, cb.issued_at,
                p.district, p.state, p.species, p.survey_number
         FROM credit_batches cb
         JOIN parcels p ON p.id = cb.parcel_id
         WHERE cb.owner_id = $1
         ORDER BY cb.issued_at DESC`,
        [req.user.id]
      ),
      pool.query(
        `SELECT id, name, sector, price_per_tco2e_inr AS "pricePerTco2eInr", verified
         FROM corporate_buyers WHERE active = TRUE ORDER BY price_per_tco2e_inr DESC`
      ),
      pool.query(
        `SELECT cr.*, cb.serial_id
         FROM credit_retirements cr
         JOIN credit_batches cb ON cb.id = cr.batch_id
         WHERE cr.seller_id = $1
         ORDER BY cr.retired_at DESC
         LIMIT 20`,
        [req.user.id]
      )
    ]);

    const batches = batchesRes.rows.map((b) => ({
      id: b.id,
      serialId: b.serial_id,
      parcelId: b.parcel_id,
      vintageYear: b.vintage_year,
      tco2eIssued: Number(b.tco2e_issued),
      tco2eAvailable: Number(b.tco2e_available),
      bufferWithheldTco2e: Number(b.buffer_withheld_tco2e),
      status: b.status,
      district: b.district,
      state: b.state,
      species: b.species,
      surveyNumber: b.survey_number,
      issuedAt: b.issued_at
    }));

    const carbonCoins = Number(
      batches
        .filter((b) => b.status === 'ACTIVE' || b.status === 'PARTIALLY_RETIRED')
        .reduce((sum, b) => sum + b.tco2eAvailable, 0)
        .toFixed(3)
    );

    const corporateBuyers = buyersRes.rows.map((b) => ({
      id: b.id,
      name: b.name,
      sector: b.sector,
      pricePerTco2eInr: Number(b.pricePerTco2eInr),
      verified: b.verified
    }));

    const referenceRate = corporateBuyers[0]?.pricePerTco2eInr || 1550;

    return res.json({
      unit: 'tCO2e',
      tokenRatio: '1 CarbonCoin = 1 tCO2e',
      carbonCoins,
      batches,
      corporateBuyers,
      retirements: retRes.rows,
      estimatedMarketValueINR: Number((carbonCoins * referenceRate).toFixed(2))
    });
  });

  router.post('/retire', requireAuth, async (req, res) => {
    const parsed = retireSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid retirement payload.', details: parsed.error.flatten() });
    }

    const { batchId, tco2eToSell, buyerName, buyerId, pricePerTco2eInr } = parsed.data;
    const qty = Number(tco2eToSell.toFixed(3));
    if (qty <= 0) {
      return res.status(400).json({ error: 'tco2eToSell must be positive.' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows } = await client.query(
        `SELECT * FROM credit_batches WHERE id = $1 AND owner_id = $2 FOR UPDATE`,
        [batchId, req.user.id]
      );
      const batch = rows[0];
      if (!batch || batch.status === 'FROZEN' || Number(batch.tco2e_available) < qty) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Insufficient available credits or batch frozen.' });
      }

      let resolvedPrice = pricePerTco2eInr || 1550;
      let resolvedBuyerName = buyerName;
      let resolvedBuyerId = null;

      if (buyerId) {
        const bRes = await client.query(
          `SELECT id, name, price_per_tco2e_inr FROM corporate_buyers WHERE id = $1 AND active = TRUE`,
          [buyerId]
        );
        if (bRes.rows[0]) {
          resolvedBuyerId = bRes.rows[0].id;
          resolvedBuyerName = bRes.rows[0].name;
          resolvedPrice = Number(bRes.rows[0].price_per_tco2e_inr);
        }
      }

      const remaining = Number((Number(batch.tco2e_available) - qty).toFixed(3));
      const newStatus = remaining === 0 ? 'RETIRED' : 'PARTIALLY_RETIRED';

      await client.query(
        `UPDATE credit_batches SET tco2e_available = $1, status = $2 WHERE id = $3`,
        [remaining, newStatus, batch.id]
      );

      const payoutInr = Number((qty * resolvedPrice).toFixed(2));
      const receiptCode = `RET-IN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const { rows: retRows } = await client.query(
        `INSERT INTO credit_retirements
           (batch_id, seller_id, buyer_id, buyer_name, tco2e_retired, price_per_tco2e_inr, payout_inr, receipt_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [batch.id, req.user.id, resolvedBuyerId, resolvedBuyerName, qty, resolvedPrice, payoutInr, receiptCode]
      );

      const balRes = await client.query(
        `SELECT COALESCE(SUM(tco2e_available) FILTER (WHERE status IN ('ACTIVE', 'PARTIALLY_RETIRED')), 0) AS total
         FROM credit_batches WHERE owner_id = $1`,
        [req.user.id]
      );

      await client.query('COMMIT');
      return res.json({
        success: true,
        serialId: batch.serial_id,
        retirement: retRows[0],
        remainingTco2e: remaining,
        newBalance: Number(Number(balRes.rows[0]?.total || 0).toFixed(3))
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  router.get('/retirements/:receiptCode', async (req, res) => {
    const code = (req.params.receiptCode || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ error: 'Receipt code is required.' });
    }
    const { rows } = await pool.query(
      `SELECT cr.receipt_code, cr.buyer_name, cr.tco2e_retired, cr.retired_at,
              cb.serial_id, cb.vintage_year,
              p.district, p.state, p.species
       FROM credit_retirements cr
       JOIN credit_batches cb ON cb.id = cr.batch_id
       JOIN parcels p ON p.id = cb.parcel_id
       WHERE cr.receipt_code = $1
       LIMIT 1`,
      [code]
    );
    const rec = rows[0];
    if (!rec) {
      return res.status(404).json({ error: 'Retirement receipt not found.' });
    }
    return res.json({
      verified: true,
      receiptCode: rec.receipt_code,
      serialId: rec.serial_id,
      vintageYear: rec.vintage_year,
      tco2eRetired: Number(rec.tco2e_retired),
      buyerName: rec.buyer_name,
      district: rec.district,
      state: rec.state,
      species: rec.species,
      retiredAt: rec.retired_at
    });
  });

  return router;
}

module.exports = { createCreditsRouter };
