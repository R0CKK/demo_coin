import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  SIMULATION_PRESETS,
  computePolygonAreaHa,
  inferEnvironmentFromLocation,
  simulateMrvPipeline
} from '../lib/mrvModelSimulator';
import MethodologyPlayground from '../components/methodology/MethodologyPlayground';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/methodology'
}));

vi.mock('../components/LandMap', () => ({
  default: ({ onLocationSelect, initialLat, initialLng }) => (
    <div data-testid="mock-live-land-map" data-lat={initialLat} data-lng={initialLng}>
      <button
        type="button"
        onClick={() =>
          onLocationSelect?.({
            lat: 21.9497,
            lng: 88.9004,
            state: 'West Bengal',
            district: 'South 24 Parganas',
            coordinatesString: '21.9497° N, 88.9004° E',
            origin: 'user-search',
            geometry: {
              type: 'Polygon',
              coordinates: [[[88.899, 21.949], [88.901, 21.949], [88.901, 21.951], [88.899, 21.951], [88.899, 21.949]]]
            }
          })
        }
      >
        Mock Jump Sundarbans
      </button>
    </div>
  )
}));

describe('Carbon MRV Model Simulator & Interactive Visualizer (/methodology)', () => {
  it('matches ml-engine skewed CAI peak rates and conservative U90 + 15% buffer math', () => {
    const solo = simulateMrvPipeline(SIMULATION_PRESETS[0].inputs);
    expect(solo.decision).toBe('APPROVED');
    expect(solo.uncertainty.uncertaintyDiscountPct).toBe(40.0);
    expect(solo.waterfall.bufferPoolPct).toBe(15.0);
    expect(solo.waterfall.netCreditableTco2eYr).toBeGreaterThan(0);

    // Check species CAI curve exactness (Bamboo peak at yr 6 = 18.0; < 1yr = 5%)
    const bambooPeak = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, species: 'bamboo', treeAgeYears: 6 });
    expect(bambooPeak.caiCurrentRateHaYr).toBe(18.0);
    const infant = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, species: 'neem', treeAgeYears: 0.5 });
    expect(infant.caiCurrentRateHaYr).toBeCloseTo(11.5 * 0.05, 3);
  });

  it('excludes neighboring factory emissions from parcel credits even at 0.5 km proximity', () => {
    const farPlant = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, neighborFactoryDistanceKm: 14.0 });
    const nearPlant = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, neighborFactoryDistanceKm: 0.5 });
    expect(nearPlant.waterfall.netCreditableTco2eYr).toBe(farPlant.waterfall.netCreditableTco2eYr);
    expect(nearPlant.neighborContext.deductedFromFarmer).toBe(0);
  });

  it('reduces empirical U90% from 40.0% to 23.21% when pooling smallholders into a 25 ha FPO cluster', () => {
    const solo = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, fpoPooled: false, areaHa: 1.42 });
    const pooled = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, fpoPooled: true, fpoClusterHa: 25.0 });
    expect(solo.uncertainty.uncertaintyDiscountPct).toBe(40.0);
    expect(pooled.uncertainty.uncertaintyDiscountPct).toBe(23.21);
    expect(pooled.waterfall.netCreditableTco2eYr).toBeGreaterThan(solo.waterfall.netCreditableTco2eYr);
  });

  it('triggers HARD_BLOCK and zeroes net credits when clearing >= 10% or built-up >= 35%', () => {
    const cleared = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, forestLoss5yrPct: 14 });
    expect(cleared.decision).toBe('BLOCKED');
    expect(cleared.gates.flags).toContain('HARD_BLOCK_RECENT_CLEARING');
    expect(cleared.waterfall.eligibleCarbonCoins).toBe(0);

    const urban = simulateMrvPipeline({ ...SIMULATION_PRESETS[0].inputs, builtUpPct: 40 });
    expect(urban.decision).toBe('BLOCKED');
    expect(urban.gates.flags).toContain('HARD_BLOCK_INDUSTRIAL_OR_BUILTUP');
    expect(urban.waterfall.eligibleCarbonCoins).toBe(0);
  });

  it('renders interactive tabs, presets, and updates live model readout on interaction', () => {
    render(<MethodologyPlayground />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/How CarbonCoin Calculates Credits/i);
    expect(screen.getAllByText(/APPROVED/i).length).toBeGreaterThanOrEqual(1);

    // Switch preset to Deforested / Industrial Exclusion Gate
    const blockedPresetBtn = screen.getByRole('button', { name: /Blocked Plot Gate/i });
    fireEvent.click(blockedPresetBtn);
    expect(screen.getAllByText(/BLOCKED/i).length).toBeGreaterThanOrEqual(1);

    // Switch stage focus tab with accessible aria-selected
    const growthTab = screen.getByRole('tab', { name: /02 · Biological CAI/i });
    fireEvent.click(growthTab);
    expect(growthTab.getAttribute('aria-selected')).toBe('true');
  });

  it('adapts biophysical inputs and geodesic polygon area across Indian environments from live map input', () => {
    const sundarbans = inferEnvironmentFromLocation({
      lat: 21.9497,
      lng: 88.9004,
      state: 'West Bengal',
      district: 'South 24 Parganas'
    });
    expect(sundarbans.inputs.species).toBe('mangrove');
    expect(sundarbans.inputs.mangrovePct).toBeGreaterThan(40);
    expect(sundarbans.environmentName).toMatch(/Sundarbans/i);

    const ambazari = inferEnvironmentFromLocation({
      lat: 21.1312,
      lng: 79.0417,
      name: 'Ambazari Lake, Nagpur'
    });
    const lakeSim = simulateMrvPipeline(ambazari.inputs);
    expect(lakeSim.decision).toBe('BLOCKED');
    expect(lakeSim.gates.flags).toContain('HARD_BLOCK_OPEN_WATERBODY');

    const areaHa = computePolygonAreaHa({
      type: 'Polygon',
      coordinates: [[[78.584, 21.270], [78.586, 21.270], [78.586, 21.272], [78.584, 21.272], [78.584, 21.270]]]
    });
    expect(areaHa).toBeGreaterThan(3.0);
    expect(areaHa).toBeLessThan(6.0);

    render(<MethodologyPlayground />);
    fireEvent.click(screen.getByRole('button', { name: /Sundarbans Mangrove/i }));
    expect(screen.getByText(/LIVE OUTPUT · MANGROVE/i)).toBeDefined();
    expect(screen.getByText(/Sundarbans Estuarine Mangrove Interface/i)).toBeDefined();
  });
});
