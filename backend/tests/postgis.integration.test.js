const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const request = require('supertest');
const pool = require('../db/pool');
const { createApp } = require('../app');
const { validateSinglePolygonGeometry } = require('../db/parcelRepo');

const RUN_PG = process.env.RUN_PG_TESTS === '1';

// Isolated test polygon in rural Vidarbha (far from demo Katol polygon)
const TEST_POLY = {
  type: 'Polygon',
  coordinates: [
    [
      [78.4100, 21.3100],
      [78.4130, 21.3100],
      [78.4130, 21.3130],
      [78.4100, 21.3130],
      [78.4100, 21.3100]
    ]
  ]
};

const ENCLOSING_BIG_POLY = {
  type: 'Polygon',
  coordinates: [
    [
      [78.4000, 21.3000],
      [78.4300, 21.3000],
      [78.4300, 21.3300],
      [78.4000, 21.3300],
      [78.4000, 21.3000]
    ]
  ]
};

const INNER_SUBSET_POLY = {
  type: 'Polygon',
  coordinates: [
    [
      [78.4105, 21.3105],
      [78.4125, 21.3105],
      [78.4125, 21.3125],
      [78.4105, 21.3125],
      [78.4105, 21.3105]
    ]
  ]
};

function startMockMl(decision = 'APPROVED') {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === '/api/v1/analyze-parcel') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            analysisDate: '2026-12-01',
            engineVersion: 'evidence-v1.0',
            providerUsed: 'planetary_computer',
            degradedMode: decision === 'MANUAL_REVIEW',
            degradedReasons: decision === 'MANUAL_REVIEW' ? ['STAC_NO_HANSEN_5YR'] : [],
            eligible: decision === 'APPROVED',
            decision,
            flags: decision === 'MANUAL_REVIEW' ? ['FLAG_STAC_NO_HANSEN_5YR'] : [],
            parcelAreaHa: 10.32,
            landCover: { treeCoverPct: 65, croplandPct: 20, grassShrubPct: 10, mangrovePct: 0, waterPct: 1, builtUpPct: 2, bareSoilPct: 2 },
            vegetationEvidence: { ndviMean12m: 0.72, ndviMin12m: 0.55, ndviMax12m: 0.83, ndviSeasonalityAmp: 0.28, ndreMean12m: 0.45, canopyHeightMeanM: 9.0, canopyHeightP90M: 12.0, recentForestLossPct5yr: 0, claimConsistencyScore: 0.9 },
            carbonAccounting: {
              unit: 'tCO2e/yr',
              tokenRatio: '1 CarbonCoin = 1 tCO2e',
              grossRemovalsCentral: 14.7,
              parcelOwnEmissions: { ricePaddyCh4Co2e: 0, pondWaterCh4Co2e: 0, recentClearingLossCo2e: 0, total: 0 },
              uncertaintyDiscountPct: 20,
              uncertaintyDeduction: 2.94,
              bufferPoolPct: 15,
              bufferDeduction: 1.76,
              netCreditableTco2eYr: 10.0,
              provisionalCreditableTco2eYr: 10.0,
              eligibleCarbonCoins: decision === 'APPROVED' ? 10.0 : 0.0
            },
            areaContext: { note: 'Info only', searchRadiusKm: 15, nearbyEmitters: [], viirsThermalAnomalies12m: 0, osmIndustrialOverlapPct: 0 },
            dataSources: ['Planetary Computer: sentinel-2-l2a']
          })
        );
        return;
      }
      if (req.url === '/api/v1/uncertainty-lookup') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            areaHa: 25.0,
            uncertaintyDiscountPct: 23.21,
            curve: { '0.5': 40.0, '1.5': 40.0, '5.0': 23.62, '25.0': 23.21 },
            source: 'Mock calibrated curve'
          })
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

describe('Live PostGIS Integration Suite', { skip: !RUN_PG }, () => {
  const testEmail = `pg_test_${Date.now()}@carboncoin.in`;
  let userId;
  let token;
  let createdParcelIds = [];

  before(async () => {
    await pool.query(`CREATE SEQUENCE IF NOT EXISTS credit_batch_serial_seq START 1000`);
  });

  after(async () => {
    if (createdParcelIds.length > 0) {
      await pool.query(`DELETE FROM credit_retirements WHERE batch_id IN (SELECT id FROM credit_batches WHERE parcel_id = ANY($1::uuid[]))`, [createdParcelIds]);
      await pool.query(`DELETE FROM credit_batches WHERE parcel_id = ANY($1::uuid[])`, [createdParcelIds]);
      await pool.query(`DELETE FROM verification_runs WHERE parcel_id = ANY($1::uuid[])`, [createdParcelIds]);
      await pool.query(`DELETE FROM parcels WHERE id = ANY($1::uuid[])`, [createdParcelIds]);
    }
    if (userId) {
      await pool.query(`UPDATE parcels SET cluster_id = NULL WHERE owner_id = $1`, [userId]);
      await pool.query(`DELETE FROM parcel_clusters WHERE owner_id = $1`, [userId]);
      await pool.query(`DELETE FROM kyc_verifications WHERE user_id = $1`, [userId]);
      await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    }
    await pool.end();
  });

  it('rejects self-splitting bowtie polygon that becomes a MultiPolygon under ST_MakeValid', async () => {
    const bowtie = {
      type: 'Polygon',
      coordinates: [[[78.5, 21.2], [78.6, 21.3], [78.6, 21.2], [78.5, 21.3], [78.5, 21.2]]]
    };
    await assert.rejects(() => validateSinglePolygonGeometry(bowtie, pool), { code: 'INVALID_POLYGON' });
  });

  it('enforces bidirectional >2% ST_Intersection overlap, reviewer minting, UNIQUE(parcel_id, vintage_year), and concurrent FOR UPDATE locks', async () => {
    const ml = await startMockMl('MANUAL_REVIEW');
    try {
      const app = createApp({ pool, mlEngineUrl: ml.url, rateLimitMax: 1000 });

      const signup = await request(app).post('/api/auth/signup').send({
        name: 'PG Integration Farmer',
        email: testEmail,
        phone: '9876543211',
        password: 'password123'
      });
      assert.strictEqual(signup.status, 201);
      userId = signup.body.user.id;
      token = signup.body.token;

      const kyc = await request(app)
        .post('/api/verify/identity')
        .set('Authorization', `Bearer ${token}`)
        .send({ aadhaarProvided: true, selfieProvided: true });
      assert.strictEqual(kyc.status, 200);
      token = kyc.body.token;

      // 1. Submit MANUAL_REVIEW parcel into live PostGIS
      const submit = await request(app)
        .post('/api/assets/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ species: 'neem', treeCount: 500, landArea: 25, treeAgeYears: 6, state: 'Maharashtra', geometry: TEST_POLY });
      assert.strictEqual(submit.status, 200);
      assert.strictEqual(submit.body.parcelStatus, 'MANUAL_REVIEW');
      createdParcelIds.push(submit.body.parcelId);

      // 2. Mutual overlap checks: inner subset AND enclosing big wrapper must both return 409 HARD_BLOCK_OVERLAP
      const overlapInner = await request(app)
        .post('/api/assets/scan')
        .set('Authorization', `Bearer ${token}`)
        .send({ species: 'neem', treeCount: 100, landArea: 3, treeAgeYears: 5, geometry: INNER_SUBSET_POLY });
      assert.strictEqual(overlapInner.status, 409);
      assert.strictEqual(overlapInner.body.code, 'HARD_BLOCK_OVERLAP');

      const overlapWrapper = await request(app)
        .post('/api/assets/scan')
        .set('Authorization', `Bearer ${token}`)
        .send({ species: 'neem', treeCount: 5000, landArea: 200, treeAgeYears: 5, geometry: ENCLOSING_BIG_POLY });
      assert.strictEqual(overlapWrapper.status, 409);
      assert.strictEqual(overlapWrapper.body.code, 'HARD_BLOCK_OVERLAP');

      // 3. Reviewer approves -> mints credit_batches via credit_batch_serial_seq
      const revLogin = await request(app).post('/api/auth/login').send({ emailOrPhone: 'reviewer@carboncoin.in', password: 'reviewer123' });
      assert.strictEqual(revLogin.status, 200);

      const revApprove = await request(app)
        .post(`/api/review/${submit.body.parcelId}/decision`)
        .set('Authorization', `Bearer ${revLogin.body.token}`)
        .send({ decision: 'APPROVED', notes: 'Live PostGIS verification pass' });
      assert.strictEqual(revApprove.status, 200);
      assert.ok(revApprove.body.batch?.serial_id?.startsWith('IN-CC-'));
      const batchId = revApprove.body.batch.id;

      // 4. Verify UNIQUE(parcel_id, vintage_year) prevents duplicate mint at SQL constraint level
      await assert.rejects(
        () =>
          pool.query(
            `INSERT INTO credit_batches (serial_id, parcel_id, owner_id, vintage_year, tco2e_issued, tco2e_available)
             VALUES ($1, $2, $3, $4, 1.0, 1.0)`,
            [`IN-CC-DUP-${Date.now()}`, submit.body.parcelId, userId, new Date().getFullYear()]
          ),
        { code: '23505' }
      );

      // 5. Concurrent retirement under real Postgres SELECT ... FOR UPDATE lock (10.0 tCO2e available; two 7.0 requests)
      const [ret1, ret2] = await Promise.all([
        request(app)
          .post('/api/credits/retire')
          .set('Authorization', `Bearer ${token}`)
          .send({ batchId, tco2eToSell: 7.0, buyerId: 'cb_01', buyerName: 'Viksit Bharat Clean Energy Corp' }),
        request(app)
          .post('/api/credits/retire')
          .set('Authorization', `Bearer ${token}`)
          .send({ batchId, tco2eToSell: 7.0, buyerId: 'cb_01', buyerName: 'Viksit Bharat Clean Energy Corp' })
      ]);

      assert.deepStrictEqual([ret1.status, ret2.status].sort(), [200, 400]);
      const winner = ret1.status === 200 ? ret1.body : ret2.body;
      assert.strictEqual(winner.remainingTco2e, 3);

      // 6. Verify public receipt endpoint resolves against live Postgres
      const receiptLookup = await request(app).get(`/api/credits/retirements/${winner.retirement.receipt_code}`);
      assert.strictEqual(receiptLookup.status, 200);
      assert.strictEqual(receiptLookup.body.verified, true);
      assert.strictEqual(receiptLookup.body.tco2eRetired, 7);

      // 7. Create FPO cluster and assign verified 25-ha parcel in live Postgres
      const fpoCode = `KATOL-FPO-${Date.now()}`;
      const createdCluster = await request(app)
        .post('/api/clusters')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Katol Smallholder FPO', fpoCode, district: 'Nagpur', state: 'Maharashtra' });
      assert.strictEqual(createdCluster.status, 201);
      const clusterId = createdCluster.body.cluster.id;

      const assignRes = await request(app)
        .post(`/api/clusters/${clusterId}/assign`)
        .set('Authorization', `Bearer ${token}`)
        .send({ parcelIds: [submit.body.parcelId] });
      assert.strictEqual(assignRes.status, 200);
      assert.strictEqual(assignRes.body.memberCount, 1);
      assert.ok(assignRes.body.pooledTotalTco2eYr >= assignRes.body.soloTotalTco2eYr);

      await pool.query('UPDATE parcels SET cluster_id = NULL WHERE cluster_id = $1', [clusterId]);
      await pool.query('DELETE FROM parcel_clusters WHERE id = $1', [clusterId]);
    } finally {
      ml.server.close();
    }
  });
});
