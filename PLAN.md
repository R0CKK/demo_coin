# CarbonCoin — Satellite-Verified MRV & Marketplace Upgrade Plan

> **Status**: Approved Architecture & Implementation Blueprint  
> **Repository**: `hack-4-viksit-bharat-mvp`  
> **Default Satellite Provider**: Microsoft Planetary Computer STAC (`planetary_computer`, zero-credential fallback) with Google Earth Engine (`gee`) enabled automatically when `GEE_PROJECT_ID` is configured.

---

## 1. Product Framing & Architecture Principles

- **Product Positioning**: Satellite-verified, conservative, uncertainty-discounted carbon removal credits for Indian smallholders, with automatic blocking of ineligible land and regional emitter context.
- **Token Unit (`1 CarbonCoin = 1 tCO2e`)**: Stored at `NUMERIC(10,3)` precision (milli-tonnes), aligned with India's **Carbon Credit Trading Scheme (CCTS) Offset Mechanism**, and explicitly separated from MoEFCC's non-tradable Green Credits.
- **Project Boundary Rule**: Deduct **only** the parcel's own emissions (rice paddy $\text{CH}_4$, pond/reservoir $\text{CH}_4$, recent 5-year tree-clearing losses). Never deduct a neighboring factory's pollution from a farmer's credits; display nearby emitters strictly in an **Area Context** card.
- **Conservative Credit Issuance**:
  $$\text{Creditable }\text{tCO}_2\text{e/yr} = \max\!\Big(0,\; \big(\text{Removals}_{\text{parcel}} - E_{\text{parcel}} - U_{90\%}\big) \times (1 - B_{\text{buffer}})\Big)$$
  where $U_{90\%} = 20\%$ (Tier-1 default; later empirical spatial-CV RMSE from Phase 4) and $B_{\text{buffer}} = 15\%$ (reversal buffer pool, configurable in `[15%, 20%]`).
- **Hard Eligibility Gate**: Automatically block any parcel dominated by industrial/built-up land, open water, recent deforestation (past 5 years), seasonal cropland misclaimed as forest, or mutually overlapping (`> 2%`) an existing registered polygon.

---

## 2. Obtaining Google Earth Engine (GEE) Credentials (Optional Upgrade Over Planetary Computer)

`ml-engine` works **out of the box** using Microsoft Planetary Computer STAC (`DEFAULT_PROVIDER=planetary_computer`, no credentials required). To enable faster server-side GEE reductions + Hansen 5-year deforestation + ETH/Meta canopy height + NASA FIRMS active fire checks:

1. **Create / Select a Google Cloud Project**: Go to Google Cloud Console, create a project (e.g., `carboncoin-mrv`), and enable the **Earth Engine API** (`earthengine.googleapis.com`).
2. **Register Project for Earth Engine**: Visit [code.earthengine.google.com/register](https://code.earthengine.google.com/register) and register your Cloud Project for non-commercial/research or commercial Earth Engine access.
3. **Local Development (Interactive Auth)**:
   ```bash
   pip install earthengine-api
   earthengine authenticate
   ```
   Then set `GEE_PROJECT_ID=carboncoin-mrv` and `DEFAULT_PROVIDER=gee` in `ml-engine/.env`.
4. **Server / Production (Service Account JSON)**:
   - In Google Cloud Console → **IAM & Admin → Service Accounts**, create a service account with the **Earth Engine Resource Writer** (or **Viewer**) role.
   - Generate and download a JSON key file (never commit it to git!).
   - Set `GEE_PROJECT_ID=carboncoin-mrv` and `GEE_SERVICE_ACCOUNT_JSON=/abs/path/to/gee-key.json` in `ml-engine/.env`.

---

## 3. Target Repository Structure

```text
hack-4-viksit-bharat-mvp/
├── docker-compose.yml              # Postgres 16 + PostGIS 3.4 with healthcheck
├── PLAN.md                         # This document
├── docs/
│   ├── ACCOUNTING_SPEC.md          # Frozen IPCC/ICFRE carbon math & gate thresholds
│   └── API_CONTRACT.md             # Frozen /api/v1/analyze-parcel contract
├── backend/                        # Express 5 API Gateway + PostGIS + Auth + Ledger
│   ├── db/
│   │   ├── pool.js
│   │   ├── schema.sql
│   │   ├── seed.js
│   │   └── parcelRepo.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── errorHandler.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── verify.js
│   │   ├── assets.js
│   │   ├── credits.js
│   │   └── review.js
│   ├── tests/
│   │   └── api.test.js
│   └── server.js
├── ml-engine/                      # Python FastAPI Geospatial Evidence & ML Service
│   ├── requirements.txt
│   ├── config.py
│   ├── schemas.py
│   ├── app.py
│   ├── ingestion/
│   │   ├── gee_evidence.py         # Single-RPC ee.Dictionary + FIRMS pixel mask + S2 guard
│   │   ├── stac_fallback.py        # Planetary Computer geopolygon + UTM + nodata masking
│   │   └── emitter_context.py      # Climate TRACE v7 (gadmId=IND) + OSM shapely overlap
│   ├── accounting/
│   │   ├── growth_curves.py        # Log-normal/skewed CAI curves
│   │   ├── carbon_math.py          # Area-bound removals - parcel emissions - U90 - buffer
│   │   └── gates.py                # 5 hard blocks + manual review integrity checks
│   ├── jobs/
│   │   └── annual_reverify.py      # NDVI reversal monitoring & batch freeze
│   ├── research/
│   │   └── train_agb_head.py       # AlphaEarth 64-D -> GEDI L4A spatial-CV benchmark
│   └── tests/
│       └── test_evidence_and_math.py
└── frontend/                       # Next.js 16 + React 19 + Leaflet GeoJSON UI
```

---

## 4. Phased Implementation Summary

- **Phase 0 (Foundations)**: PostGIS 3.4 schema (`users`, `kyc_verifications`, `parcels` with `GIST(geom)`, `verification_runs`, `credit_batches`, `credit_retirements`, `corporate_buyers`), bidirectional `>2%` spatial overlap guard, `bcryptjs` + HS256 JWT auth, Zod validation, and frozen `API_CONTRACT.md` & `ACCOUNTING_SPEC.md`.
- **Phase 1 (Satellite Evidence Engine)**: FastAPI service supporting `planetary_computer` (with `geopolygon`, `crs="utm"`, `nodata` masking, and explicit `DEGRADED_EVIDENCE` flags) and `gee` (single-RPC `ee.Dictionary`, fixed `FIRMS` active fire pixel masking, Sentinel-2 monsoon guard), plus `Climate TRACE v7` (`gadmId=IND`, lowercase `centroid.latitude`/`longitude`, 6h TTL cache) and `OSM Overpass` (`out geom;` true `shapely` intersection).
- **Phase 2 (Conservative Carbon Math & Gates)**: Area-bound species CAI growth curves, parcel-own $\text{CH}_4$/clearing deductions, 20% uncertainty discount, 15% reversal buffer, 5 hard blocks, and area/height/degraded-evidence `MANUAL_REVIEW` routing.
- **Phase 3 (Integration, GeoJSON UI & Reversal Monitoring)**: Wire Express `assets.js` to PostGIS + FastAPI (15s timeout), upgrade `LandMap.jsx` to emit closed RFC-7946 GeoJSON polygons with vertex editing + 4 Nagpur Demo Presets, fix `parseInt` fractional `CarbonCoin` truncation across frontend, label offline mode honestly (`Offline Preview — Minting Disabled`), and implement `annual_reverify.py`.
- **Phase 4 (Scoped ML Benchmark)**: `train_agb_head.py` pairing `GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL` with `LARSE/GEDI/GEDI04_A_002_MONTHLY` (`l4_quality_flag == 1` AND `algorithm_run_flag == 1`), `GroupKFold` by spatial tile / GEDI orbit, RMSE vs parcel size curve, and optional `joblib` integration into `carbon_math.py`.
- **Phase 5 (Serialized Registry & Atomic Retirement)**: `POST /api/credits/retire` using `SELECT ... FOR UPDATE` transactions, unique batch serials (`IN-CC-2026-...`), `PARTIALLY_RETIRED`/`RETIRED` state transitions, and retirement receipts (`RET-IN-...`).

---

## 5. Verification Commands

```bash
# 1. Start PostGIS
docker compose up -d

# 2. ML Engine unit & contract tests
cd ml-engine && pytest -v

# 3. Backend unit & PostGIS/retirement tests
cd backend && npm test

# 4. Frontend accounting & UI tests
cd frontend && npm test
```
