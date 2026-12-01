# Graph Report - hack-4-viksit-bharat-mvp  (2026-12-01)

## Corpus Check
- 77 files · ~30,275 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 454 nodes · 830 edges · 28 communities (18 shown, 10 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a7644792`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- backend/package.json
- Frontend Core & Next.js Dependencies
- Authentication & Verification Pages
- test_evidence_and_math.py
- Satellite Mapping & Geolocation Search
- CarbonCoin Marketplace Platform
- test_stac_fallback_caps_sentinel_scenes_for_bounded_latency
- dashboard/page.js
- Carbon Sequestration & NDVI Engine
- JavaScript Path Configuration
- Next.js Build Configuration
- PostCSS & Tailwind Pipeline
- Brand Assets & Visual Media
- Frontend Documentation & Scaffold
- app.js
- app.py
- emitter_context.py
- postgres
- api.test.js
- dependencies
- seed.js
- scripts
- pool.js
- vitest.config.mjs

## God Nodes (most connected - your core abstractions)
1. `react` - 15 edges
2. `DashboardPage()` - 14 edges
3. `showToast()` - 14 edges
4. `test_stac_fallback_caps_sentinel_scenes_for_bounded_latency()` - 14 edges
5. `createApp()` - 13 edges
6. `Navbar()` - 13 edges
7. `requireAuth()` - 12 edges
8. `vitest` - 12 edges
9. `Footer()` - 11 edges
10. `_make_evidence()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Hero Banner Graphic Asset` --conceptually_related_to--> `CarbonCoin Marketplace Platform`  [INFERRED]
  frontend/public/banner.png → PRD.md
- `analyze_parcel()` --indirect_call--> `fetch_area_context()`  [INFERRED]
  ml-engine/app.py → ml-engine/ingestion/emitter_context.py
- `DashboardPage()` --calls--> `AnimatedCounter()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/AnimatedCounter.jsx
- `DashboardPage()` --calls--> `CO2TrendChart()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/CO2TrendChart.jsx
- `DashboardPage()` --calls--> `Footer()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/Footer.jsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Core Carbon Capitalization MVP Pipeline** — prd_biometric_kyc_verification, prd_satellite_mapping_module, prd_satellite_sequestration_engine, prd_carbon_marketplace_module [EXTRACTED 0.95]

## Communities (28 total, 10 thin omitted)

### Community 0 - "backend/package.json"
Cohesion: 0.18
Nodes (11): author, description, devDependencies, supertest@^7.3.1, keywords, license, main, name (+3 more)

### Community 1 - "Frontend Core & Next.js Dependencies"
Cohesion: 0.08
Nodes (30): dependencies, geist@^1.5.1, next@16.1.3, react@19.2.3, react-dom@19.2.3, @tailwindcss/cli@^4.1.18, devDependencies, babel-plugin-react-compiler@1.0.0 (+22 more)

### Community 2 - "Authentication & Verification Pages"
Cohesion: 0.10
Nodes (29): AboutPage(), metadata, RootLayout(), LoginPage(), HomePage(), LAND_COVER_SEGMENTS, LandMap, PropertyVerificationPage() (+21 more)

### Community 3 - "test_evidence_and_math.py"
Cohesion: 0.05
Nodes (32): compute_carbon_accounting(), _load_optional_agb_bundle(), resolve_uncertainty_pct(), evaluate_eligibility(), annual_rate_tco2_per_ha(), expected_min_canopy_height_m(), parse_gee_result(), compute_ndvi_ndre_summary() (+24 more)

### Community 4 - "Satellite Mapping & Geolocation Search"
Cohesion: 0.20
Nodes (13): RFC-7946, leaflet@^1.9.4, LandMap(), initMap(), PRESET_LOCATIONS, buildClosedParcelGeoJson(), buildParcelCornersLatLng(), latLngRingToClosedGeoJson() (+5 more)

### Community 5 - "CarbonCoin Marketplace Platform"
Cohesion: 0.06
Nodes (28): 1. Accounting Unit & Regulatory Alignment, 2. Project Boundary Rule, 3. Satellite-Bound Removal Equation, 4. Conservative Discounting, 5. Hard Eligibility Gates & Manual Review Triggers, CarbonCoin Accounting Specification (`evidence-v1.0`), Species Peak Rates ($\text{tCO}_2\text{e / ha / yr}$ at closed canopy), Frozen API Contract: `POST /api/v1/analyze-parcel` (+20 more)

### Community 6 - "test_stac_fallback_caps_sentinel_scenes_for_bounded_latency"
Cohesion: 0.17
Nodes (3): test_stac_fallback_caps_sentinel_scenes_for_bounded_latency(), __init__(), items()

### Community 7 - "dashboard/page.js"
Cohesion: 0.22
Nodes (10): DashboardPage(), LandMap, CO2TrendChart(), DashboardSkeleton(), MetricCard(), SpeciesDonut(), calculateEquivalencies(), aggregateDashboardMetrics() (+2 more)

### Community 8 - "Carbon Sequestration & NDVI Engine"
Cohesion: 0.43
Nodes (6): BUFFER_POOL_PCT, calculateCarbonSequestration(), convertToCarbonCoins(), estimateNDVIScore(), SPECIES_FACTORS, UNCERTAINTY_DISCOUNT_PCT

### Community 14 - "app.js"
Cohesion: 0.07
Nodes (45): cors, createApp(), express, helmet, rateLimit, findOverlappingParcels(), validateSinglePolygonGeometry(), getJwtSecret() (+37 more)

### Community 15 - "app.py"
Cohesion: 0.10
Nodes (19): analyze_parcel(), _extract_satellite(), health(), _init_gee(), lifespan(), _timeout_degraded_evidence(), _add_indices(), extract_gee_evidence() (+11 more)

### Community 16 - "emitter_context.py"
Cohesion: 0.12
Nodes (11): Settings, compute_osm_industrial_overlap_pct(), fetch_area_context(), _fetch_india_climate_trace_sources(), _geodesic_area_m2(), _haversine_km(), parse_climate_trace_nearby(), _query_climate_trace() (+3 more)

### Community 17 - "postgres"
Cohesion: 0.11
Nodes (18): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, container_name (+10 more)

### Community 18 - "api.test.js"
Cohesion: 0.14
Nodes (8): assert, bcrypt, createStatefulMockPool(), { describe, it, beforeEach }, http, jwt, KATOL_POLYGON, request

### Community 19 - "dependencies"
Cohesion: 0.18
Nodes (11): dependencies, cors@^2.8.6, dotenv@^17.2.3, express-rate-limit@^8.7.5, helmet@^8.3.0, jsonwebtoken@^9.0.3, cors, dotenv (+3 more)

### Community 20 - "seed.js"
Cohesion: 0.33
Nodes (4): bcrypt, DEMO_KATOL_POLYGON, bcryptjs@^3.0.3, bcryptjs

### Community 21 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, dev, seed, start, test

### Community 22 - "pool.js"
Cohesion: 0.50
Nodes (3): { Pool }, pg@^8.23.1, pg

## Knowledge Gaps
- **12 isolated node(s):** `RFC-7946`, `Globe Satellite Icon Asset`, `Next.js 16 App Router Scaffold`, `Aadhaar OCR & Biometric KYC Verification`, `Carbon Credit Marketplace & Trade Liquidation` (+7 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 180 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Authentication & Verification Pages` to `Frontend Core & Next.js Dependencies`, `Satellite Mapping & Geolocation Search`, `dashboard/page.js`, `Carbon Sequestration & NDVI Engine`, `vitest.config.mjs`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `createApp()` (e.g. with `app.js` and `errorHandler()`) actually correct?**
  _`createApp()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-7946`, `Globe Satellite Icon Asset`, `Next.js 16 App Router Scaffold` to the rest of the system?**
  _12 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend Core & Next.js Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Authentication & Verification Pages` to `Frontend Core & Next.js Dependencies`, `Satellite Mapping & Geolocation Search`, `dashboard/page.js`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `Authentication & Verification Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.09610389610389611 - nodes in this community are weakly interconnected._
- **Why does `test_stac_fallback_caps_sentinel_scenes_for_bounded_latency()` connect `test_stac_fallback_caps_sentinel_scenes_for_bounded_latency` to `test_evidence_and_math.py`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._