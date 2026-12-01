# CarbonCoin — Satellite-Verified MRV & Marketplace (Viksit Bharat 2047)

**CarbonCoin** is a satellite-verified Measurement, Reporting & Verification (MRV) and serialized carbon credit registry for Indian smallholders. Each **1 CarbonCoin = 1 metric ton $\text{CO}_2\text{e}$ ($\text{tCO}_2\text{e}$)**, aligned with India's CCTS Offset Mechanism, with conservative discounting (`20%` uncertainty + `15%` reversal buffer pool), strict parcel-boundary emission accounting, and automated hard eligibility gates.

---

## Quick Start Guide

### 1. Start PostgreSQL 16 + PostGIS 3.4 & Seed Demo Data
```powershell
docker compose up -d
cd backend
npm install
npm run seed
```

### 2. Start the Geospatial Evidence & ML Service (`ml-engine/`, Port 8000)
Uses **Microsoft Planetary Computer STAC** by default (no credentials required), or **Google Earth Engine** when `GEE_PROJECT_ID` is configured (see [PLAN.md](PLAN.md) Section 2 for GEE setup).
```powershell
cd ml-engine
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app:app --host 0.0.0.0 --port 8000
```

### 3. Start the Express 5 API Gateway (`backend/`, Port 5000)
```powershell
cd backend
npm start
```

### 4. Start the Next.js 16 Frontend (`frontend/`, Port 3000)
```powershell
cd frontend
npm install
npm run dev
```

---

## Automated Verification Suites

```powershell
# 1. ML Engine (accounting, hard gates, GEE/STAC parsers, FastAPI contract, Phase 4 spatial-CV)
cd ml-engine; .\.venv\Scripts\pytest.exe -v

# 2. Backend API (JWT alg:none guard, KYC gate, PostGIS >2% overlap 409, atomic FOR UPDATE retirement)
cd backend; npm test

# 3. Frontend (1:1 tCO2e math, GeoJSON RFC-7946 polygons, dashboard state, UI components)
cd frontend; npm test
```

---

## Architecture & Key Docs
- [PLAN.md](PLAN.md) — Phased architecture blueprint & GEE credential setup
- [docs/ACCOUNTING_SPEC.md](docs/ACCOUNTING_SPEC.md) — Frozen IPCC/ICFRE sequestration & deduction formulas
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — Frozen `/api/v1/analyze-parcel` schema
