const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const defaultPool = require('./db/pool');
const { errorHandler } = require('./middleware/errorHandler');
const { createAuthRouter } = require('./routes/auth');
const { createVerifyRouter } = require('./routes/verify');
const { createAssetsRouter } = require('./routes/assets');
const { createCreditsRouter } = require('./routes/credits');
const { createReviewRouter } = require('./routes/review');
const { createClustersRouter } = require('./routes/clusters');
const { createDemoRouter } = require('./routes/demo');

function createApp(options = {}) {
  const pool = options.pool || defaultPool;
  const mlEngineUrl = options.mlEngineUrl || process.env.ML_ENGINE_URL || 'http://localhost:8000';

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || process.env.FRONTEND_ORIGIN || '*'
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: options.rateLimitMax || 120,
    standardHeaders: true,
    legacyHeaders: false
  });
  app.use('/api', limiter);

  app.get('/', (_req, res) => {
    res.send('CarbonCoin MRV API Gateway is alive.');
  });

  app.get('/api/health', async (_req, res) => {
    let dbOk = false;
    try {
      await pool.query('SELECT 1');
      dbOk = true;
    } catch {
      dbOk = false;
    }
    res.json({
      status: 'ok',
      service: 'CarbonCoin Backend API',
      version: '2.0.0',
      tokenRatio: '1 CarbonCoin = 1 tCO2e',
      dbConnected: dbOk,
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', createAuthRouter({ pool }));
  app.use('/api/verify', createVerifyRouter({ pool }));
  app.use('/api/assets', createAssetsRouter({ pool, mlEngineUrl }));
  app.use('/api/credits', createCreditsRouter({ pool }));
  app.use('/api/review', createReviewRouter({ pool, mlEngineUrl }));
  app.use('/api/clusters', createClustersRouter({ pool, mlEngineUrl }));
  app.use('/api/demo', createDemoRouter({ mlEngineUrl, demoRateLimitMax: options.demoRateLimitMax }));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
