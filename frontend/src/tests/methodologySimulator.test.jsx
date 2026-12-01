import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  SIMULATION_PRESETS,
  computePolygonAreaHa,
  inferEnvironmentFromLocation,
  simulateMrvPipeline
} from '../lib/mrvModelSimulator';
import {
  buildBoundaryFirewallData,
  buildFpoPoolingMosaic,
  buildSimulatedSpatialGrid
} from '../components/methodology/ModelMapOverlays';
import { api } from '../lib/api';
import MethodologyPlayground from '../components/methodology/MethodologyPlayground';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/methodology'
}));

vi.mock('../components/LandMap', () => ({
  default: ({ onLocationSelect, initialLat, initialLng, decision, overlayMode, spatialCells, fpoPooled }) => (
    <div
      data-testid="mock-live-land-map"
      data-lat={initialLat}
      data-lng={initialLng}
      data-decision={decision}
      data-overlay={overlayMode}
      data-cells={spatialCells?.length || 0}
      data-fpo={String(Boolean(fpoPooled))}
    >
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

describe('Carbon MRV Model Simulator & Split-Screen Playground (/methodology)', () => {
  beforeEach(() => {
    pushMock.mockReset();
    sessionStorage.clear();
  });

  it('matches ml-engine skewed CAI peak rates and conservative U90 + 15% buffer math', () => {
    const solo = simulateMrvPipeline(SIMULATION_PRESETS[0].inputs);
    expect(solo.decision).toBe('APPROVED');
    expect(solo.uncertainty.uncertaintyDiscountPct).toBe(40.0);
    expect(solo.waterfall.bufferPoolPct).toBe(15.0);
    expect(solo.waterfall.netCreditableTco2eYr).toBeGreaterThan(0);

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

  it('builds ModelMapOverlays grids, FPO mosaic polygons, and Boundary Firewall geometry cleanly', () => {
    const poly = {
      type: 'Polygon',
      coordinates: [[[78.515, 21.340], [78.518, 21.340], [78.518, 21.343], [78.515, 21.343], [78.515, 21.340]]]
    };
    const cells = buildSimulatedSpatialGrid(poly, SIMULATION_PRESETS[0].inputs, 15);
    expect(cells.length).toBeGreaterThan(10);
    expect(cells.some((c) => c.clearingLost)).toBe(true);

    const mosaic = buildFpoPoolingMosaic(poly, 25.0);
    expect(mosaic.length).toBe(7);

    const fw = buildBoundaryFirewallData({
      lat: 21.3413,
      lng: 78.5169,
      geometry: poly,
      nearbyEmitters: [{ name: 'Koradi TPS', sector: 'power', distanceKm: 11.2, latitude: 21.2489, longitude: 79.0989 }]
    });
    expect(fw.emitters[0].lat).toBe(21.2489);
    expect(fw.connectorLine).toHaveLength(2);
  });

  it('supports unified scenarios, guided 4-step tour, live satellite scan mode, and handoff to /property-verification', async () => {
    const demoSpy = vi.spyOn(api, 'analyzeDemoParcel').mockResolvedValue({
      decision: 'APPROVED',
      flags: [],
      providerUsed: 'gee',
      parcelAreaHa: 1.42,
      landCover: { treeCoverPct: 72, croplandPct: 12, grassShrubPct: 10, mangrovePct: 0, waterPct: 2, builtUpPct: 4, bareSoilPct: 0 },
      vegetationEvidence: { ndviMean12m: 0.78, ndviSeasonalityAmp: 0.21, recentForestLossPct5yr: 0 },
      spatialPreview: [{ geometry: { type: 'Polygon', coordinates: [[[78.516, 21.341], [78.517, 21.341], [78.517, 21.342], [78.516, 21.342], [78.516, 21.341]]] }, wcClass: 10, ndvi: 0.78, canopyHeightM: 9.2 }],
      areaContext: { nearbyEmitters: [{ name: 'Koradi TPS', sector: 'power', distanceKm: 11.2, latitude: 21.2489, longitude: 79.0989 }], viirsThermalAnomalies12m: 0, osmIndustrialOverlapPct: 0 },
      dataSources: ['ESA/WorldCover/v200']
    });

    render(<MethodologyPlayground />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/How CarbonCoin Calculates Credits/i);

    // Guided tour: start -> advance to step 3 (FPO pooling)
    fireEvent.click(screen.getByRole('button', { name: /Start 4-Step Guided Tour/i }));
    expect(screen.getByText(/Tour 1\/4:/i)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText(/Tour 3\/4:/i)).toBeDefined();
    expect(screen.getAllByText(/23\.21%/i).length).toBeGreaterThanOrEqual(2);
    const mapNode = await screen.findByTestId('mock-live-land-map');
    expect(mapNode.getAttribute('data-fpo')).toBe('true');

    // Jump to Koradi Industrial Zone -> polygon status flips BLOCKED
    fireEvent.click(screen.getByRole('button', { name: /Koradi Industrial Zone/i }));
    expect(screen.getAllByText(/BLOCKED/i).length).toBeGreaterThanOrEqual(1);

    // Run real satellite scan against public /api/demo/analyze-parcel
    fireEvent.click(screen.getByRole('button', { name: /Run Real Satellite Telemetry on This Polygon/i }));
    await waitFor(() => {
      expect(demoSpy).toHaveBeenCalled();
      expect(screen.getByText(/Live Google Earth Engine Scan/i)).toBeDefined();
    });

    // Switch to Stage 04 tab and verify handoff carries current geometry + species into sessionStorage
    fireEvent.click(screen.getByRole('tab', { name: /04 · Waterfall/i }));
    fireEvent.click(screen.getByRole('button', { name: /Take This Polygon to Live Verification/i }));
    expect(pushMock).toHaveBeenCalledWith('/property-verification');
    const saved = JSON.parse(sessionStorage.getItem('carboncoin_methodology_handoff'));
    expect(saved.species).toBeDefined();
    expect(saved.geometry.type).toBe('Polygon');

    // Environment inference unit test
    const ambazari = inferEnvironmentFromLocation({ lat: 21.1312, lng: 79.0417, name: 'Ambazari Lake' });
    expect(simulateMrvPipeline(ambazari.inputs).gates.flags).toContain('HARD_BLOCK_OPEN_WATERBODY');
    expect(computePolygonAreaHa(saved.geometry)).toBeGreaterThan(0);
  });
});
