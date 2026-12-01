# Product Requirements Document (PRD)

# CarbonCoin — Satellite-Verified Carbon Removal Registry & Marketplace
**Empowering India's Smallholder Agroforestry under India's CCTS Offset Mechanism & Viksit Bharat 2047**

| **Document Version** | 2.0.0 |
| **Status** | Production-Hardened MRV Architecture |
| **Target Platform** | Web (Next.js 16) + Express 5 / PostGIS 3.4 + FastAPI (`ml-engine`) |
| **Token Standard** | `1 CarbonCoin = 1 metric ton CO2e (tCO2e)` (`NUMERIC(10,3)`) |
| **Target Frameworks** | India Carbon Credit Trading Scheme (CCTS) Offset Mechanism, IPCC 2019 Tier-1, Viksit Bharat 2047 |

---

## 1. Executive Summary & Accounting Rules

- **Non-Tradable Green Credit Separation**: CarbonCoin is aligned with **CCTS Offset Mechanism** tradable credits (`1 CarbonCoin = 1 tCO2e`) and explicitly separated from MoEFCC's non-tradable Green Credits.
- **Project Boundary Rule**: Only emissions occurring **inside** the registered parcel polygon (flooded rice paddy $\text{CH}_4$, farm pond/reservoir $\text{CH}_4$, 5-year amortized tree-clearing losses) are deducted. External factories/power plants from Climate TRACE v7 and OpenStreetMap appear strictly in the informational **Area Context** panel.
- **Conservative Issuance**:
  $$\text{Creditable }\text{tCO}_2\text{e/yr} = \max\!\Big(0,\; \big(\text{Removals}_{\text{parcel}} - E_{\text{parcel}} - U_{90\%}\big) \times (1 - B_{\text{buffer}})\Big)$$
  with empirical parcel-area RMSE uncertainty $U_{90\%}$ (20% Tier-1 fallback) and 15% reversal buffer pool $B_{\text{buffer}}$.
- **Hard Eligibility Gates**: Automatically blocks built-up/industrial parcels, open waterbodies, recent 5-year clearing, seasonal cropland misclaimed as forest, and mutual polygon overlaps `> 2%` in PostGIS (`409 HARD_BLOCK_OVERLAP`).

---

## 2. System Architecture

```mermaid
flowchart TD
    Frontend["Next.js 16 + React 19 + Leaflet GeoJSON<br/>(/property-verification, /dashboard, /review, /verify-receipt)"] -->|Bearer HS256 JWT| Gateway["Express 5 API Gateway (Port 5000)<br/>Zod + Helmet + Rate Limit"]
    Gateway -->|GIST Overlap & FOR UPDATE TX| DB[("PostgreSQL 16 + PostGIS 3.4<br/>parcels, verification_runs, credit_batches, credit_retirements")]
    Gateway -->|POST /api/v1/analyze-parcel| ML["FastAPI MRV Engine (Port 8000)"]
    ML --> GEE["Google Earth Engine (Primary when configured)"]
    ML --> PC["Planetary Computer STAC (Open Fallback)"]
    ML --> CTX["Climate TRACE v7 (gadmId=IND) + OSM Overpass"]
```

---

## 3. Core Functional Modules

1. **JWT Auth & KYC Onboarding (`/signup`, `/login`, `/verify-identity`)**:
   - `bcryptjs` (cost 12) password hashing, explicit `HS256` JWT verification, and `/api/auth/me` server-side session refresh.
   - KYC verification audit trail (`kyc_verifications`) required before parcel minting.
2. **GeoJSON Boundary Mapping & Multi-Sensor MRV (`/property-verification`)**:
   - Closed RFC-7946 polygon emission with draggable vertices and 4 Nagpur verification presets (Katol Orchard, Ambazari Lake, Koradi Power Station, Nagpur Seasonal Cropland).
   - Multi-sensor evidence (ESA WorldCover 10m, Sentinel-2 NDVI/NDRE, JRC Surface Water, ETH/Meta CHM, Hansen v1.12 5-year loss, FIRMS active thermal).
3. **Reviewer Queue & Annual Re-Verification (`/review`)**:
   - Role-gated (`reviewer` / `admin`) workflow for `MANUAL_REVIEW` and `REVERSAL_FLAGGED` parcels, atomic batch minting on approval (`ON CONFLICT DO NOTHING`), and NDVI drop `< -0.18` batch freezing.
4. **Serialized Registry, Atomic Retirement & Public QR Lookup (`/dashboard`, `/verify-receipt/[receiptCode]`)**:
   - Unique sequence-backed batch serials (`IN-CC-<YEAR>-<STATE>-<SEQ>`), `SELECT ... FOR UPDATE` concurrent-safe retirements at ₹1,550–₹1,780/`tCO2e`, and public non-PII receipt verification.
