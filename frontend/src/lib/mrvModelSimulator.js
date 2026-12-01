import { annualRateTco2PerHa, BUFFER_POOL_PCT, SPECIES_CAI_PARAMS } from './carbonEngine';

export const RICE_PADDY_CH4_TCO2E_HA_YR = 4.2;
export const INLAND_POND_CH4_TCO2E_HA_YR = 3.5;
export const CLEARING_LOSS_TCO2E_HA = 120.0;
export const CCTS_LOW_INR = 1550;
export const CCTS_HIGH_INR = 1780;

export const UNCERTAINTY_BY_AREA_HA = {
  0.5: 40.0,
  1.5: 40.0,
  5.0: 23.62,
  25.0: 23.21
};

export const BENCHMARK_RMSE_BY_SCALE = [
  { scale: '0.5 ha', grid: 'Single footprint', baselineRmse: 55.784, ridgeRmse: 47.644, discountPct: 40.0 },
  { scale: '1.5 ha', grid: '120 m contiguous', baselineRmse: 34.886, ridgeRmse: 26.654, discountPct: 40.0 },
  { scale: '5.0 ha', grid: '225 m FPO cluster', baselineRmse: 34.965, ridgeRmse: 28.134, discountPct: 23.62 },
  { scale: '25.0 ha', grid: '500 m watershed', baselineRmse: 36.282, ridgeRmse: 27.64, discountPct: 23.21 }
];

export const LORO_ZONE_BENCHMARKS = [
  { zone: 'Indo-Gangetic Plains', baselineRmse: 52.716, ridgeRmse: 19.245 },
  { zone: 'Vidarbha Dry Deciduous', baselineRmse: 39.829, ridgeRmse: 26.045 },
  { zone: 'Sundarbans Delta', baselineRmse: 62.789, ridgeRmse: 29.583 },
  { zone: 'Eastern Ghats', baselineRmse: 46.38, ridgeRmse: 41.711 },
  { zone: 'Punjab Agroforestry', baselineRmse: 41.577, ridgeRmse: 42.528 },
  { zone: 'Western Ghats Moist', baselineRmse: 102.843, ridgeRmse: 102.275 }
];

export const SIMULATION_PRESETS = [
  {
    id: 'katol_solo',
    label: 'Katol Solo Orchard',
    summary: '1.42 ha Neem agroforestry in dry deciduous Nagpur',
    lat: 21.3413,
    lng: 78.5169,
    environmentName: 'Vidarbha Dry Deciduous Agroforestry',
    inputs: {
      species: 'neem',
      treeAgeYears: 6,
      areaHa: 1.42,
      treeCoverPct: 62,
      mangrovePct: 0,
      croplandPct: 18,
      waterPct: 2,
      builtUpPct: 3,
      ndviMean12m: 0.74,
      ndviSeasonalityAmp: 0.24,
      forestLoss5yrPct: 0,
      hasRicePaddy: false,
      fpoPooled: false,
      fpoClusterHa: 25.0,
      neighborFactoryDistanceKm: 4.8,
      neighborFactoryMtCo2eYr: 185000
    }
  },
  {
    id: 'fpo_pool',
    label: '25 ha FPO Cluster',
    summary: 'Teak smallholder plots pooled to shrink U90% noise',
    lat: 11.6854,
    lng: 76.132,
    environmentName: 'Western Ghats Moist Agroforestry',
    inputs: {
      species: 'teak',
      treeAgeYears: 9,
      areaHa: 1.8,
      treeCoverPct: 68,
      mangrovePct: 0,
      croplandPct: 14,
      waterPct: 1,
      builtUpPct: 2,
      ndviMean12m: 0.76,
      ndviSeasonalityAmp: 0.22,
      forestLoss5yrPct: 0,
      hasRicePaddy: false,
      fpoPooled: true,
      fpoClusterHa: 25.0,
      neighborFactoryDistanceKm: 7.2,
      neighborFactoryMtCo2eYr: 142000
    }
  },
  {
    id: 'paddy_bamboo',
    label: 'Mixed Paddy + Bamboo',
    summary: 'Parcel deducts onboard CH4 while keeping eligibility',
    lat: 29.6857,
    lng: 76.9905,
    environmentName: 'Indo-Gangetic Irrigated Mosaic',
    inputs: {
      species: 'bamboo',
      treeAgeYears: 5,
      areaHa: 2.0,
      treeCoverPct: 54,
      mangrovePct: 0,
      croplandPct: 30,
      waterPct: 8,
      builtUpPct: 2,
      ndviMean12m: 0.71,
      ndviSeasonalityAmp: 0.28,
      forestLoss5yrPct: 0,
      hasRicePaddy: true,
      fpoPooled: true,
      fpoClusterHa: 8.5,
      neighborFactoryDistanceKm: 5.5,
      neighborFactoryMtCo2eYr: 98000
    }
  },
  {
    id: 'blocked_gate',
    label: 'Blocked Plot Gate',
    summary: 'Built-up >= 35% or recent deforestation = 0 Coins',
    lat: 21.2489,
    lng: 79.0989,
    environmentName: 'Koradi Industrial & Cleared Zone',
    inputs: {
      species: 'neem',
      treeAgeYears: 7,
      areaHa: 1.5,
      treeCoverPct: 12,
      mangrovePct: 0,
      croplandPct: 20,
      waterPct: 3,
      builtUpPct: 42,
      ndviMean12m: 0.36,
      ndviSeasonalityAmp: 0.19,
      forestLoss5yrPct: 14,
      hasRicePaddy: false,
      fpoPooled: false,
      fpoClusterHa: 25.0,
      neighborFactoryDistanceKm: 1.2,
      neighborFactoryMtCo2eYr: 240000
    }
  }
];

export const ENVIRONMENT_BIOMES = [
  {
    id: 'vidarbha_dry',
    label: 'Vidarbha Dryland',
    environmentName: 'Vidarbha Dry Deciduous Agroforestry',
    adaptationNote: 'Switches to dry-deciduous Neem CAI curve; moderate seasonality amplitude (0.24) passes canopy check.',
    lat: 21.3413,
    lng: 78.5169,
    state: 'Maharashtra',
    district: 'Nagpur',
    overrides: {
      species: 'neem',
      treeAgeYears: 6,
      treeCoverPct: 62,
      mangrovePct: 0,
      croplandPct: 18,
      waterPct: 2,
      builtUpPct: 3,
      ndviMean12m: 0.74,
      ndviSeasonalityAmp: 0.24,
      forestLoss5yrPct: 0,
      hasRicePaddy: false,
      neighborFactoryDistanceKm: 4.8
    }
  },
  {
    id: 'western_ghats',
    label: 'Western Ghats Moist',
    environmentName: 'Western Ghats High-Canopy Teak & Coffee',
    adaptationNote: 'High closed woody cover (76%) and sustained NDVI (0.81); applies humid biome LORO error awareness.',
    lat: 11.6854,
    lng: 76.132,
    state: 'Kerala',
    district: 'Wayanad',
    overrides: {
      species: 'teak',
      treeAgeYears: 10,
      treeCoverPct: 76,
      mangrovePct: 0,
      croplandPct: 10,
      waterPct: 1,
      builtUpPct: 1,
      ndviMean12m: 0.81,
      ndviSeasonalityAmp: 0.16,
      forestLoss5yrPct: 0,
      hasRicePaddy: false,
      neighborFactoryDistanceKm: 9.5
    }
  },
  {
    id: 'sundarbans_mangrove',
    label: 'Sundarbans Mangrove',
    environmentName: 'Sundarbans Estuarine Mangrove Interface',
    adaptationNote: 'Activates mangrove blue-carbon strata (58%) & estuarine water immunity (mangrove >= 15% overrides open-water block).',
    lat: 21.9497,
    lng: 88.9004,
    state: 'West Bengal',
    district: 'South 24 Parganas',
    overrides: {
      species: 'mangrove',
      treeAgeYears: 8,
      treeCoverPct: 14,
      mangrovePct: 58,
      croplandPct: 4,
      waterPct: 20,
      builtUpPct: 1,
      ndviMean12m: 0.72,
      ndviSeasonalityAmp: 0.14,
      forestLoss5yrPct: 0,
      hasRicePaddy: false,
      neighborFactoryDistanceKm: 11.0
    }
  },
  {
    id: 'gangetic_paddy',
    label: 'Gangetic Paddy + Bamboo',
    environmentName: 'Indo-Gangetic Irrigated Rice & Bamboo',
    adaptationNote: 'Enables seasonal paddy CH4 deduction (-4.2 tCO2e/ha/yr) alongside rapid-growth Bamboo sequestration.',
    lat: 29.6857,
    lng: 76.9905,
    state: 'Haryana',
    district: 'Karnal',
    overrides: {
      species: 'bamboo',
      treeAgeYears: 5,
      treeCoverPct: 54,
      mangrovePct: 0,
      croplandPct: 30,
      waterPct: 8,
      builtUpPct: 2,
      ndviMean12m: 0.71,
      ndviSeasonalityAmp: 0.28,
      forestLoss5yrPct: 0,
      hasRicePaddy: true,
      neighborFactoryDistanceKm: 5.5
    }
  },
  {
    id: 'koradi_industrial',
    label: 'Koradi Industrial Zone',
    environmentName: 'Koradi Built-Up & Thermal Buffer',
    adaptationNote: 'Urban overlap >= 35% trips HARD_BLOCK_INDUSTRIAL_OR_BUILTUP automatically -> 0 CarbonCoins.',
    lat: 21.2489,
    lng: 79.0989,
    state: 'Maharashtra',
    district: 'Nagpur',
    overrides: {
      species: 'neem',
      treeAgeYears: 5,
      treeCoverPct: 18,
      mangrovePct: 0,
      croplandPct: 16,
      waterPct: 4,
      builtUpPct: 44,
      ndviMean12m: 0.39,
      ndviSeasonalityAmp: 0.18,
      forestLoss5yrPct: 2,
      hasRicePaddy: false,
      neighborFactoryDistanceKm: 0.6
    }
  },
  {
    id: 'ambazari_water',
    label: 'Ambazari Open Water',
    environmentName: 'Ambazari Lake Surface Exclusion',
    adaptationNote: 'Open water >= 40% with < 15% mangrove trips HARD_BLOCK_OPEN_WATERBODY automatically.',
    lat: 21.1312,
    lng: 79.0417,
    state: 'Maharashtra',
    district: 'Nagpur',
    overrides: {
      species: 'neem',
      treeAgeYears: 5,
      treeCoverPct: 10,
      mangrovePct: 0,
      croplandPct: 5,
      waterPct: 58,
      builtUpPct: 8,
      ndviMean12m: 0.28,
      ndviSeasonalityAmp: 0.12,
      forestLoss5yrPct: 0,
      hasRicePaddy: false,
      neighborFactoryDistanceKm: 4.0
    }
  }
];

export function computePolygonAreaHa(geometry) {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 3) return null;
  const meanLatRad = (ring.reduce((s, p) => s + Number(p[1] || 0), 0) / ring.length) * (Math.PI / 180);
  const metersPerDegLat = 111132.92;
  const metersPerDegLon = 111319.49 * Math.max(0.2, Math.cos(meanLatRad));
  let area2 = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area2 += x1 * metersPerDegLon * (y2 * metersPerDegLat) - x2 * metersPerDegLon * (y1 * metersPerDegLat);
  }
  const areaHa = Math.abs(area2) / 2 / 10000;
  return areaHa > 0 ? Number(areaHa.toFixed(3)) : null;
}

export function inferEnvironmentFromLocation({ lat, lng, state = '', district = '', name = '', geometry = null }, baseInputs = SIMULATION_PRESETS[0].inputs) {
  const numLat = Number(lat) || 21.3413;
  const numLng = Number(lng) || 78.5169;
  const textHint = `${name} ${state} ${district}`.toLowerCase();
  const measuredArea = geometry ? computePolygonAreaHa(geometry) : null;

  let matched = null;
  if (textHint.includes('ambazari') || textHint.includes('lake') || textHint.includes('reservoir')) {
    matched = ENVIRONMENT_BIOMES.find((b) => b.id === 'ambazari_water');
  } else if (textHint.includes('koradi') || textHint.includes('industrial') || textHint.includes('power station')) {
    matched = ENVIRONMENT_BIOMES.find((b) => b.id === 'koradi_industrial');
  } else if (textHint.includes('sundarban') || textHint.includes('mangrove') || (numLng > 87.5 && numLat < 22.8)) {
    matched = ENVIRONMENT_BIOMES.find((b) => b.id === 'sundarbans_mangrove');
  } else if (textHint.includes('wayanad') || textHint.includes('idukki') || textHint.includes('coorg') || textHint.includes('kerala') || (numLat < 16.5 && numLng < 77.8)) {
    matched = ENVIRONMENT_BIOMES.find((b) => b.id === 'western_ghats');
  } else if (numLat >= 25.0 || textHint.includes('punjab') || textHint.includes('haryana') || textHint.includes('varanasi') || textHint.includes('uttar')) {
    matched = ENVIRONMENT_BIOMES.find((b) => b.id === 'gangetic_paddy');
  } else {
    matched = ENVIRONMENT_BIOMES.find((b) => b.id === 'vidarbha_dry');
  }

  return {
    biomeId: matched.id,
    environmentName: matched.environmentName,
    adaptationNote: matched.adaptationNote,
    inputs: {
      ...baseInputs,
      ...matched.overrides,
      areaHa: measuredArea ? Math.max(0.5, Math.min(25, measuredArea)) : baseInputs.areaHa
    }
  };
}

function round3(n) {
  return Number(n.toFixed(3));
}

export function resolveAreaUncertaintyPct(effectiveAreaHa) {
  const keys = Object.keys(UNCERTAINTY_BY_AREA_HA).map(Number);
  const nearest = keys.reduce((best, k) =>
    Math.abs(k - effectiveAreaHa) < Math.abs(best - effectiveAreaHa) ? k : best
  );
  return UNCERTAINTY_BY_AREA_HA[nearest];
}

export function buildCaiComparisonSeries(species) {
  const key = Object.keys(SPECIES_CAI_PARAMS).find((k) => (species || '').toLowerCase().includes(k)) || 'default';
  const peak = SPECIES_CAI_PARAMS[key].peakTco2HaYr;
  const pts = [];
  for (let age = 0; age <= 30; age += 1) {
    const cai = annualRateTco2PerHa(species, age);
    // Deprecated v1 linear ramp (min(1, age/5) * peak * 0.72) for visual contrast
    const legacy = round3(peak * 0.72 * Math.min(1, age / 5));
    pts.push({ age, cai, legacy });
  }
  return pts;
}

export function simulateMrvPipeline(raw) {
  const areaHa = Math.max(0.2, Number(raw.areaHa) || 1.0);
  const treeCoverPct = Math.max(0, Math.min(100, Number(raw.treeCoverPct) || 0));
  const mangrovePct = Math.max(0, Math.min(100 - treeCoverPct, Number(raw.mangrovePct) || 0));
  const woodyPct = treeCoverPct + mangrovePct;
  const croplandPct = Math.max(0, Math.min(100, Number(raw.croplandPct) || 0));
  const waterPct = Math.max(0, Math.min(100, Number(raw.waterPct) || 0));
  const builtUpPct = Math.max(0, Math.min(100, Number(raw.builtUpPct) || 0));
  const ndviMean12m = Math.max(0, Math.min(0.95, Number(raw.ndviMean12m) || 0));
  const ndviSeasonalityAmp = Math.max(0, Math.min(0.8, Number(raw.ndviSeasonalityAmp) || 0.22));
  const loss5yr = Math.max(0, Math.min(100, Number(raw.forestLoss5yrPct) || 0));
  const ageYears = Math.max(0.5, Number(raw.treeAgeYears) || 1);
  const species = raw.species || 'neem';

  // Stage 1: Eligibility Gates (mirroring ml-engine/accounting/gates.py)
  const flags = [];
  let hardBlock = false;

  const builtUpBlocked = builtUpPct >= 35.0;
  if (builtUpBlocked) {
    flags.push('HARD_BLOCK_INDUSTRIAL_OR_BUILTUP');
    hardBlock = true;
  }

  const waterBlocked = waterPct >= 40.0 && mangrovePct < 15.0;
  if (waterBlocked) {
    flags.push('HARD_BLOCK_OPEN_WATERBODY');
    hardBlock = true;
  } else if (waterPct >= 5.0) {
    flags.push('FLAG_POND_METHANE_DEDUCTION');
  }

  const lossBlocked = loss5yr >= 10.0;
  if (lossBlocked) {
    flags.push('HARD_BLOCK_RECENT_CLEARING');
    hardBlock = true;
  }

  const mismatchBlocked = woodyPct < 20.0 && croplandPct >= 40.0;
  if (mismatchBlocked) {
    flags.push('HARD_BLOCK_CLAIM_MISMATCH_CROPLAND');
    hardBlock = true;
  }

  const canopyBlocked = woodyPct < 15.0 && !hardBlock;
  if (canopyBlocked) {
    flags.push('HARD_BLOCK_INSUFFICIENT_CANOPY');
    hardBlock = true;
  }

  const canopyScore = Math.min(1.0, woodyPct / 50.0);
  const phenologyPenalty = ndviSeasonalityAmp > 0.4 && croplandPct > 35.0 ? 0.25 : 0.0;
  const consistencyScore = Number(Math.max(0.0, canopyScore - phenologyPenalty).toFixed(2));
  const lowConsistencyReview = !hardBlock && consistencyScore < 0.55;
  if (lowConsistencyReview) {
    flags.push('FLAG_LOW_CLAIM_CONSISTENCY');
    flags.push('FLAG_MANUAL_REVIEW_REQUIRED');
  }

  const decision = hardBlock ? 'BLOCKED' : lowConsistencyReview ? 'MANUAL_REVIEW' : 'APPROVED';
  const eligible = decision === 'APPROVED';

  // Stage 2: Biological CAI Growth Curve & NDVI Health Scalar
  const caiCurrentRateHaYr = annualRateTco2PerHa(species, ageYears);
  const healthScalar = Number(Math.max(0.0, Math.min(1.0, (ndviMean12m - 0.25) / 0.45)).toFixed(3));
  const effectiveCanopyHa = round3(areaHa * (woodyPct / 100.0));
  const grossRemovalsCentral = round3(effectiveCanopyHa * caiCurrentRateHaYr * healthScalar);

  // Stage 3: AlphaEarth U90% Uncertainty Lookup (Solo vs FPO Pooled)
  const effectivePoolAreaHa = raw.fpoPooled ? Math.max(5.0, Number(raw.fpoClusterHa) || 25.0) : areaHa;
  const uncertaintyDiscountPct = resolveAreaUncertaintyPct(effectivePoolAreaHa);
  const soloBaselinePct = resolveAreaUncertaintyPct(areaHa);
  const ridgeRmseMgHa =
    effectivePoolAreaHa >= 15.0 ? 27.64 : effectivePoolAreaHa >= 3.25 ? 28.134 : areaHa >= 1.0 ? 26.654 : 47.644;

  // Stage 4: Parcel-Own Emissions + U90% + 15% Buffer Pool Waterfall (carbon_math.py)
  const riceHa = raw.hasRicePaddy ? areaHa * (croplandPct / 100.0) : 0.0;
  const waterHa = areaHa * (waterPct / 100.0);
  const clearedHa = areaHa * (loss5yr / 100.0);

  const ricePaddyCh4Co2e = round3(riceHa * RICE_PADDY_CH4_TCO2E_HA_YR);
  const pondWaterCh4Co2e = round3(waterHa * INLAND_POND_CH4_TCO2E_HA_YR);
  const clearingLossCo2e = round3((clearedHa * CLEARING_LOSS_TCO2E_HA) / 5.0);
  const totalOwnEmissions = round3(ricePaddyCh4Co2e + pondWaterCh4Co2e + clearingLossCo2e);

  const netCentral = round3(Math.max(0.0, grossRemovalsCentral - totalOwnEmissions));
  const uncertaintyDeduction = round3(netCentral * (uncertaintyDiscountPct / 100.0));
  const afterUncertainty = Math.max(0.0, netCentral - uncertaintyDeduction);
  const bufferDeduction = round3(afterUncertainty * (BUFFER_POOL_PCT / 100.0));
  const provisionalCreditableTco2eYr = hardBlock ? 0.0 : round3(Math.max(0.0, afterUncertainty - bufferDeduction));
  const eligibleCarbonCoins = decision === 'APPROVED' ? provisionalCreditableTco2eYr : 0.0;

  return {
    decision,
    eligible,
    woodyPct: Number(woodyPct.toFixed(1)),
    effectiveCanopyHa,
    caiCurrentRateHaYr,
    caiSeries: buildCaiComparisonSeries(species),
    healthScalar,
    gates: {
      consistencyScore,
      flags,
      checks: [
        { label: 'Built-Up Surface < 35%', value: `${builtUpPct}%`, passed: !builtUpBlocked },
        { label: 'Woody Canopy >= 15%', value: `${woodyPct}%`, passed: !canopyBlocked && !mismatchBlocked },
        { label: '5-Yr Tree Clearing < 10%', value: `${loss5yr}%`, passed: !lossBlocked },
        { label: 'Waterbody / Mangrove Rule', value: `${waterPct}%`, passed: !waterBlocked },
        { label: 'Claim Consistency >= 0.55', value: `${consistencyScore}`, passed: !lowConsistencyReview && !hardBlock }
      ]
    },
    uncertainty: {
      soloBaselinePct,
      uncertaintyDiscountPct,
      effectivePoolAreaHa,
      fpoPooled: Boolean(raw.fpoPooled),
      baselineOpticalRmse: 55.784,
      footprintRidgeRmse: 47.644,
      activeRidgeRmse: ridgeRmseMgHa
    },
    neighborContext: {
      distanceKm: Number(raw.neighborFactoryDistanceKm) || 4.8,
      annualMtCo2eYr: Number(raw.neighborFactoryMtCo2eYr) || 185000,
      deductedFromFarmer: 0
    },
    waterfall: {
      grossRemovalsCentral,
      ricePaddyCh4Co2e,
      pondWaterCh4Co2e,
      clearingLossCo2e,
      totalOwnEmissions,
      netCentral,
      uncertaintyDiscountPct,
      uncertaintyDeduction,
      bufferPoolPct: BUFFER_POOL_PCT,
      bufferDeduction,
      netCreditableTco2eYr: provisionalCreditableTco2eYr,
      eligibleCarbonCoins,
      inrLow: Math.round(eligibleCarbonCoins * CCTS_LOW_INR),
      inrHigh: Math.round(eligibleCarbonCoins * CCTS_HIGH_INR)
    }
  };
}
