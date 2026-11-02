import { describe, it, expect } from 'vitest';
import { calculateEquivalencies } from '../lib/impactEquivalencies';

describe('Environmental Impact Equivalencies Calculator', () => {
  it('calculates accurate real-world equivalencies for 12 tons of CO2', () => {
    const equiv = calculateEquivalencies(12);

    // 12 tons / 4.6 ≈ 2.6 cars
    expect(equiv.carsOffRoad).toBe(2.6);
    // 12 tons / 2.07 ≈ 5.8 homes electricity
    expect(equiv.homesElectricity).toBe(5.8);
    // 12 tons / 3.4 ≈ 3.5 flights
    expect(equiv.flightsDelLon).toBe(3.5);
    // 12 tons / 0.06 ≈ 200 tree seedlings
    expect(equiv.treeSeedlings).toBe(200);
    // 12 * 121643 = 1459716 smartphone charges
    expect(equiv.smartphonesCharged).toBe(1459716);
    // 12 / 3.67 ≈ 3.3 acres of forest
    expect(equiv.acresForestPreserved).toBe(3.3);
  });

  it('handles 0 tons gracefully without NaN or infinity', () => {
    const equiv = calculateEquivalencies(0);
    expect(equiv.carsOffRoad).toBe(0);
    expect(equiv.homesElectricity).toBe(0);
    expect(equiv.flightsDelLon).toBe(0);
    expect(equiv.treeSeedlings).toBe(0);
    expect(equiv.smartphonesCharged).toBe(0);
    expect(equiv.acresForestPreserved).toBe(0);
  });

  it('handles negative or invalid input by falling back to zero', () => {
    const equiv1 = calculateEquivalencies(-10);
    expect(equiv1.carsOffRoad).toBe(0);

    const equiv2 = calculateEquivalencies(null);
    expect(equiv2.carsOffRoad).toBe(0);

    const equiv3 = calculateEquivalencies('invalid');
    expect(equiv3.carsOffRoad).toBe(0);
  });
});
