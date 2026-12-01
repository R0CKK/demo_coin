# CarbonCoin — Satellite-Verified Agroforestry Carbon Registry & MRV Engine

**CarbonCoin** is a satellite-verified Measurement, Reporting & Verification (MRV) engine, interactive model playground, and serialized carbon credit registry built for Indian smallholders, FPOs, and local Panchayats.

Every **1 CarbonCoin = 1 metric ton $\text{CO}_2\text{e}$ ($\text{tCO}_2\text{e}$)** of net incremental annual carbon removal, aligned with **India's Carbon Credit Trading Scheme (CCTS) Offset Mechanism** (`₹1,550–₹1,780/tCO₂e`) and explicitly separated from non-tradable Green Credits.

---

## Core Accounting & Verification Architecture

$$\text{Creditable }\text{tCO}_2\text{e/yr} = \max\!\Big(0,\; \big(\text{Removals}_{\text{parcel}} - E_{\text{parcel}}\big) \times (1 - U_{90\%}) \times (1 - B_{\text{buffer}})\Big)$$

- **Incremental Flow Only (Stock vs. Flow Boundary)**: Credits are computed from age-dependent biological Current Annual Increment (`growth_curves.py`) scaled by 12-month Sentinel-2 NDVI health (`[0.25 → 0.70]`), **never** by selling historic standing biomass.
- **Strict Parcel Boundary Firewall (`emitter_context.py`)**: Only emissions *inside* the polygon (`rice paddy CH₄ = 4.2 tCO₂e/ha/yr`, `inland pond CH₄ = 3.5 tCO₂e/ha/yr`, and 5-year clearing loss amortized over 5 years) are deducted. Nearby power plants and cement kilns are mapped in an **Area Context** layer (`0.000 tCO₂e` deducted from the farmer).
- **Automated Eligibility Gates (`gates.py`)**: Automatically blocks parcels with `≥ 35%` urban/built-up overlap, `≥ 40%` open water without mangrove cover (`< 15%`), `≥ 10%` recent 5-year forest loss, or cropland/tree claim mismatches. Routes incomplete imagery cleanly to **`MANUAL_REVIEW`** with provisional accounting preserved.
- **Empirical AlphaEarth + GEDI Uncertainty ($U_{90\%}$) & FPO Pooling (`train_agb_head.py`)**: Calibrated across **`n = 6,055` NASA GEDI L4A footprints across 6 Indian agro-climatic zones**, reducing L2 Ridge OOF error by **41–42%** across contiguous clusters (`47.644 → 27.640 Mg/ha`) so pooled 5–25 ha FPO blocks drop calibrated uncertainty from **`40.00%` → `23.21%–23.62%`**, unlocking `+27%–28%` more net credits.
- **Permanence & Anti-Double-Counting**: Enforces PostGIS `ST_MakeValid` + `< 2%` bidirectional `ST_Intersects` polygon anti-overlap, `UNIQUE(parcel_id, vintage_year)` batch serialization (`IN-CC-YYYY-...`), `SELECT ... FOR UPDATE` atomic corporate retirement locks, `15%` locked reversal buffer pool, and automated annual NDVI reversal freezing (`REVERSAL_FLAGGED`).

---

## Repository Structure

```text
├── docker-compose.yml               # Postgres 16 + PostGIS 3.4 container (:5432)
├── render.yaml                      # Production Docker blueprint (backend + ml-engine)
├── backend/                         # Express 5 API Gateway + PostGIS + JWT Ledger (:5000)
│   ├── app.js                       # Express app wiring & CORS / rate limits
│   ├── server.js                    # HTTP entrypoint
│   ├── db/                          # schema.sql, pool.js, parcelRepo.js, seed.js
│   ├── routes/                      # auth, verify, assets, credits, review, clusters, demo
│   └── tests/                       # Unit (api.test.js) + live PostGIS integration tests
├── ml-engine/                       # Python FastAPI Satellite Evidence & ML Service (:8000)
│   ├── app.py                       # /health, /api/v1/analyze-parcel, /api/v1/uncertainty-lookup
│   ├── artifacts/agb_head_v1.joblib # Serialized pan-India L2 Ridge AGBD uncertainty model
│   ├── ingestion/                   # gee_evidence.py, stac_fallback.py, emitter_context.py, spatial_grid.py
│   ├── accounting/                  # growth_curves.py, carbon_math.py, gates.py, reverification.py
│   ├── research/train_agb_head.py   # GEE L4A + AlphaEarth 64-D spatial CV trainer
│   └── tests/                       # 20 pytest unit & FastAPI contract tests
├── frontend/                        # Next.js 16 App Router + Leaflet + Vitest (:3000)
│   ├── src/app/page.js              # Editorial conservation landing page
│   ├── src/app/methodology/         # Map-first interactive Model & Math playground
│   ├── src/app/property-verification/ # 4-step Aadhaar/Patta/Satellite screening & mint wizard
│   ├── src/app/dashboard/           # Multi-parcel PostGIS map, FPO pooling, & credit retirement
│   ├── src/app/review/              # Reviewer sign-off queue + 1-click NDVI reversal trigger
│   └── src/app/verify-receipt/[receiptCode]/ # Public unauthenticated retirement audit page
└── docs/                            # ACCOUNTING_SPEC.md, BENCHMARK_REPORT.md, DEPLOYMENT.md, DEMO_SCRIPT.md
```

---

## Installation & Local Setup Guide

### Prerequisites
- **Docker & Docker Compose** (for PostgreSQL 16 + PostGIS 3.4) — *or a local Postgres 16+ instance with PostGIS 3.4 enabled*
- **Node.js `v20+`** and **npm**
- **Python `3.10+`** (3.10 or 3.11 recommended) with `venv`

### Step 1: Clone & Provision PostGIS Database
```bash
git clone <your-repo-url>
cd hack-4-viksit-bharat-mvp
docker compose up -d
```

### Step 2: Configure Environment Files

Create three local env files from their templates:

1. **`backend/.env`** (from `backend/.env.example`):
   ```env
   PORT=5000
   DATABASE_URL=postgresql://carboncoin:dev_change_me@localhost:5432/carboncoin
   JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
   ML_ENGINE_URL=http://localhost:8000
   CORS_ORIGIN=http://localhost:3000
   ```
2. **`ml-engine/.env`** (from `ml-engine/.env.example`):
   ```env
   # Use "planetary_computer" for zero-credential setup, OR "gee" with GEE_PROJECT_ID set
   DEFAULT_PROVIDER=planetary_computer
   GEE_PROJECT_ID=
   GEE_SERVICE_ACCOUNT_JSON=
   DATABASE_URL=postgresql://carboncoin:dev_change_me@localhost:5432/carboncoin
   ```
3. **`frontend/.env.local`** (from `frontend/.env.example`):
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5000/api
   ```

> **Optional — Enabling Live Google Earth Engine (`GEE`)**:
> 1. Create a Google Cloud Project with `earthengine.googleapis.com` enabled and register it at `https://code.earthengine.google.com/register`.
> 2. Set `GEE_PROJECT_ID=<your-gcp-project-id>` and `DEFAULT_PROVIDER=gee` in `ml-engine/.env`.
> 3. Run `earthengine authenticate` inside `ml-engine/.venv` (or pass a Service Account key path via `GEE_SERVICE_ACCOUNT_JSON` for headless servers).
> *If GEE is unconfigured or unavailable, CarbonCoin automatically uses Microsoft Planetary Computer Open STAC.*

### Step 3: Install Dependencies & Seed Database

<details open>
<summary><strong>Windows PowerShell</strong></summary>

```powershell
# Terminal 1 — Backend deps & PostGIS seed
cd backend
npm install
npm run seed
npm start

# Terminal 2 — Python ML Engine
cd ml-engine
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app:app --host 0.0.0.0 --port 8000

# Terminal 3 — Next.js Frontend
cd frontend
npm install
npm run dev
```
</details>

<details>
<summary><strong>macOS / Linux (bash / zsh)</strong></summary>

```bash
# Terminal 1 — Backend deps & PostGIS seed
cd backend && npm install && npm run seed && npm start

# Terminal 2 — Python ML Engine
cd ml-engine
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000

# Terminal 3 — Next.js Frontend
cd frontend && npm install && npm run dev
```
</details>

### Step 4: Verify Running Services & Demo Logins
Once all 4 processes are up:
- Frontend UI: `http://localhost:3000` (Interactive Map Playground: `http://localhost:3000/methodology`)
- Backend API Health: `http://localhost:5000/api/health` (`dbConnected: true`)
- ML Engine Health: `http://localhost:8000/health`

**Seeded Demo Accounts**:
| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Farmer** | `demo@carboncoin.in` | `password123` | Pre-seeded verified Katol orchard (`IN-CC-2026-MH-000101`, `12.0 tCO₂e`), FPO pooling, corporate credit retirement |
| **MRV Reviewer** | `reviewer@carboncoin.in` | `reviewer123` | Access `/review` queue, approve `MANUAL_REVIEW` batches, trigger annual NDVI reversal check |

---

## Automated Tests & Production Build

```powershell
# 1. ML Engine (20 pytest unit & FastAPI contract tests)
cd ml-engine; .\.venv\Scripts\pytest.exe -v

# 2. Backend Unit Suite (10 tests: JWT, overlap, atomic FOR UPDATE, FPO clusters, /api/demo)
cd backend; npm test

# 3. Backend Live PostGIS Integration Suite (requires running & seeded Postgres container)
cd backend; $env:RUN_PG_TESTS='1'; npm run test:integration

# 4. Frontend Vitest Suite (47 tests across 14 files) & Next.js Production Build
cd frontend; npm test; npm run build
```

*(On macOS/Linux replace `.\.venv\Scripts\pytest.exe` with `.venv/bin/pytest` and `$env:RUN_PG_TESTS='1';` with `RUN_PG_TESTS=1`.)*

---

## Troubleshooting

| Symptom / Error | Likely Cause | Exact Fix |
| :--- | :--- | :--- |
| **`404 Not Found` or `Unexpected token '<', "<!DOCTYPE "...`** when clicking *Run Real Satellite Telemetry* | Stale `backend` (`node server.js`) or `ml-engine` (`uvicorn`) running from before routes were updated, or wrong `NEXT_PUBLIC_API_URL`. | Stop old Node (`:5000`) and Uvicorn (`:8000`) processes and restart both. Verify `POST http://localhost:5000/api/demo/analyze-parcel` returns JSON `200`/`400`, not HTML. |
| **`ECONNREFUSED localhost:8000` inside Backend logs** | `uvicorn` on `:8000` is still booting (~10–15 s during GEE init) or not running. | Wait until `http://localhost:8000/health` returns `{"status":"ok",...}` before scanning parcels. |
| **CORS blocked in browser** | Frontend origin (`localhost:3000` or Vercel URL) doesn't match `CORS_ORIGIN` / `FRONTEND_ORIGIN`. | Set `CORS_ORIGIN` (or `FRONTEND_ORIGIN`) in `backend/.env` to the exact frontend origin with no trailing slash and restart `backend`. |
| **Postgres missing `parcel_clusters` or `emitter_cache` on existing Docker volume** | Container volume `pgdata` was initialized before schema updates (`docker-entrypoint-initdb.d` only runs on empty volumes). | Run `psql "$env:DATABASE_URL" -f backend/db/schema.sql` (or `docker compose exec -T postgres psql -U carboncoin -d carboncoin < backend/db/schema.sql`) cleanly; all DDL statements use `IF NOT EXISTS`. |
| **Docker fails to bind port `5432`** | A local native PostgreSQL Windows/macOS service is already listening on port `5432`. | Stop the local Postgres service (`Stop-Service postgresql*` or `brew services stop postgresql`) or remap host port in `docker-compose.yml` + `DATABASE_URL`. |
| **`gee_ready: false` in `/health`** | Missing `GEE_PROJECT_ID` or expired Earth Engine CLI credentials. | Run `ml-engine\.venv\Scripts\earthengine.exe authenticate` and verify `DEFAULT_PROVIDER=gee` + `GEE_PROJECT_ID` in `ml-engine/.env`, or keep `DEFAULT_PROVIDER=planetary_computer`. |
| **`PostGIS integration suite` fails cleanly on `RUN_PG_TESTS=1`** | Postgres container is stopped or `npm run seed` wasn't run. | Run `docker compose up -d` and `cd backend && npm run seed` first. |

---

## 🤖 LLM / AI Coding Agent Setup Guide (For Moving to Another PC)

> **Purpose**: If you are an AI coding assistant (Claude Code, Cursor, Antigravity, Codex, Copilot) tasked with setting up CarbonCoin on a new machine, follow this deterministic checklist and verification matrix rather than guessing commands.

### Ordered Agent Execution Checklist
1. **Detect OS & Prerequisites**: Check `docker --version`, `node -v` (`>= 20`), and `python --version` / `python3 --version` (`>= 3.10`). On Windows PowerShell use `;` between commands and `.\.venv\Scripts\...`; on bash/zsh use `&&` and `.venv/bin/...`.
2. **Provision Database**:
   - Start PostGIS with `docker compose up -d` and wait until `docker exec carboncoin-postgis pg_isready -U carboncoin -d carboncoin` exits `0`.
   - Ensure the latest schema is applied even if a volume pre-existed: pipe `backend/db/schema.sql` into `psql`.
3. **Create Missing `.env` Files Only (Do Not Overwrite Existing Credentials)**:
   - Copy `backend/.env.example` -> `backend/.env` (default local Postgres matches `docker-compose.yml`: `postgresql://carboncoin:dev_change_me@localhost:5432/carboncoin`).
   - Copy `ml-engine/.env.example` -> `ml-engine/.env`. Check whether GEE credentials exist (`~/.config/earthengine/credentials` on Linux/macOS or `%USERPROFILE%\.config\earthengine\credentials` on Windows). Only set `DEFAULT_PROVIDER=gee` if credentials + `GEE_PROJECT_ID` exist; otherwise keep `DEFAULT_PROVIDER=planetary_computer` so startup succeeds offline of Google Cloud.
   - Copy `frontend/.env.example` -> `frontend/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:5000/api`).
4. **Install & Seed**:
   - `cd backend && npm install && npm run seed`
   - Create `ml-engine/.venv` and `pip install -r ml-engine/requirements.txt`.
   - `cd frontend && npm install`
5. **Run Pre-Flight Verification**:
   - `pytest -v` inside `ml-engine` (`20` tests should pass).
   - `npm test` inside `backend` (`10` tests should pass) + `RUN_PG_TESTS=1` integration tests (`2` tests should pass).
   - `npm test && npm run build` inside `frontend` (`47` tests across `14` files should pass cleanly).
6. **Start Long-Running Services cleanly**:
   - Start `ml-engine` (`uvicorn app:app --host 0.0.0.0 --port 8000`) and poll `GET http://localhost:8000/health` until `200` (allow up to 20 s for GEE/sklearn import on first boot).
   - Start `backend` (`node server.js` in `backend/`, port `5000`) and verify `GET http://localhost:5000/api/health` shows `"dbConnected": true`.
   - Start `frontend` (`npm run dev` in `frontend/`, port `3000`).

### Critical Invariants & Gotchas for Agents
- **Always restart `node server.js` and `uvicorn`** (neither runs hot-reload by default) after editing files in `backend/` or `ml-engine/`.
- **Do NOT regenerate `ml-engine/artifacts/agb_head_v1.joblib`** unless explicitly asked to retrain against live GEE (`train_agb_head.py` samples 6,055 footprints across 24 Indian tiles and takes ~35–60 s with GEE auth). The pre-trained artifact is committed/present and ready to serve immediately.
- **Public Demo Rate Limit & Area Cap**: `POST /api/demo/analyze-parcel` enforces a `<= 50 ha` polygon ceiling and `10 requests / 5 minutes / IP`. Wait or use `/assets/scan` with a JWT for bulk testing.
- **Frontend Test Runner Rules**: Vitest runs JS compilation strictly by extension—React components tested directly by Vitest MUST use `.jsx`, whereas Next.js App Router route files (`page.js`, `layout.js`) stay `.js`. Do not import `next/font/google` `.js` route files directly inside Vitest specs.
- **Public Receipt Route**: Retired credit audit certificates live at `/verify-receipt/[receiptCode]` (not `/verify/...`).
- **Environment Variable Names**: Backend accepts `CORS_ORIGIN` or `FRONTEND_ORIGIN`. Frontend uses `NEXT_PUBLIC_API_URL` (never `NEXT_PUBLIC_BACKEND_URL`).

### Copy-Paste Prompt for Setting Up on a New PC
> Read `README.md` (especially the **LLM / AI Coding Agent Setup Guide** section), check `docker-compose.yml` and `.env.example` files, provision Docker PostGIS, install dependencies for `backend`, `ml-engine`, and `frontend`, seed the database, run all automated test suites to confirm health, and start all three services on ports `8000`, `5000`, and `3000`.

---

## Documentation & Methodology Index
- [docs/ACCOUNTING_SPEC.md](docs/ACCOUNTING_SPEC.md) — IPCC/ICFRE carbon accounting equations & boundaries
- [docs/BENCHMARK_REPORT.md](docs/BENCHMARK_REPORT.md) — Pan-India (`n = 6,055`) AlphaEarth 64-D → NASA GEDI L4A benchmark & spatial CV results
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — Geospatial analyzer FastAPI request/response contract
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Production deployment guide (Neon PostGIS + Render + Vercel)
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) — 4-minute live walkthrough script
