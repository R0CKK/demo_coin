/**
 * Converts CO2 offset metric tons into relatable real-world equivalencies.
 * Benchmarks derived from EPA (Environmental Protection Agency) Greenhouse Gas Equivalencies:
 * - 1 passenger car emits ~4.6 metric tons CO2 / year
 * - 1 home's electricity emits ~2.07 metric tons CO2 / year
 * - 1 roundtrip flight (Delhi-London) emits ~3.4 metric tons CO2 / passenger
 * - 1 urban tree seedling grown for 10 years sequesters ~0.06 metric tons CO2
 * - 1 metric ton CO2 = 121,643 smartphone charges
 * - 1 acre of mature forest preserves ~3.67 metric tons CO2 / year
 */

export function calculateEquivalencies(co2Tons) {
  const num = Number(co2Tons);
  if (isNaN(num) || num <= 0) {
    return {
      carsOffRoad: 0,
      homesElectricity: 0,
      flightsDelLon: 0,
      treeSeedlings: 0,
      smartphonesCharged: 0,
      acresForestPreserved: 0,
    };
  }

  return {
    carsOffRoad: Number((num / 4.6).toFixed(1)),
    homesElectricity: Number((num / 2.07).toFixed(1)),
    flightsDelLon: Number((num / 3.4).toFixed(1)),
    treeSeedlings: Math.round(num / 0.06),
    smartphonesCharged: Math.round(num * 121643),
    acresForestPreserved: Number((num / 3.67).toFixed(1)),
  };
}
