# CarbonCoin 4-Minute Live Judge Demo Script

> **Pre-Flight Check (`T - 2 min`)**
> 1. Ensure PostGIS (`docker compose up -d`), `ml-engine` (`uvicorn app:app --port 8000`), `backend` (`npm run start`), and `frontend` (`npm run dev`) are running.
> 2. Open two browser tabs: `/login` (Demo Farmer `demo@carboncoin.in` / `password123`) and `/review` (Reviewer `reviewer@carboncoin.in` / `reviewer123`).

---

## Minute 0:00 – 0:45 | Problem & Core Accounting Rule
- Open `/` and highlight the 1:1 standard: **1 CarbonCoin = 1 metric ton $\text{CO}_2\text{e}$ ($\text{tCO}_2\text{e}$)** under India's **CCTS Offset Mechanism** (`₹1,550–₹1,780/tCO₂e`), explicitly separate from non-tradable Green Credits.
- Explain the two-boundary safeguard: deduct only the parcel's own emissions (paddy $\text{CH}_4$, pond $\text{CH}_4$, 5-year clearing loss), never a neighboring factory's pollution, and apply a lower-bound uncertainty discount ($U_{90\%}$) + 15% buffer pool.

## Minute 0:45 – 2:00 | Live Satellite Screening, Blocking & Minting (`/property-verification`)
1. Log in as Demo Farmer (`demo@carboncoin.in`) and open `/property-verification`.
2. **Hard Eligibility Gate**: Select preset **"Nagpur Industrial Zone"** -> run satellite scan -> show automatic `BLOCKED` status (`FLAG_HIGH_BUILTUP`) issuing **0 CarbonCoins**.
3. **Polygon Anti-Overlap Guard**: Draw/select the already-registered **Katol Nagpur Orchard** -> attempt verification -> PostGIS `ST_Intersects` blocks it with `409 Conflict (HARD_BLOCK_OVERLAP)`.
4. **Clean Smallholder Parcel**: Pick **"Koradi Buffer Agroforestry"** -> click **Start Satellite Verification Scan** -> show the **5-stage live GEE + STAC telemetry pipeline** (WorldCover -> Sentinel-2 NDVI/NDRE -> ETH Canopy Height -> Climate TRACE v7 Regional Context -> U90/Buffer Waterfall) and submit for minting.

## Minute 2:00 – 3:00 | FPO Spatial Pooling Uplift (`/dashboard`)
1. Navigate to `/dashboard` and inspect the multi-parcel PostGIS **Land Satellite View** color-coded by status (`VERIFIED`, `MANUAL_REVIEW`, `BLOCKED`).
2. Scroll to **Village FPO / Panchayat Spatial Pooling** (`Katol Gram Panchayat FPO`, `KATOL-FPO-01`) and click **Pool Into Village FPO Cluster**.
3. Highlight the live uncertainty drop calibrated from our `n = 6,055` pan-India AlphaEarth + NASA GEDI L4A benchmark: $U_{90\%}$ drops from **`40.0%` (solo)** to **`23.62%`–`23.21%` (pooled)**, unlocking **~`+27%–28%` more creditable $\text{tCO}_2\text{e/yr}$** for smallholders without weakening conservatism.

## Minute 3:00 – 4:00 | Public Registry Receipt & Annual NDVI Reversal Protection (`/review`)
1. In `/dashboard`, open **Trade & Offset Credits**, retire `2.0 tCO2e` to a corporate buyer (`SELECT ... FOR UPDATE` row lock prevents double-spending), and click the generated **Public Verification Link (`/verify-receipt/RET-IN-...`)** showing the verifiable third-party receipt.
2. Switch to `/review` as `reviewer@carboncoin.in`, click **"Simulate Demo NDVI Reversal (-0.25)"**, and show how an abrupt tree-loss signal automatically flips the parcel to `REVERSAL_FLAGGED` and freezes active `credit_batches` until audit.
