# Frozen API Contract: `POST /api/v1/analyze-parcel`

Version: `evidence-v1.0`

## Request
```json
{
  "geometry": {
    "type": "Polygon",
    "coordinates": [
      [
        [78.5849, 21.2701],
        [78.5889, 21.2701],
        [78.5889, 21.2741],
        [78.5849, 21.2741],
        [78.5849, 21.2701]
      ]
    ]
  },
  "declared": {
    "species": "neem",
    "treeCount": 500,
    "treeAgeYears": 6,
    "landAreaAcres": 3.5,
    "hasRicePaddy": false,
    "hasFarmPond": false
  },
  "options": {
    "provider": "planetary_computer",
    "includeAreaContext": true
  }
}
```

## Response (`200 OK`)
```json
{
  "analysisDate": "2026-12-01",
  "engineVersion": "evidence-v1.0",
  "providerUsed": "planetary_computer",
  "degradedMode": true,
  "degradedReasons": ["STAC_NO_HANSEN_5YR", "STAC_NO_CHM"],
  "eligible": false,
  "decision": "MANUAL_REVIEW",
  "flags": ["FLAG_DEGRADED_EVIDENCE_NO_HANSEN"],
  "parcelAreaHa": 1.416,
  "landCover": {
    "treeCoverPct": 64.2,
    "croplandPct": 24.5,
    "grassShrubPct": 7.1,
    "mangrovePct": 0.0,
    "waterPct": 1.2,
    "builtUpPct": 1.8,
    "bareSoilPct": 1.2
  },
  "vegetationEvidence": {
    "ndviMean12m": 0.68,
    "ndviMin12m": 0.52,
    "ndviMax12m": 0.79,
    "ndviSeasonalityAmp": 0.27,
    "ndreMean12m": 0.44,
    "canopyHeightMeanM": null,
    "canopyHeightP90M": null,
    "recentForestLossPct5yr": null,
    "claimConsistencyScore": 0.89
  },
  "carbonAccounting": {
    "unit": "tCO2e/yr",
    "tokenRatio": "1 CarbonCoin = 1 tCO2e",
    "grossRemovalsCentral": 9.42,
    "parcelOwnEmissions": {
      "ricePaddyCh4Co2e": 0.0,
      "pondWaterCh4Co2e": 0.04,
      "recentClearingLossCo2e": 0.0,
      "total": 0.04
    },
    "uncertaintyDiscountPct": 20.0,
    "uncertaintyDeduction": 1.88,
    "bufferPoolPct": 15.0,
    "bufferDeduction": 1.13,
    "netCreditableTco2eYr": 6.37,
    "provisionalCreditableTco2eYr": 6.37,
    "eligibleCarbonCoins": 0.0
  },
  "areaContext": {
    "note": "Regional emissions are informational only and are NOT deducted from parcel credits.",
    "searchRadiusKm": 15,
    "nearbyEmitters": [],
    "viirsThermalAnomalies12m": 0,
    "osmIndustrialOverlapPct": 0.0
  },
  "dataSources": [
    "Planetary Computer: sentinel-2-l2a",
    "Planetary Computer: esa-worldcover",
    "Climate TRACE API v7"
  ]
}
```
