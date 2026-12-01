CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SEQUENCE IF NOT EXISTS credit_batch_serial_seq START 1000;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'farmer' CHECK (role IN ('farmer', 'buyer', 'reviewer', 'admin')),
  kyc_verified BOOLEAN NOT NULL DEFAULT FALSE,
  kyc_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kyc_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  aadhaar_masked TEXT NOT NULL,
  match_score NUMERIC(5,2) NOT NULL CHECK (match_score >= 0 AND match_score <= 100),
  verification_method TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parcel_clusters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  fpo_code TEXT UNIQUE NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parcels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  cluster_id UUID REFERENCES parcel_clusters(id) ON DELETE SET NULL,
  asset_type TEXT NOT NULL,
  species TEXT NOT NULL,
  declared_tree_count INTEGER NOT NULL CHECK (declared_tree_count >= 0),
  declared_age_years NUMERIC(4,1) NOT NULL CHECK (declared_age_years >= 0),
  declared_area_acres NUMERIC(10,3) NOT NULL CHECK (declared_area_acres > 0),
  verified_area_ha NUMERIC(10,4) NOT NULL,
  state TEXT,
  district TEXT,
  survey_number TEXT,
  geom GEOMETRY(Polygon, 4326) NOT NULL CHECK (ST_IsValid(geom)),
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'VERIFIED', 'BLOCKED', 'MANUAL_REVIEW', 'REVERSAL_FLAGGED')),
  last_ndvi NUMERIC(4,3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parcels_geom ON parcels USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_parcels_owner ON parcels (owner_id);

CREATE TABLE IF NOT EXISTS verification_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id UUID NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
  analysis_date DATE NOT NULL DEFAULT CURRENT_DATE,
  engine_version TEXT NOT NULL,
  provider_used TEXT NOT NULL DEFAULT 'planetary_computer',
  degraded_mode BOOLEAN NOT NULL DEFAULT FALSE,
  eligible BOOLEAN NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'BLOCKED', 'MANUAL_REVIEW')),
  flags TEXT[] NOT NULL DEFAULT '{}',
  land_cover_json JSONB NOT NULL,
  vegetation_evidence_json JSONB NOT NULL,
  carbon_balance_json JSONB NOT NULL,
  area_context_json JSONB NOT NULL,
  data_sources TEXT[] NOT NULL DEFAULT '{}',
  reviewer_notes TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS corporate_buyers (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  sector TEXT NOT NULL,
  price_per_tco2e_inr NUMERIC(10,2) NOT NULL CHECK (price_per_tco2e_inr > 0),
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS credit_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_id TEXT UNIQUE NOT NULL, -- e.g. IN-CC-2026-MH-000142
  parcel_id UUID NOT NULL REFERENCES parcels(id),
  verification_run_id UUID REFERENCES verification_runs(id),
  owner_id UUID NOT NULL REFERENCES users(id),
  vintage_year INTEGER NOT NULL,
  tco2e_issued NUMERIC(10,3) NOT NULL CHECK (tco2e_issued > 0),
  tco2e_available NUMERIC(10,3) NOT NULL CHECK (tco2e_available >= 0),
  buffer_withheld_tco2e NUMERIC(10,3) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PARTIALLY_RETIRED', 'RETIRED', 'FROZEN')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (parcel_id, vintage_year)
);

CREATE TABLE IF NOT EXISTS credit_retirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES credit_batches(id),
  seller_id UUID NOT NULL REFERENCES users(id),
  buyer_id TEXT REFERENCES corporate_buyers(id),
  buyer_name TEXT NOT NULL,
  tco2e_retired NUMERIC(10,3) NOT NULL CHECK (tco2e_retired > 0),
  price_per_tco2e_inr NUMERIC(10,2) NOT NULL,
  payout_inr NUMERIC(12,2) NOT NULL,
  receipt_code TEXT UNIQUE NOT NULL,
  retired_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emitter_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO corporate_buyers (id, name, sector, price_per_tco2e_inr, verified, active)
VALUES
  ('cb_01', 'Viksit Bharat Clean Energy Corp', 'Renewable Energy', 1550.00, TRUE, TRUE),
  ('cb_02', 'Tata Steel Carbon Offset Program', 'Steel & Manufacturing', 1780.00, TRUE, TRUE),
  ('cb_03', 'Infosys Eco Action Initiative', 'IT & Cloud Services', 1620.00, TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;
