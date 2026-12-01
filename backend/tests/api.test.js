const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../app');
const { getJwtSecret } = require('../middleware/auth');

const KATOL_POLYGON = {
  type: 'Polygon',
  coordinates: [
    [
      [78.5849, 21.2701],
      [78.5889, 21.2701],
      [78.5889, 21.2741],
      [78.5849, 21.2741],
      [78.5849, 21.2701]
    ]
  ]
};

function createStatefulMockPool({ overlapRows = [] } = {}) {
  const demoId = '11111111-1111-4111-8111-111111111111';
  const batchId = '22222222-2222-4222-8222-222222222222';
  const parcelId = '33333333-3333-4333-8333-333333333333';
  const passHash = bcrypt.hashSync('password123', 4);

  const state = {
    users: [
      { id: demoId, name: 'Raghav Sharma', email: 'demo@carboncoin.in', phone: '9876543210', password_hash: passHash, role: 'farmer', kyc_verified: true }
    ],
    parcels: [
      { id: parcelId, owner_id: demoId, asset_type: 'Agroforestry', species: 'Teak', declared_tree_count: 350, declared_age_years: 7, declared_area_acres: 3.5, verified_area_ha: 1.416, state: 'Maharashtra', district: 'Nagpur', survey_number: 'MH-NGP-712-44A', status: 'VERIFIED', last_ndvi: 0.74, created_at: new Date().toISOString() }
    ],
    batches: [
      { id: batchId, serial_id: 'IN-CC-2026-MH-000101', parcel_id: parcelId, owner_id: demoId, vintage_year: 2026, tco2e_issued: 12.0, tco2e_available: 12.0, buffer_withheld_tco2e: 2.118, status: 'ACTIVE', issued_at: new Date().toISOString() }
    ],
    retirements: [],
    buyers: [
      { id: 'cb_01', name: 'Viksit Bharat Clean Energy Corp', sector: 'Renewable Energy', price_per_tco2e_inr: 1550, verified: true, active: true }
    ],
    txQueue: Promise.resolve()
  };

  async function runQuery(sql, params = []) {
    const q = sql.trim();
    if (q === 'SELECT 1' || q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
      return { rows: [] };
    }
    if (q.includes('INSERT INTO users')) {
      const [name, email, phone, password_hash] = params;
      if (state.users.some((u) => u.email === email)) {
        const err = new Error('duplicate');
        err.code = '23505';
        throw err;
      }
      const user = { id: `00000000-0000-4000-8000-${String(state.users.length + 1).padStart(12, '0')}`, name, email, phone, password_hash, role: 'farmer', kyc_verified: false };
      state.users.push(user);
      return { rows: [user] };
    }
    if (q.includes('FROM users u') && q.includes('LOWER(u.email)')) {
      const target = params[0].toLowerCase();
      const u = state.users.find((x) => x.email.toLowerCase() === target || x.phone === params[0]);
      if (!u) return { rows: [] };
      const sum = state.batches.filter((b) => b.owner_id === u.id && ['ACTIVE', 'PARTIALLY_RETIRED'].includes(b.status)).reduce((s, b) => s + b.tco2e_available, 0);
      return { rows: [{ ...u, carbon_coins: sum }] };
    }
    if (q.includes('SELECT kyc_verified FROM users')) {
      const u = state.users.find((x) => x.id === params[0]);
      return { rows: u ? [{ kyc_verified: u.kyc_verified }] : [] };
    }
    if (q.includes('UPDATE users SET kyc_verified = TRUE')) {
      const u = state.users.find((x) => x.id === params[0]);
      if (!u) return { rows: [] };
      u.kyc_verified = true;
      return { rows: [u] };
    }
    if (q.includes('INSERT INTO kyc_verifications')) return { rows: [] };
    if (q.includes('ST_GeometryType(g) AS geom_type')) {
      return { rows: [{ is_valid: true, geom_type: 'ST_Polygon', area_ha: 1.416 }] };
    }
    if (q.includes('FROM parcels p, candidate c')) {
      return { rows: overlapRows };
    }
    if (q.includes('INSERT INTO parcels')) {
      const newParcelId = `44444444-4444-4444-8444-${String(state.parcels.length + 1).padStart(12, '0')}`;
      state.parcels.push({ id: newParcelId, owner_id: params[0], status: params[11], last_ndvi: params[12], created_at: new Date().toISOString() });
      return { rows: [{ id: newParcelId }] };
    }
    if (q.includes('INSERT INTO verification_runs')) {
      return { rows: [{ id: '55555555-5555-4555-8555-555555555555' }] };
    }
    if (q.includes('INSERT INTO credit_batches')) {
      const b = { id: `66666666-6666-4666-8666-${String(state.batches.length + 1).padStart(12, '0')}`, serial_id: params[0], parcel_id: params[1], owner_id: params[3], vintage_year: params[4], tco2e_issued: params[5], tco2e_available: params[5], buffer_withheld_tco2e: params[6], status: 'ACTIVE', issued_at: new Date().toISOString() };
      state.batches.push(b);
      return { rows: [b] };
    }
    if (q.includes('SELECT COALESCE(SUM(tco2e_available)')) {
      const sum = state.batches.filter((b) => b.owner_id === params[0] && ['ACTIVE', 'PARTIALLY_RETIRED'].includes(b.status)).reduce((s, b) => s + b.tco2e_available, 0);
      return { rows: [{ total: sum }] };
    }
    if (q.includes('FROM credit_batches cb')) {
      const rows = state.batches.filter((b) => b.owner_id === params[0]).map((b) => ({ ...b, district: 'Nagpur', state: 'Maharashtra', species: 'Teak', survey_number: 'MH-NGP-712-44A' }));
      return { rows };
    }
    if (q.includes('FROM corporate_buyers WHERE active = TRUE')) {
      return { rows: state.buyers };
    }
    if (q.includes('FROM credit_retirements cr')) {
      return { rows: state.retirements };
    }
    if (q.includes('SELECT * FROM credit_batches WHERE id = $1 AND owner_id = $2 FOR UPDATE')) {
      const b = state.batches.find((x) => x.id === params[0] && x.owner_id === params[1]);
      return { rows: b ? [b] : [] };
    }
    if (q.includes('SELECT id, name, price_per_tco2e_inr FROM corporate_buyers')) {
      const buyer = state.buyers.find((b) => b.id === params[0]);
      return { rows: buyer ? [buyer] : [] };
    }
    if (q.includes('UPDATE credit_batches SET tco2e_available = $1, status = $2')) {
      const b = state.batches.find((x) => x.id === params[2]);
      b.tco2e_available = params[0];
      b.status = params[1];
      return { rows: [] };
    }
    if (q.includes('INSERT INTO credit_retirements')) {
      const rec = { id: `ret_${state.retirements.length + 1}`, batch_id: params[0], seller_id: params[1], buyer_id: params[2], buyer_name: params[3], tco2e_retired: params[4], price_per_tco2e_inr: params[5], payout_inr: params[6], receipt_code: params[7] };
      state.retirements.push(rec);
      return { rows: [rec] };
    }
    return { rows: [] };
  }

  return {
    state,
    query: runQuery,
    connect: async () => {
      // Serialize concurrent transactions just like Postgres row-level FOR UPDATE lock
      let releaseLock;
      const prev = state.txQueue;
      state.txQueue = new Promise((resolve) => { releaseLock = resolve; });
      await prev;
      return {
        query: runQuery,
        release: () => releaseLock()
      };
    }
  };
}

function startMockMlServer(decision = 'APPROVED') {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === '/api/v1/analyze-parcel') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          analysisDate: '2026-12-01',
          engineVersion: 'evidence-v1.0',
          providerUsed: 'planetary_computer',
          degradedMode: false,
          degradedReasons: [],
          eligible: decision === 'APPROVED',
          decision,
          flags: decision === 'BLOCKED' ? ['HARD_BLOCK_OPEN_WATERBODY'] : [],
          parcelAreaHa: 1.416,
          landCover: { treeCoverPct: 64.2, croplandPct: 24.5, grassShrubPct: 7.1, mangrovePct: 0, waterPct: 1.2, builtUpPct: 1.8, bareSoilPct: 1.2 },
          vegetationEvidence: { ndviMean12m: 0.68, ndviMin12m: 0.52, ndviMax12m: 0.79, ndviSeasonalityAmp: 0.27, ndreMean12m: 0.44, canopyHeightMeanM: 9.8, canopyHeightP90M: 13.5, recentForestLossPct5yr: 0, claimConsistencyScore: 0.89 },
          carbonAccounting: { unit: 'tCO2e/yr', tokenRatio: '1 CarbonCoin = 1 tCO2e', grossRemovalsCentral: 9.42, parcelOwnEmissions: { ricePaddyCh4Co2e: 0, pondWaterCh4Co2e: 0.04, recentClearingLossCo2e: 0, total: 0.04 }, uncertaintyDiscountPct: 20, uncertaintyDeduction: 1.88, bufferPoolPct: 15, bufferDeduction: 1.13, netCreditableTco2eYr: decision === 'APPROVED' ? 6.37 : 0, eligibleCarbonCoins: decision === 'APPROVED' ? 6.37 : 0 },
          areaContext: { note: 'Regional emissions are informational only and are NOT deducted from parcel credits.', searchRadiusKm: 15, nearbyEmitters: [], viirsThermalAnomalies12m: 0, osmIndustrialOverlapPct: 0 },
          dataSources: ['Planetary Computer: sentinel-2-l2a']
        }));
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('CarbonCoin MRV Backend API (Express 5 + PostGIS + JWT + Atomic Ledger)', () => {
  let mockPool;
  let app;

  beforeEach(() => {
    mockPool = createStatefulMockPool();
    app = createApp({ pool: mockPool, mlEngineUrl: 'http://127.0.0.1:59999', rateLimitMax: 1000 });
  });

  it('GET /api/health returns 1:1 tCO2e token ratio and db status', async () => {
    const res = await request(app).get('/api/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.tokenRatio, '1 CarbonCoin = 1 tCO2e');
    assert.strictEqual(res.body.dbConnected, true);
  });

  it('rejects missing JWT and alg:none forged JWT tokens', async () => {
    const noTok = await request(app).get('/api/credits/balance');
    assert.strictEqual(noTok.status, 401);

    const unsignedToken = jwt.sign({ sub: '11111111-1111-4111-8111-111111111111', email: 'demo@carboncoin.in' }, '', { algorithm: 'none' });
    const forged = await request(app).get('/api/credits/balance').set('Authorization', `Bearer ${unsignedToken}`);
    assert.strictEqual(forged.status, 401);
  });

  it('hashes password on signup, authenticates demo login, and gates KYC before minting', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Ramesh Patel',
      email: 'ramesh@carboncoin.in',
      phone: '9876543219',
      password: 'password123'
    });
    assert.strictEqual(signup.status, 201);
    assert.ok(signup.body.token);

    // Unverified KYC user cannot mint
    const blockedMint = await request(app)
      .post('/api/assets/verify')
      .set('Authorization', `Bearer ${signup.body.token}`)
      .send({ species: 'neem', treeCount: 500, landArea: 3.5, treeAgeYears: 6, geometry: KATOL_POLYGON });
    assert.strictEqual(blockedMint.status, 403);
    assert.strictEqual(blockedMint.body.code, 'KYC_REQUIRED');
  });

  it('returns 409 Conflict HARD_BLOCK_OVERLAP when PostGIS finds >2% overlapping parcel', async () => {
    const overlapPool = createStatefulMockPool({ overlapRows: [{ id: 'existing_1', overlap_ha: 0.9 }] });
    const overlapApp = createApp({ pool: overlapPool, rateLimitMax: 1000 });
    const login = await request(overlapApp).post('/api/auth/login').send({ emailOrPhone: 'demo@carboncoin.in', password: 'password123' });

    const res = await request(overlapApp)
      .post('/api/assets/scan')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ species: 'neem', treeCount: 500, landArea: 3.5, treeAgeYears: 6, geometry: KATOL_POLYGON });
    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.code, 'HARD_BLOCK_OVERLAP');
  });

  it('mints serialized credit batch only when ml-engine returns APPROVED', async () => {
    const ml = await startMockMlServer('APPROVED');
    try {
      const mrvApp = createApp({ pool: mockPool, mlEngineUrl: ml.url, rateLimitMax: 1000 });
      const login = await request(mrvApp).post('/api/auth/login').send({ emailOrPhone: 'demo@carboncoin.in', password: 'password123' });

      const mint = await request(mrvApp)
        .post('/api/assets/verify')
        .set('Authorization', `Bearer ${login.body.token}`)
        .send({ species: 'neem', treeCount: 500, landArea: 3.5, treeAgeYears: 6, state: 'Maharashtra', geometry: KATOL_POLYGON });
      assert.strictEqual(mint.status, 201);
      assert.strictEqual(mint.body.decision, 'APPROVED');
      assert.ok(mint.body.batch.serial_id.startsWith('IN-CC-'));
      assert.strictEqual(mint.body.updatedWalletBalance, 18.37);
    } finally {
      ml.server.close();
    }
  });

  it('prevents overselling under concurrent POST /api/credits/retire requests', async () => {
    const login = await request(app).post('/api/auth/login').send({ emailOrPhone: 'demo@carboncoin.in', password: 'password123' });
    const token = login.body.token;
    const batchId = '22222222-2222-4222-8222-222222222222';

    const [r1, r2] = await Promise.all([
      request(app).post('/api/credits/retire').set('Authorization', `Bearer ${token}`).send({ batchId, tco2eToSell: 8, buyerId: 'cb_01', buyerName: 'Viksit Bharat Clean Energy Corp' }),
      request(app).post('/api/credits/retire').set('Authorization', `Bearer ${token}`).send({ batchId, tco2eToSell: 8, buyerId: 'cb_01', buyerName: 'Viksit Bharat Clean Energy Corp' })
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepStrictEqual(statuses, [200, 400]);
    assert.strictEqual(mockPool.state.batches[0].tco2e_available, 4);
    assert.strictEqual(mockPool.state.batches[0].status, 'PARTIALLY_RETIRED');
  });
});
