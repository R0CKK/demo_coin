import { describe, it, expect } from 'vitest';
import {
  calculateCarbonSequestration,
  estimateNDVIScore,
  convertToCarbonCoins,
  SPECIES_FACTORS
} from '../lib/carbonEngine';

describe('Carbon Engine Calculations (1 CarbonCoin = 1 tCO2e)', () => {
  it('has valid sequestration absorption factors for major Indian green species', () => {
    expect(SPECIES_FACTORS['neem']).toBeGreaterThan(0.02);
    expect(SPECIES_FACTORS['teak']).toBeGreaterThan(0.03);
    expect(SPECIES_FACTORS['bamboo']).toBeGreaterThan(0.035);
    expect(SPECIES_FACTORS['banyan']).toBeGreaterThan(0.04);
  });

  it('calculates conservative carbon sequestration with 20% uncertainty & 15% buffer', () => {
    const result = calculateCarbonSequestration({
      species: 'neem',
      treeCount: 500,
      landArea: 3.5,
      treeAgeYears: 5
    });

    // Gross = 12.5 * 0.80 * 0.85 = 8.5 tCO2e/yr (1:1 CarbonCoins)
    expect(result.grossCentral).toBeCloseTo(12.5, 2);
    expect(result.co2OffsetTons).toBeCloseTo(8.5, 2);
    expect(result.carbonCoinsEarned).toBeCloseTo(8.5, 2);
  });

  it('adjusts carbon absorption based on tree age factor', () => {
    const youngTree = calculateCarbonSequestration({ species: 'teak', treeCount: 100, treeAgeYears: 2 });
    const matureTree = calculateCarbonSequestration({ species: 'teak', treeCount: 100, treeAgeYears: 8 });
    expect(matureTree.co2OffsetTons).toBeGreaterThan(youngTree.co2OffsetTons);
  });

  it('converts tons of CO2e to CarbonCoins at 1:1 ratio with 0.001 precision', () => {
    expect(convertToCarbonCoins(1)).toBe(1);
    expect(convertToCarbonCoins(6.37)).toBe(6.37);
    expect(convertToCarbonCoins(0)).toBe(0);
  });

  it('generates a realistic NDVI canopy density index for verified vegetation', () => {
    const ndvi = estimateNDVIScore('healthy_canopy');
    expect(ndvi).toBeGreaterThanOrEqual(0.65);
    expect(ndvi).toBeLessThanOrEqual(0.95);
  });
});
