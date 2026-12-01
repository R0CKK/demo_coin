const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { callMlEngine } = require('./assets');

const polygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.array(z.number()).min(2)).min(4)).min(1)
});

const demoScanSchema = z.object({
  species: z.string().trim().min(1).default('neem'),
  treeCount: z.coerce.number().int().min(0).max(500000).default(500),
  treeAgeYears: z.coerce.number().min(0).max(150).default(6),
  landArea: z.coerce.number().positive().max(250).default(3.5),
  hasRicePaddy: z.boolean().default(false),
  hasFarmPond: z.boolean().default(false),
  provider: z.enum(['auto', 'gee', 'planetary_computer']).default('auto'),
  geometry: polygonSchema
});

function estimatePolygonAreaHa(geometry) {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 4) return 0;
  const meanLat = (ring.reduce((s, p) => s + Number(p[1] || 0), 0) / ring.length) * (Math.PI / 180);
  const mLat = 111132.92;
  const mLon = 111319.49 * Math.max(0.2, Math.cos(meanLat));
  let area2 = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area2 += x1 * mLon * (y2 * mLat) - x2 * mLon * (y1 * mLat);
  }
  return Math.abs(area2) / 2 / 10000;
}

function createDemoRouter({ mlEngineUrl, demoRateLimitMax = 10 }) {
  const router = express.Router();

  const demoLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: demoRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demo satellite scan rate limit exceeded (max 10 per 5 minutes). Try again shortly.' }
  });

  router.post('/analyze-parcel', demoLimiter, async (req, res, next) => {
    try {
      const parsed = demoScanSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid demo parcel payload.', details: parsed.error.flatten() });
      }
      const data = parsed.data;
      const estimatedHa = estimatePolygonAreaHa(data.geometry);
      if (estimatedHa > 50) {
        return res.status(400).json({
          error: `Public demo scan is limited to polygons <= 50 ha (received ~${estimatedHa.toFixed(2)} ha).`
        });
      }

      const mlResult = await callMlEngine(mlEngineUrl, {
        geometry: data.geometry,
        declared: {
          species: data.species,
          treeCount: data.treeCount,
          treeAgeYears: data.treeAgeYears,
          landAreaAcres: data.landArea,
          hasRicePaddy: data.hasRicePaddy,
          hasFarmPond: data.hasFarmPond
        },
        options: {
          provider: data.provider,
          includeAreaContext: true,
          includeSpatialPreview: true
        }
      });

      return res.json(mlResult);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createDemoRouter };
