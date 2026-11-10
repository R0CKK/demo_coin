# Graph Report - hack-4-viksit-bharat-mvp  (2026-11-10)

## Corpus Check
- Corpus is ~19,176 words - fits in a single context window. You may not need a graph.

## Summary
- 181 nodes · 353 edges · 14 communities (9 shown, 5 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.85)
- Token cost: 1,850 input · 920 output

## Community Hubs (Navigation)
- Backend Server & Dependencies
- Frontend Core & Next.js Dependencies
- Authentication & Verification Pages
- Dashboard & Analytics Visualization
- Satellite Mapping & Geolocation Search
- CarbonCoin System Architecture & PRD
- Layout, Theme & Toast Notifications
- Form Validation & Auth Tests
- Carbon Sequestration & NDVI Engine
- JavaScript Path Configuration
- Next.js Build Configuration
- PostCSS & Tailwind Pipeline
- Brand Assets & Visual Media
- Frontend Documentation & Scaffold

## God Nodes (most connected - your core abstractions)
1. `Navbar()` - 17 edges
2. `Footer()` - 15 edges
3. `react` - 14 edges
4. `showToast()` - 14 edges
5. `DashboardPage()` - 13 edges
6. `vitest` - 10 edges
7. `CarbonCoin Marketplace Platform` - 10 edges
8. `next` - 9 edges
9. `PropertyVerificationPage()` - 8 edges
10. `AnimatedCounter()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Hero Banner Graphic Asset` --conceptually_related_to--> `CarbonCoin Marketplace Platform`  [INFERRED]
  frontend/public/banner.png → PRD.md
- `DashboardPage()` --calls--> `AnimatedCounter()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/AnimatedCounter.jsx
- `DashboardPage()` --calls--> `Footer()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/Footer.jsx
- `DashboardPage()` --calls--> `Navbar()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/Navbar.jsx
- `DashboardPage()` --calls--> `showToast()`  [EXTRACTED]
  frontend/src/app/dashboard/page.js → frontend/src/components/Toast.jsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Core Carbon Capitalization MVP Pipeline** — prd_biometric_kyc_verification, prd_satellite_mapping_module, prd_satellite_sequestration_engine, prd_carbon_marketplace_module [EXTRACTED 0.95]

## Communities (14 total, 5 thin omitted)

### Community 0 - "Backend Server & Dependencies"
Cohesion: 0.06
Nodes (32): author, dependencies, cors@^2.8.6, dotenv@^17.2.3, express@^5.2.1, description, devDependencies, supertest@^7.3.1 (+24 more)

### Community 1 - "Frontend Core & Next.js Dependencies"
Cohesion: 0.07
Nodes (33): dependencies, geist@^1.5.1, next@16.1.3, react@19.2.3, react-dom@19.2.3, @tailwindcss/cli@^4.1.18, devDependencies, babel-plugin-react-compiler@1.0.0 (+25 more)

### Community 2 - "Authentication & Verification Pages"
Cohesion: 0.23
Nodes (16): AboutPage(), LoginPage(), HomePage(), LandMap, PropertyVerificationPage(), SignupPage(), VerifyIdentityPage(), AnimatedCounter() (+8 more)

### Community 3 - "Dashboard & Analytics Visualization"
Cohesion: 0.26
Nodes (9): DashboardPage(), LandMap, CO2TrendChart(), DashboardSkeleton(), SpeciesDonut(), calculateEquivalencies(), aggregateDashboardMetrics(), calculateTradePayout() (+1 more)

### Community 4 - "Satellite Mapping & Geolocation Search"
Cohesion: 0.26
Nodes (9): leaflet@^1.9.4, LandMap(), initMap(), PRESET_LOCATIONS, filterLocalLocations(), LOCAL_INDIAN_LOCATIONS, parseNominatimAddress(), searchOnlineLocations() (+1 more)

### Community 5 - "CarbonCoin System Architecture & PRD"
Cohesion: 0.17
Nodes (12): Hero Banner Graphic Asset, Aadhaar OCR & Biometric KYC Verification, Carbon Credit Marketplace & Trade Liquidation, CarbonCoin Marketplace Platform, Verifiable Digital Green Certificate, Dual-Mode Sync & LocalStorage Fallback, Real-Time Portfolio Dashboard Module, Interactive Satellite Land Mapping & Geolocation (+4 more)

### Community 6 - "Layout, Theme & Toast Notifications"
Cohesion: 0.22
Nodes (4): metadata, RootLayout(), ToastProvider(), VARIANTS

### Community 7 - "Form Validation & Auth Tests"
Cohesion: 0.71
Nodes (5): validateEmail(), validateLoginForm(), validatePassword(), validatePhone(), validateSignupForm()

### Community 8 - "Carbon Sequestration & NDVI Engine"
Cohesion: 0.67
Nodes (4): calculateCarbonSequestration(), convertToCarbonCoins(), estimateNDVIScore(), SPECIES_FACTORS

## Knowledge Gaps
- **12 isolated node(s):** `AI Satellite Sequestration Engine`, `Aadhaar OCR & Biometric KYC Verification`, `Interactive Satellite Land Mapping & Geolocation`, `Carbon Credit Marketplace & Trade Liquidation`, `Verifiable Digital Green Certificate` (+7 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 63 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Authentication & Verification Pages` to `Frontend Core & Next.js Dependencies`, `Dashboard & Analytics Visualization`, `Satellite Mapping & Geolocation Search`, `Layout, Theme & Toast Notifications`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **What connects `AI Satellite Sequestration Engine`, `Aadhaar OCR & Biometric KYC Verification`, `Interactive Satellite Land Mapping & Geolocation` to the rest of the system?**
  _12 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Backend Server & Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06258890469416785 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `Frontend Core & Next.js Dependencies` to `Authentication & Verification Pages`, `Dashboard & Analytics Visualization`, `Satellite Mapping & Geolocation Search`, `Form Validation & Auth Tests`, `Carbon Sequestration & NDVI Engine`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Should `Frontend Core & Next.js Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06827880512091039 - nodes in this community are weakly interconnected._
- **Why does `next` connect `Authentication & Verification Pages` to `Frontend Core & Next.js Dependencies`, `Dashboard & Analytics Visualization`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._