# CarbonCoin Accounting Specification (`evidence-v1.0`)

## 1. Accounting Unit & Regulatory Alignment
- **Unit**: `1 CarbonCoin = 1 metric ton CO2e (tCO2e)` stored at `0.001 tCO2e` (`NUMERIC(10,3)`) precision.
- **Scheme Alignment**: Aligned with India's Carbon Credit Trading Scheme (CCTS) Offset Mechanism; explicitly distinct from MoEFCC's non-tradable Green Credits.

## 2. Project Boundary Rule
Only emissions occurring **inside** the registered parcel polygon are deducted:
1. **Rice Paddy $\text{CH}_4$**: `4.2 tCO2e / ha / yr` (IPCC 2019 Refinement Vol. 4 Ch. 5, continuously flooded/irrigated baseline; AR5 GWP100 $\text{CH}_4 = 28$) applied to `parcel_area_ha * croplandPct / 100` when `declared.hasRicePaddy == true`.
2. **Inland Pond / Reservoir $\text{CH}_4$**: `3.5 tCO2e / ha / yr` (IPCC 2019 Refinement Vol. 4 Ch. 7, warm tropical flooded land) applied to `parcel_area_ha * waterPct / 100`.
3. **Recent Clearing Loss (5-year window)**: `120.0 tCO2e / ha` assumed biomass carbon stock lost, amortized over 5 years (`24.0 tCO2e / ha / yr`) for any `recentForestLossPct5yr` under the 10% hard-block threshold.

**Regional Emitters Rule**: External power plants, factories, and brick kilns (Climate TRACE v7, OSM industrial polygons outside parcel) are displayed in `areaContext` for transparency and **never** subtracted from farmer credits.

## 3. Satellite-Bound Removal Equation
$$\text{Gross Removals}_{\text{parcel}} = A_{\text{ha}} \times f_{\text{woody}} \times R_{\text{species}}(\text{age}) \times H_{\text{NDVI}}$$
where:
- $A_{\text{ha}}$: Geodesic parcel area in hectares (PostGIS `ST_Area(::geography)` / `pyproj.Geod`)
- $f_{\text{woody}} = (\text{treeCoverPct} + \text{mangrovePct}) / 100$ from 10 m ESA WorldCover
- $R_{\text{species}}(\text{age})$: Species peak CAI ($\text{tCO}_2\text{e/ha/yr}$) scaled by smooth log-normal/skewed age curve `(ratio ** 1.6) * exp(1.6 * (1 - ratio))` clamped to `[0.10, 1.0]` for `age >= 1` (`0.05` for `< 1` yr)
- $H_{\text{NDVI}} = \text{clamp}((\text{ndviMean12m} - 0.25) / 0.45,\; 0.0,\; 1.0)$

### Species Peak Rates ($\text{tCO}_2\text{e / ha / yr}$ at closed canopy)
| Species | Peak Rate | Peak Age (yrs) |
| :--- | :---: | :---: |
| `neem` | 11.5 | 12.0 |
| `teak` | 15.0 | 14.0 |
| `bamboo` | 18.0 | 6.0 |
| `banyan` | 14.0 | 18.0 |
| `mango` | 9.5 | 11.0 |
| `mangrove` | 16.5 | 15.0 |
| `default` | 10.5 | 12.0 |

## 4. Conservative Discounting
$$\text{Net Central} = \max(0,\; \text{Gross Removals}_{\text{parcel}} - E_{\text{parcel}})$$
$$\text{After Uncertainty} = \max\big(0,\; \text{Net Central} \times (1 - U_{90\%})\big), \quad U_{90\%} = 0.20\text{ (Tier-1 default)}$$
$$\text{Creditable tCO}_2\text{e/yr} = \max\big(0,\; \text{After Uncertainty} \times (1 - B_{\text{buffer}})\big), \quad B_{\text{buffer}} = 0.15$$

## 5. Hard Eligibility Gates & Manual Review Triggers
- `HARD_BLOCK_INDUSTRIAL_OR_BUILTUP`: `builtUpPct >= 35%` OR `osmIndustrialOverlapPct >= 25%` OR `viirsThermalAnomalies12m >= 3`
- `HARD_BLOCK_OPEN_WATERBODY`: `waterPct >= 40%` AND `mangrovePct < 15%`
- `HARD_BLOCK_RECENT_CLEARING`: `recentForestLossPct5yr >= 10%`
- `HARD_BLOCK_CLAIM_MISMATCH_CROPLAND`: `declaredTreesPerHa >= 100` AND `woodyPct < 20%` AND `croplandPct >= 40%`
- `HARD_BLOCK_INSUFFICIENT_CANOPY`: `woodyPct < 15%`
- `HARD_BLOCK_OVERLAP` (PostGIS HTTP 409): Mutual polygon overlap `> 2%` against any existing `VERIFIED`, `PENDING`, or `MANUAL_REVIEW` parcel.
- `MANUAL_REVIEW`: Triggered when `claimConsistencyScore < 0.55`, `canopyHeightMeanM < 3.0` (or `< 2.5` when `age >= 6`), `|parcelAreaHa - declaredHa| / declaredHa > 0.25`, or `degradedMode == true` (e.g., STAC fallback without Hansen/CHM verification).
