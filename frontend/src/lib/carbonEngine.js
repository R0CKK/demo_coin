/**
 * Carbon Calculation Engine (Offline Preview / Client Helper)
 * Aligned with 1 CarbonCoin = 1 metric ton CO2e (tCO2e), skewed biological CAI curves,
 * and conservative discounting. Official issuance is always computed server-side from satellite evidence.
 */

export const SPECIES_FACTORS = {
  neem: 0.025,
  teak: 0.035,
  bamboo: 0.040,
  banyan: 0.050,
  mango: 0.022,
  peepal: 0.048,
  default: 0.028
};

export const SPECIES_CAI_PARAMS = {
  neem: { peakTco2HaYr: 11.5, peakAge: 12.0 },
  teak: { peakTco2HaYr: 15.0, peakAge: 14.0 },
  bamboo: { peakTco2HaYr: 18.0, peakAge: 6.0 },
  banyan: { peakTco2HaYr: 14.0, peakAge: 18.0 },
  mango: { peakTco2HaYr: 9.5, peakAge: 11.0 },
  mangrove: { peakTco2HaYr: 16.5, peakAge: 15.0 },
  default: { peakTco2HaYr: 10.5, peakAge: 12.0 }
};

export const UNCERTAINTY_DISCOUNT_PCT = 20.0;
export const BUFFER_POOL_PCT = 15.0;
const ACRES_TO_HA = 0.404686;

export function annualRateTco2PerHa(species = 'default', ageYears = 5) {
  const norm = (species || '').toLowerCase();
  const matchedKey = Object.keys(SPECIES_CAI_PARAMS).find((k) => norm.includes(k)) || 'default';
  const params = SPECIES_CAI_PARAMS[matchedKey];
  const age = Math.max(0, Number(ageYears) || 0);
  if (age < 1.0) {
    return Number((params.peakTco2HaYr * 0.05).toFixed(3));
  }
  const ratio = age / params.peakAge;
  const multiplier = Math.max(0.1, Math.min(1.0, (ratio ** 1.6) * Math.exp(1.6 * (1.0 - ratio))));
  return Number((params.peakTco2HaYr * multiplier).toFixed(3));
}

/**
 * Computes conservative offline preview sequestration (tCO2e/yr) and CarbonCoins (1:1).
 */
export function calculateCarbonSequestration({
  species = 'default',
  treeCount = 100,
  landArea = 1,
  treeAgeYears = 5
}) {
  const normSpecies = (species || '').toLowerCase();
  const matchedKey = Object.keys(SPECIES_CAI_PARAMS).find((k) => normSpecies.includes(k)) || 'default';

  const count = Number(treeCount) || 0;
  const areaHa = Math.max(0.05, (Number(landArea) || 1) * ACRES_TO_HA);
  // Offline preview assumes conservative ~70% canopy cover and healthy NDVI scalar 0.95
  const rateHa = annualRateTco2PerHa(species, treeAgeYears);
  const grossCentral = Number((areaHa * 0.7 * rateHa * 0.95).toFixed(3));
  const afterUncertainty = grossCentral * (1 - UNCERTAINTY_DISCOUNT_PCT / 100);
  const co2OffsetTons = Number((afterUncertainty * (1 - BUFFER_POOL_PCT / 100)).toFixed(3));
  const carbonCoinsEarned = convertToCarbonCoins(co2OffsetTons);

  return {
    species: matchedKey,
    treeCount: count,
    landArea: Number(landArea) || 1,
    treeAgeYears: Number(treeAgeYears) || 5,
    grossCentral,
    co2OffsetTons,
    carbonCoinsEarned
  };
}

/**
 * 1 CarbonCoin = 1 metric ton CO2e (tCO2e), stored to 0.001 precision.
 */
export function convertToCarbonCoins(co2Tons) {
  const tons = Number(co2Tons) || 0;
  return Number(Math.max(0, tons).toFixed(3));
}

export function estimateNDVIScore(vegetationStatus = 'healthy_canopy') {
  if (vegetationStatus === 'sparse') {
    return Number((0.35 + Math.random() * 0.15).toFixed(2));
  }
  return Number((0.72 + (Math.random() * 0.14 - 0.07)).toFixed(2));
}
