# Production Deployment Guide

CarbonCoin deploys cleanly across three managed free/starter tiers:
1. **PostGIS Database**: Neon PostgreSQL with the `postgis` extension enabled (`CREATE EXTENSION IF NOT EXISTS postgis;`).
2. **Backend + ML Engine**: Render Docker web services defined in `render.yaml` (`carboncoin-backend` + `carboncoin-ml-engine`).
3. **Frontend**: Vercel Next.js App Router deployment (`Root Directory: frontend`).

---

## Step 1: Provision PostGIS on Neon
1. Create a Neon project and run `backend/db/schema.sql` against the database:
   ```bash
   psql "$DATABASE_URL" -f backend/db/schema.sql
   cd backend && DATABASE_URL="$DATABASE_URL" npm run seed
   ```
2. Verify `postgis` and `credit_batch_serial_seq` exist:
   ```sql
   SELECT PostGIS_Version();
   SELECT nextval('credit_batch_serial_seq');
   ```

## Step 2: Deploy `ml-engine` and `backend` on Render (`render.yaml`)
1. Push your fork to GitHub and connect the repo in Render **Blueprints** (`render.yaml`).
2. Configure required secrets on `carboncoin-ml-engine`:
   - `GEE_PROJECT_ID`: Your Google Earth Engine cloud project ID (`carboncoin-mrv`).
   - `GEE_SERVICE_ACCOUNT_JSON`: Mount or path to your GEE Service Account JSON key (or omit to auto-fallback to `planetary_computer`).
   - `DATABASE_URL`: Same Neon connection string (populates `emitter_cache`).
3. Configure required secrets on `carboncoin-backend`:
   - `DATABASE_URL`: Neon PostGIS connection string.
   - `FRONTEND_ORIGIN`: Deployed Vercel URL (e.g., `https://carboncoin.vercel.app`) for strict CORS.

## Step 3: Deploy `frontend` on Vercel
1. Import the repository in Vercel with **Root Directory** = `frontend`.
2. Set Environment Variable:
   - `NEXT_PUBLIC_BACKEND_URL=https://carboncoin-backend.onrender.com/api`
3. Deploy and verify `https://<your-vercel-app>/api/health` proxy or backend `/api/health` returns `tokenRatio: "1 CarbonCoin = 1 tCO2e"`.
