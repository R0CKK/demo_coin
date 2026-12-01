const bcrypt = require('bcryptjs');
const defaultPool = require('./pool');

const DEMO_KATOL_POLYGON = {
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

async function seedDatabase(db = defaultPool) {
  const demoPassHash = await bcrypt.hash('password123', 12);
  const reviewerPassHash = await bcrypt.hash('reviewer123', 12);

  const demoUserRes = await db.query(
    `INSERT INTO users (name, email, phone, password_hash, role, kyc_verified, kyc_verified_at)
     VALUES ($1, $2, $3, $4, 'farmer', TRUE, NOW())
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, email`,
    ['Raghav Sharma', 'demo@carboncoin.in', '9876543210', demoPassHash]
  );
  const demoUserId = demoUserRes.rows[0].id;

  await db.query(
    `INSERT INTO users (name, email, phone, password_hash, role, kyc_verified, kyc_verified_at)
     VALUES ($1, $2, $3, $4, 'reviewer', TRUE, NOW())
     ON CONFLICT (email) DO NOTHING`,
    ['MRV Reviewer', 'reviewer@carboncoin.in', '9876500001', reviewerPassHash]
  );

  const existingParcel = await db.query(
    `SELECT id FROM parcels WHERE owner_id = $1 AND survey_number = $2 LIMIT 1`,
    [demoUserId, 'MH-NGP-712-44A']
  );

  let parcelId = existingParcel.rows[0]?.id;
  if (!parcelId) {
    const parcelRes = await db.query(
      `INSERT INTO parcels (
         owner_id, asset_type, species, declared_tree_count, declared_age_years,
         declared_area_acres, verified_area_ha, state, district, survey_number,
         geom, status, last_ndvi
       )
       VALUES (
         $1, 'Agroforestry & Teak Plantation', 'Teak & Bamboo', 350, 7.0,
         3.500, 1.4164, 'Maharashtra', 'Nagpur', 'MH-NGP-712-44A',
         ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 'VERIFIED', 0.740
       )
       RETURNING id`,
      [demoUserId, JSON.stringify(DEMO_KATOL_POLYGON)]
    );
    parcelId = parcelRes.rows[0].id;

    const runRes = await db.query(
      `INSERT INTO verification_runs (
         parcel_id, engine_version, provider_used, degraded_mode, eligible, decision, flags,
         land_cover_json, vegetation_evidence_json, carbon_balance_json, area_context_json, data_sources
       )
       VALUES (
         $1, 'evidence-v1.0', 'planetary_computer', FALSE, TRUE, 'APPROVED', '{}',
         $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb,
         ARRAY['ESA/WorldCover/v200', 'COPERNICUS/S2_SR_HARMONIZED', 'Climate TRACE API v7']
       )
       RETURNING id`,
      [
        parcelId,
        JSON.stringify({ treeCoverPct: 68.4, croplandPct: 21.0, grassShrubPct: 7.4, mangrovePct: 0, waterPct: 1.0, builtUpPct: 1.2, bareSoilPct: 1.0 }),
        JSON.stringify({ ndviMean12m: 0.74, ndviMin12m: 0.58, ndviMax12m: 0.84, ndviSeasonalityAmp: 0.26, ndreMean12m: 0.48, canopyHeightMeanM: 10.4, canopyHeightP90M: 14.1, recentForestLossPct5yr: 0, claimConsistencyScore: 0.92 }),
        JSON.stringify({ unit: 'tCO2e/yr', tokenRatio: '1 CarbonCoin = 1 tCO2e', grossRemovalsCentral: 17.647, parcelOwnEmissions: { ricePaddyCh4Co2e: 0, pondWaterCh4Co2e: 0, recentClearingLossCo2e: 0, total: 0 }, uncertaintyDiscountPct: 20, uncertaintyDeduction: 3.529, bufferPoolPct: 15, bufferDeduction: 2.118, netCreditableTco2eYr: 12.0, eligibleCarbonCoins: 12.0 }),
        JSON.stringify({ note: 'Regional emissions are informational only and are NOT deducted from parcel credits.', searchRadiusKm: 15, nearbyEmitters: [], viirsThermalAnomalies12m: 0, osmIndustrialOverlapPct: 0 })
      ]
    );

    await db.query(
      `INSERT INTO credit_batches (
         serial_id, parcel_id, verification_run_id, owner_id, vintage_year,
         tco2e_issued, tco2e_available, buffer_withheld_tco2e, status
       )
       VALUES ($1, $2, $3, $4, 2026, 12.000, 12.000, 2.118, 'ACTIVE')
       ON CONFLICT (parcel_id, vintage_year) DO NOTHING`,
      ['IN-CC-2026-MH-000101', parcelId, runRes.rows[0].id, demoUserId]
    );
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('Seed completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase, DEMO_KATOL_POLYGON };
