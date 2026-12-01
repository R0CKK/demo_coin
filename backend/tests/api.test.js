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
  const reviewerId = '77777777-7777-4777-8777-777777777777';
  const batchId = '22222222-2222-4222-8222-222222222222';
  const parcelId = '33333333-3333-4333-8333-333333333333';
  const passHash = bcrypt.hashSync('password123', 4);
  const revHash = bcrypt.hashSync('reviewer123', 4);

  const state = {
    seqVal: 1000,
    users: [
      { id: demoId, name: 'Raghav Sharma', email: 'demo@carboncoin.in', phone: '9876543210', password_hash: passHash, role: 'farmer', kyc_verified: true },
      { id: reviewerId, name: 'MRV Reviewer', email: 'reviewer@carboncoin.in', phone: '9876500001', password_hash: revHash, role: 'reviewer', kyc_verified: true }
    ],
    parcels: [
      { id: parcelId, owner_id: demoId, asset_type: 'Agroforestry', species: 'Teak', declared_tree_count: 350, declared_age_years: 7, declared_area_acres: 3.5, verified_area_ha: 1.416, state: 'Maharashtra', district: 'Nagpur', survey_number: 'MH-NGP-712-44A', status: 'VERIFIED', last_ndvi: 0.74, cluster_id: null, geom: KATOL_POLYGON, created_at: new Date().toISOString() }
    ],
    clusters: [],
    verificationRuns: [
      { id: '55555555-5555-4555-8555-000000000000', parcel_id: parcelId, eligible: true, decision: 'APPROVED', flags: [], carbon_balance_json: { grossRemovalsCentral: 23.529, parcelOwnEmissions: { total: 0 }, bufferPoolPct: 15, uncertaintyDiscountPct: 40, netCreditableTco2eYr: 12.0 }, created_at: new Date().toISOString() }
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
    if (q.includes("nextval('credit_batch_serial_seq')")) {
      state.seqVal += 1;
      return { rows: [{ seq: state.seqVal }] };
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
    if (q.includes('FROM users u') && q.includes('WHERE u.id = $1')) {
      const u = state.users.find((x) => x.id === params[0]);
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
      state.parcels.push({
        id: newParcelId,
        owner_id: params[0],
        asset_type: params[1],
        species: params[2],
        declared_tree_count: params[3],
        declared_age_years: params[4],
        declared_area_acres: params[5],
        verified_area_ha: params[6],
        state: params[7],
        district: params[8],
        survey_number: params[9],
        geom: JSON.parse(params[10]),
        status: params[11],
        last_ndvi: params[12],
        created_at: new Date().toISOString()
      });
      return { rows: [{ id: newParcelId }] };
    }
    if (q.includes('INSERT INTO verification_runs')) {
      const run = {
        id: `55555555-5555-4555-8555-${String(state.verificationRuns.length + 1).padStart(12, '0')}`,
        parcel_id: params[0],
        eligible: params[5],
        decision: params[6],
        flags: params[7],
        carbon_balance_json: JSON.parse(params[10]),
        created_at: new Date().toISOString()
      };
      state.verificationRuns.push(run);
      return { rows: [{ id: run.id }] };
    }
    if (q.includes("WHERE p.status IN ('MANUAL_REVIEW', 'REVERSAL_FLAGGED')")) {
      const rows = state.parcels
        .filter((p) => ['MANUAL_REVIEW', 'REVERSAL_FLAGGED'].includes(p.status))
        .map((p) => {
          const owner = state.users.find((u) => u.id === p.owner_id);
          const vr = [...state.verificationRuns].reverse().find((r) => r.parcel_id === p.id);
          return {
            ...p,
            owner_name: owner?.name || 'Farmer',
            verification_run_id: vr?.id || null,
            flags: vr?.flags || [],
            carbon_balance_json: vr?.carbon_balance_json || {}
          };
        });
      return { rows };
    }
    if (q.includes("UPDATE parcels SET status = 'REVERSAL_FLAGGED'")) {
      const p = state.parcels.find((x) => x.id === params[0]);
      if (!p) return { rows: [] };
      p.status = 'REVERSAL_FLAGGED';
      return { rows: [p] };
    }
    if (q.includes('UPDATE parcels SET status = $1')) {
      const p = state.parcels.find((x) => x.id === params[1]);
      if (!p) return { rows: [] };
      p.status = params[0];
      return { rows: [p] };
    }
    if (q.includes('SELECT id, carbon_balance_json FROM verification_runs')) {
      const vr = [...state.verificationRuns].reverse().find((r) => r.parcel_id === params[0]);
      return { rows: vr ? [vr] : [] };
    }
    if (q.includes('UPDATE verification_runs')) {
      const vr = [...state.verificationRuns].reverse().find((r) => r.parcel_id === params[4]);
      if (vr) {
        vr.decision = params[0];
        vr.eligible = params[1];
        vr.reviewer_notes = params[2];
      }
      return { rows: [] };
    }
    if (q.includes("UPDATE credit_batches SET status = 'FROZEN'")) {
      state.batches
        .filter((b) => b.parcel_id === params[0] && ['ACTIVE', 'PARTIALLY_RETIRED'].includes(b.status))
        .forEach((b) => { b.status = 'FROZEN'; });
      return { rows: [] };
    }
    if (q.includes('INSERT INTO credit_batches')) {
      const existing = state.batches.find((b) => b.parcel_id === params[1] && b.vintage_year === params[4]);
      if (existing && q.includes('ON CONFLICT')) {
        return { rows: [] };
      }
      const b = { id: `66666666-6666-4666-8666-${String(state.batches.length + 1).padStart(12, '0')}`, serial_id: params[0], parcel_id: params[1], verification_run_id: params[2], owner_id: params[3], vintage_year: params[4], tco2e_issued: params[5], tco2e_available: params[5], buffer_withheld_tco2e: params[6], status: 'ACTIVE', issued_at: new Date().toISOString() };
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
    if (q.includes('FROM credit_retirements cr') && q.includes('WHERE cr.receipt_code = $1')) {
      const rec = state.retirements.find((r) => r.receipt_code === params[0]);
      if (!rec) return { rows: [] };
      const batch = state.batches.find((b) => b.id === rec.batch_id);
      const parcel = state.parcels.find((p) => p.id === batch?.parcel_id);
      return {
        rows: [{
          receipt_code: rec.receipt_code,
          buyer_name: rec.buyer_name,
          tco2e_retired: rec.tco2e_retired,
          retired_at: rec.retired_at || new Date().toISOString(),
          serial_id: batch?.serial_id,
          vintage_year: batch?.vintage_year || 2026,
          district: parcel?.district || 'Nagpur',
          state: parcel?.state || 'Maharashtra',
          species: parcel?.species || 'Teak'
        }]
      };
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
      const rec = { id: `ret_${state.retirements.length + 1}`, batch_id: params[0], seller_id: params[1], buyer_id: params[2], buyer_name: params[3], tco2e_retired: params[4], price_per_tco2e_inr: params[5], payout_inr: params[6], receipt_code: params[7], retired_at: new Date().toISOString() };
      state.retirements.push(rec);
      return { rows: [rec] };
    }
    if (q.includes("WHERE p.status = 'VERIFIED'") && !q.includes('p.cluster_id')) {
      return { rows: state.parcels.filter((p) => p.status === 'VERIFIED') };
    }
    if (q.includes('FROM parcel_clusters c')) {
      return {
        rows: state.clusters
          .filter((c) => c.owner_id === params[0])
          .map((c) => {
            const members = state.parcels.filter((p) => p.cluster_id === c.id && p.status === 'VERIFIED');
            return {
              ...c,
              member_count: members.length,
              aggregate_ha: members.reduce((s, m) => s + Number(m.verified_area_ha || 0), 0)
            };
          })
      };
    }
    if (q.includes('INSERT INTO parcel_clusters')) {
      const [name, fpo_code, district, stateName, owner_id] = params;
      if (state.clusters.some((c) => c.fpo_code === fpo_code)) {
        const err = new Error('duplicate');
        err.code = '23505';
        throw err;
      }
      const c = {
        id: `88888888-8888-4888-8888-${String(state.clusters.length + 1).padStart(12, '0')}`,
        name,
        fpo_code,
        district,
        state: stateName,
        owner_id,
        status: 'ACTIVE',
        created_at: new Date().toISOString()
      };
      state.clusters.push(c);
      return { rows: [c] };
    }
    if (q.includes('SELECT * FROM parcel_clusters WHERE id = $1 AND owner_id = $2')) {
      const c = state.clusters.find((x) => x.id === params[0] && x.owner_id === params[1]);
      return { rows: c ? [c] : [] };
    }
    if (q.includes('UPDATE parcels SET cluster_id = $1')) {
      const [clusterId, parcelIds, ownerId] = params;
      state.parcels.forEach((p) => {
        if (parcelIds.includes(p.id) && p.owner_id === ownerId && p.status === 'VERIFIED') {
          p.cluster_id = clusterId;
        }
      });
      return { rows: [] };
    }
    if (q.includes('WHERE p.cluster_id = $1 AND p.status =')) {
      const members = state.parcels
        .filter((p) => p.cluster_id === params[0] && p.status === 'VERIFIED')
        .map((p) => {
          const vr = [...state.verificationRuns].reverse().find((r) => r.parcel_id === p.id);
          return {
            id: p.id,
            verified_area_ha: p.verified_area_ha,
            carbon_balance_json: vr?.carbon_balance_json || {}
          };
        });
      return { rows: members };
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
          carbonAccounting: { unit: 'tCO2e/yr', tokenRatio: '1 CarbonCoin = 1 tCO2e', grossRemovalsCentral: 9.42, parcelOwnEmissions: { ricePaddyCh4Co2e: 0, pondWaterCh4Co2e: 0.04, recentClearingLossCo2e: 0, total: 0.04 }, uncertaintyDiscountPct: 20, uncertaintyDeduction: 1.88, bufferPoolPct: 15, bufferDeduction: 1.13, netCreditableTco2eYr: decision === 'BLOCKED' ? 0 : 6.37, provisionalCreditableTco2eYr: decision === 'BLOCKED' ? 0 : 6.37, eligibleCarbonCoins: decision === 'APPROVED' ? 6.37 : 0 },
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

  it('mints credit_batches when reviewer approves a MANUAL_REVIEW parcel and prevents duplicate mints', async () => {
    const ml = await startMockMlServer('MANUAL_REVIEW');
    try {
      const mrvApp = createApp({ pool: mockPool, mlEngineUrl: ml.url, rateLimitMax: 1000 });
      const farmerLogin = await request(mrvApp).post('/api/auth/login').send({ emailOrPhone: 'demo@carboncoin.in', password: 'password123' });
      const submitted = await request(mrvApp)
        .post('/api/assets/verify')
        .set('Authorization', `Bearer ${farmerLogin.body.token}`)
        .send({ species: 'neem', treeCount: 500, landArea: 3.5, treeAgeYears: 6, state: 'Maharashtra', geometry: KATOL_POLYGON });

      assert.strictEqual(submitted.status, 200);
      assert.strictEqual(submitted.body.parcelStatus, 'MANUAL_REVIEW');
      assert.strictEqual(submitted.body.batch, null);

      const revLogin = await request(mrvApp).post('/api/auth/login').send({ emailOrPhone: 'reviewer@carboncoin.in', password: 'reviewer123' });
      const queueRes = await request(mrvApp).get('/api/review/queue').set('Authorization', `Bearer ${revLogin.body.token}`);
      assert.strictEqual(queueRes.status, 200);
      assert.strictEqual(queueRes.body.queue.length, 1);

      const approve1 = await request(mrvApp)
        .post(`/api/review/${submitted.body.parcelId}/decision`)
        .set('Authorization', `Bearer ${revLogin.body.token}`)
        .send({ decision: 'APPROVED', notes: 'Verified high-res imagery' });
      assert.strictEqual(approve1.status, 200);
      assert.ok(approve1.body.batch.serial_id.startsWith('IN-CC-'));
      assert.strictEqual(Number(approve1.body.batch.tco2e_issued), 6.37);

      // Idempotent second approval does not mint a duplicate batch
      const approve2 = await request(mrvApp)
        .post(`/api/review/${submitted.body.parcelId}/decision`)
        .set('Authorization', `Bearer ${revLogin.body.token}`)
        .send({ decision: 'APPROVED' });
      assert.strictEqual(approve2.status, 200);
      const matchingBatches = mockPool.state.batches.filter((b) => b.parcel_id === submitted.body.parcelId);
      assert.strictEqual(matchingBatches.length, 1);
    } finally {
      ml.server.close();
    }
  });

  it('exposes public GET /api/credits/retirements/:receiptCode and flags NDVI reversal via POST /api/review/run-reverify', async () => {
    const farmerLogin = await request(app).post('/api/auth/login').send({ emailOrPhone: 'demo@carboncoin.in', password: 'password123' });
    const retRes = await request(app)
      .post('/api/credits/retire')
      .set('Authorization', `Bearer ${farmerLogin.body.token}`)
      .send({ batchId: '22222222-2222-4222-8222-222222222222', tco2eToSell: 2.5, buyerId: 'cb_01', buyerName: 'Viksit Bharat Clean Energy Corp' });
    assert.strictEqual(retRes.status, 200);

    const receiptCode = retRes.body.retirement.receipt_code;
    const publicRes = await request(app).get(`/api/credits/retirements/${receiptCode}`);
    assert.strictEqual(publicRes.status, 200);
    assert.strictEqual(publicRes.body.receiptCode, receiptCode);
    assert.strictEqual(Number(publicRes.body.tco2eRetired), 2.5);
    assert.strictEqual(publicRes.body.sellerEmail, undefined);

    const revLogin = await request(app).post('/api/auth/login').send({ emailOrPhone: 'reviewer@carboncoin.in', password: 'reviewer123' });
    const reverify = await request(app)
      .post('/api/review/run-reverify')
      .set('Authorization', `Bearer ${revLogin.body.token}`)
      .send({ parcelId: '33333333-3333-4333-8333-333333333333', simulatedNdviDrop: -0.25 });
    assert.strictEqual(reverify.status, 200);
    assert.strictEqual(reverify.body.flaggedParcels.length, 1);
    assert.strictEqual(mockPool.state.parcels[0].status, 'REVERSAL_FLAGGED');
    assert.strictEqual(mockPool.state.batches[0].status, 'FROZEN');
  });

  it('creates an FPO cluster and calculates pooled uncertainty uplift on verified parcels', async () => {
    const ml = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        areaHa: 6.4,
        uncertaintyDiscountPct: 23.62,
        curve: { '0.5': 40.0, '1.5': 40.0, '5.0': 23.62, '25.0': 23.21 },
        source: 'GEE (6 Indian Agro-Climatic Zones)'
      }));
    });
    await new Promise((resolve) => ml.listen(0, '127.0.0.1', resolve));
    const mlUrl = `http://127.0.0.1:${ml.address().port}`;
    try {
      const fpoApp = createApp({ pool: mockPool, mlEngineUrl: mlUrl, rateLimitMax: 1000 });
      const login = await request(fpoApp).post('/api/auth/login').send({ emailOrPhone: 'demo@carboncoin.in', password: 'password123' });

      const created = await request(fpoApp)
        .post('/api/clusters')
        .set('Authorization', `Bearer ${login.body.token}`)
        .send({ name: 'Katol Gram FPO', fpoCode: 'KATOL-FPO-01', district: 'Nagpur', state: 'Maharashtra' });
      assert.strictEqual(created.status, 201);
      const clusterId = created.body.cluster.id;

      const assign = await request(fpoApp)
        .post(`/api/clusters/${clusterId}/assign`)
        .set('Authorization', `Bearer ${login.body.token}`)
        .send({ parcelIds: ['33333333-3333-4333-8333-333333333333'] });
      assert.strictEqual(assign.status, 200);
      assert.strictEqual(assign.body.memberCount, 1);
      assert.strictEqual(assign.body.soloUncertaintyPct, 40);
      assert.strictEqual(assign.body.pooledUncertaintyPct, 23.62);
      assert.ok(assign.body.upliftTco2eYr > 0);
      assert.ok(assign.body.upliftPct > 20);

      const listRes = await request(fpoApp)
        .get('/api/clusters')
        .set('Authorization', `Bearer ${login.body.token}`);
      assert.strictEqual(listRes.status, 200);
      assert.strictEqual(listRes.body.clusters.length, 1);
      assert.strictEqual(listRes.body.clusters[0].memberCount, 1);
    } finally {
      ml.close();
    }
  });

  it('exposes public rate-limited POST /api/demo/analyze-parcel with includeSpatialPreview and 50 ha cap', async () => {
    let seenBody = null;
    const ml = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        seenBody = JSON.parse(raw);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          decision: 'APPROVED',
          spatialPreview: [{ geometry: KATOL_POLYGON, wcClass: 10, ndvi: 0.74, canopyHeightM: 8.5 }],
          areaContext: { nearbyEmitters: [{ name: 'Koradi TPS', sector: 'power', distanceKm: 11.2, latitude: 21.2489, longitude: 79.0989, source: 'Climate TRACE v7' }] }
        }));
      });
    });
    await new Promise((resolve) => ml.listen(0, '127.0.0.1', resolve));
    const mlUrl = `http://127.0.0.1:${ml.address().port}`;
    try {
      const demoApp = createApp({ pool: mockPool, mlEngineUrl: mlUrl, rateLimitMax: 1000, demoRateLimitMax: 2 });

      // No Authorization header required on /api/demo/analyze-parcel
      const okRes = await request(demoApp)
        .post('/api/demo/analyze-parcel')
        .send({ species: 'neem', treeCount: 500, treeAgeYears: 6, landArea: 3.5, geometry: KATOL_POLYGON });
      assert.strictEqual(okRes.status, 200);
      assert.strictEqual(seenBody.options.includeSpatialPreview, true);
      assert.strictEqual(okRes.body.spatialPreview.length, 1);

      // Oversized > 50 ha rejected with 400
      const bigPoly = {
        type: 'Polygon',
        coordinates: [[[78.5, 21.2], [78.55, 21.2], [78.55, 21.25], [78.5, 21.25], [78.5, 21.2]]]
      };
      const capRes = await request(demoApp)
        .post('/api/demo/analyze-parcel')
        .send({ species: 'neem', geometry: bigPoly });
      assert.strictEqual(capRes.status, 400);

      // Third call triggers per-demo rate limit (max=2)
      const limitedRes = await request(demoApp)
        .post('/api/demo/analyze-parcel')
        .send({ species: 'neem', geometry: KATOL_POLYGON });
      assert.strictEqual(limitedRes.status, 429);
    } finally {
      ml.close();
    }
  });
});
