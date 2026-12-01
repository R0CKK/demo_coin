/**
 * Carbon Calculation Engine (Offline Preview / Client Helper)
 * Aligned with 1 CarbonCoin = 1 metric ton CO2e (tCO2e) and conservative discounting.
 * Official issuance is always computed server-side from satellite evidence.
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

export const UNCERTAINTY_DISCOUNT_PCT = 20.0;
export const BUFFER_POOL_PCT = 15.0;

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
  const matchedKey = Object.keys(SPECIES_FACTORS).find((k) => normSpecies.includes(k)) || 'default';
  const absorptionRate = SPECIES_FACTORS[matchedKey];

  const count = Number(treeCount) || 0;
  const ageFactor = Math.min(Math.max((Number(treeAgeYears) || 5) / 5, 0.8), 1.5);

  const grossCentral = Number((count * absorptionRate * ageFactor).toFixed(3));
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
