'use client';

import { useId, useMemo, useState } from 'react';
import styles from '../../app/methodology/methodology.module.css';
import { api } from '../../lib/api';
import { buildClosedParcelGeoJson } from '../../lib/geojsonHelper';
import {
  ENVIRONMENT_BIOMES,
  SIMULATION_PRESETS,
  computePolygonAreaHa,
  inferEnvironmentFromLocation,
  simulateMrvPipeline
} from '../../lib/mrvModelSimulator';
import { buildSimulatedSpatialGrid } from './ModelMapOverlays';
import LiveMapIntake from './LiveMapIntake';
import BoundaryFirewallViz from './BoundaryFirewallViz';
import GrowthCurveViz from './GrowthCurveViz';
import UncertaintyModelViz from './UncertaintyModelViz';
import WaterfallLedgerViz from './WaterfallLedgerViz';

const STAGE_TABS = [
  { id: 'all', label: 'All 4 Stages' },
  { id: 'boundary', label: '01 · Gates' },
  { id: 'cai', label: '02 · Growth' },
  { id: 'u90', label: '03 · AlphaEarth U₉₀%' },
  { id: 'waterfall', label: '04 · Waterfall' }
];

const GUIDED_TOUR_STEPS = [
  {
    step: 1,
    title: 'Inspect WorldCover & NDVI Telemetry on Katol Orchard',
    caption: 'Flies to Vidarbha drylandagroforestry and paints 10 m canopy + NDVI grid cells over the parcel.',
    biomeId: 'vidarbha_dry',
    overlayMode: 'worldcover',
    stageTab: 'boundary',
    extraInputs: { fpoPooled: false }
  },
  {
    step: 2,
    title: 'Toggle 15 km Boundary Firewall (Neighboring Power Plants Excluded)',
    caption: 'Plots regional industrial emitters outside the dashed boundary wall—confirming 0.000 t deducted from farm credits.',
    biomeId: 'vidarbha_dry',
    overlayMode: 'firewall',
    stageTab: 'boundary',
    extraInputs: { neighborFactoryDistanceKm: 5.5, fpoPooled: false }
  },
  {
    step: 3,
    title: 'Activate 25 ha Village FPO Spatial Pooling (U₉₀% 40% → 23.21%)',
    caption: 'Expands neighboring cooperative plots around the parcel, shrinking AlphaEarth RMSE noise and lifting yield.',
    biomeId: 'vidarbha_dry',
    overlayMode: 'fpo',
    stageTab: 'u90',
    extraInputs: { fpoPooled: true, fpoClusterHa: 25.0 }
  },
  {
    step: 4,
    title: 'Test Hard Eligibility Gate on Industrial / Urban Zone (0.000 Coins)',
    caption: 'Jumps to Koradi Industrial Zone where built-up overlap >= 35% flips the polygon crimson red and blocks minting.',
    biomeId: 'koradi_industrial',
    overlayMode: 'worldcover',
    stageTab: 'waterfall',
    extraInputs: { fpoPooled: false }
  }
];

function SliderField({ label, value, min, max, step, unit, valueText, onChange }) {
  const inputId = useId();
  const progressPct = ((Number(value) - min) / Math.max(0.0001, max - min)) * 100;

  return (
    <div className={styles.controlItem}>
      <div className={styles.controlHeader}>
        <label htmlFor={inputId} className={styles.controlLabel}>
          {label}
        </label>
        <span className={styles.controlVal}>
          {value}
          {unit}
        </span>
      </div>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText || `${value}${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className={styles.nativeRange}
        style={{
          '--control-value': value,
          '--attr-min': min,
          '--attr-max': max,
          '--slider-progress': `${progressPct.toFixed(1)}%`
        }}
      />
    </div>
  );
}

export default function MethodologyPlayground() {
  const speciesId = useId();
  const riceCheckboxId = useId();
  const fpoCheckboxId = useId();

  const [inputs, setInputs] = useState(SIMULATION_PRESETS[0].inputs);
  const [activeStage, setActiveStage] = useState('all');
  const [activeBiomeId, setActiveBiomeId] = useState(ENVIRONMENT_BIOMES[0].id);
  const [environmentName, setEnvironmentName] = useState(ENVIRONMENT_BIOMES[0].environmentName);
  const [adaptationNote, setAdaptationNote] = useState(ENVIRONMENT_BIOMES[0].adaptationNote);
  const [overlayMode, setOverlayMode] = useState('worldcover');
  const [telemetrySourceMode, setTelemetrySourceMode] = useState('sandbox');
  const [isLiveScanning, setIsLiveScanning] = useState(false);
  const [liveScanError, setLiveScanError] = useState('');
  const [liveScanPayload, setLiveScanPayload] = useState(null);
  const [tourStepIdx, setTourStepIdx] = useState(null);

  const [mapLocation, setMapLocation] = useState({
    lat: ENVIRONMENT_BIOMES[0].lat,
    lng: ENVIRONMENT_BIOMES[0].lng,
    coordinatesString: '21.3413° N, 78.5169° E'
  });
  const [polygonGeometry, setPolygonGeometry] = useState(() =>
    buildClosedParcelGeoJson(ENVIRONMENT_BIOMES[0].lat, ENVIRONMENT_BIOMES[0].lng, 3.5)
  );

  const sim = useMemo(() => simulateMrvPipeline(inputs), [inputs]);

  // In Live Satellite Mode, prefer real returned decision & spatial grid when no slider edited since scan
  const activeDecision =
    telemetrySourceMode === 'live' && liveScanPayload ? liveScanPayload.decision : sim.decision;
  const activeFlags =
    telemetrySourceMode === 'live' && liveScanPayload ? liveScanPayload.flags || [] : sim.gates.flags;

  const spatialCells = useMemo(() => {
    if (telemetrySourceMode === 'live' && liveScanPayload?.spatialPreview?.length) {
      return liveScanPayload.spatialPreview.map((cell) => ({
        ...cell,
        clearingLost: inputs.forestLoss5yrPct >= 10
      }));
    }
    const geom =
      polygonGeometry ||
      buildClosedParcelGeoJson(mapLocation.lat, mapLocation.lng, Number((inputs.areaHa / 0.404686).toFixed(2)));
    return buildSimulatedSpatialGrid(geom, inputs, inputs.forestLoss5yrPct);
  }, [telemetrySourceMode, liveScanPayload, polygonGeometry, mapLocation, inputs]);

  const nearbyEmitters = useMemo(() => {
    if (telemetrySourceMode === 'live' && liveScanPayload?.areaContext?.nearbyEmitters) {
      return liveScanPayload.areaContext.nearbyEmitters;
    }
    return [];
  }, [telemetrySourceMode, liveScanPayload]);

  const applyBiome = (biome, extraOverrides = {}) => {
    setActiveBiomeId(biome.id);
    setEnvironmentName(biome.environmentName);
    setAdaptationNote(biome.adaptationNote);
    setTelemetrySourceMode('sandbox');
    setLiveScanPayload(null);
    setLiveScanError('');
    setInputs((prev) => ({
      ...prev,
      ...biome.overrides,
      ...extraOverrides
    }));
    const acres = Number(((inputs.areaHa || 1.42) / 0.404686).toFixed(2));
    setPolygonGeometry(buildClosedParcelGeoJson(biome.lat, biome.lng, acres));
    setMapLocation({
      lat: biome.lat,
      lng: biome.lng,
      coordinatesString: `${Math.abs(biome.lat).toFixed(4)}° N, ${Math.abs(biome.lng).toFixed(4)}° E`
    });
  };

  const applyTourStep = (idx) => {
    const step = GUIDED_TOUR_STEPS[idx];
    if (!step) {
      setTourStepIdx(null);
      return;
    }
    setTourStepIdx(idx);
    const biome = ENVIRONMENT_BIOMES.find((b) => b.id === step.biomeId) || ENVIRONMENT_BIOMES[0];
    applyBiome(biome, step.extraInputs);
    setOverlayMode(step.overlayMode);
    setActiveStage(step.stageTab);
  };

  const handleMapLocationChange = (loc) => {
    if (!loc) return;
    if (loc.geometry) setPolygonGeometry(loc.geometry);
    if (!loc.origin || loc.origin === 'init') return;

    setTelemetrySourceMode('sandbox');
    setLiveScanPayload(null);
    setLiveScanError('');
    setMapLocation({
      lat: loc.lat,
      lng: loc.lng,
      coordinatesString: loc.coordinatesString
    });

    if (loc.origin === 'user-vertex') {
      const draggedHa = computePolygonAreaHa(loc.geometry);
      if (draggedHa) {
        setInputs((prev) => ({ ...prev, areaHa: Math.max(0.5, Math.min(25, draggedHa)) }));
      }
      return;
    }

    const adapted = inferEnvironmentFromLocation(loc, inputs);
    setActiveBiomeId(adapted.biomeId);
    setEnvironmentName(adapted.environmentName);
    setAdaptationNote(adapted.adaptationNote);
    setInputs(adapted.inputs);
  };

  const updateField = (field, val) => {
    setTelemetrySourceMode('sandbox');
    setLiveScanPayload(null);
    setInputs((prev) => ({ ...prev, [field]: val }));
  };

  const handleRunLiveSatelliteScan = async () => {
    setIsLiveScanning(true);
    setLiveScanError('');
    try {
      const acres = Number((Number(inputs.areaHa || 1.42) / 0.404686).toFixed(2));
      const geom = polygonGeometry || buildClosedParcelGeoJson(mapLocation.lat, mapLocation.lng, acres);
      const result = await api.analyzeDemoParcel({
        species: inputs.species,
        treeCount: Math.round((inputs.areaHa || 1.42) * 350),
        treeAgeYears: inputs.treeAgeYears,
        landArea: acres,
        hasRicePaddy: Boolean(inputs.hasRicePaddy),
        hasFarmPond: inputs.waterPct >= 5,
        provider: 'auto',
        geometry: geom
      });

      setLiveScanPayload(result);
      setTelemetrySourceMode('live');
      const lc = result.landCover || {};
      const veg = result.vegetationEvidence || {};
      setInputs((prev) => ({
        ...prev,
        areaHa: Number(result.parcelAreaHa || prev.areaHa),
        treeCoverPct: Number(lc.treeCoverPct ?? prev.treeCoverPct),
        mangrovePct: Number(lc.mangrovePct ?? prev.mangrovePct),
        croplandPct: Number(lc.croplandPct ?? prev.croplandPct),
        waterPct: Number(lc.waterPct ?? prev.waterPct),
        builtUpPct: Number(lc.builtUpPct ?? prev.builtUpPct),
        ndviMean12m: Number(veg.ndviMean12m ?? prev.ndviMean12m),
        ndviSeasonalityAmp: Number(veg.ndviSeasonalityAmp ?? prev.ndviSeasonalityAmp),
        forestLoss5yrPct: Number(veg.recentForestLossPct5yr ?? 0)
      }));
      setEnvironmentName(`Live ${result.providerUsed === 'gee' ? 'Google Earth Engine' : 'Planetary Computer'} Scan`);
      setAdaptationNote(
        `Populated from ${(result.dataSources || []).slice(0, 3).join(', ')} (${result.spatialPreview?.length || 0} sampled sub-cells).`
      );
      if (result.spatialPreview?.length) {
        setOverlayMode('worldcover');
      }
    } catch (err) {
      setLiveScanError(err.message || 'Live satellite engine unavailable; staying in 0ms Instant Sandbox.');
    } finally {
      setIsLiveScanning(false);
    }
  };

  return (
    <div className={styles.labRoot}>
      <div className={styles.labInner}>
        <header className={styles.labHeroCompact}>
          <div>
            <p className={styles.kicker}>GEOSPATIAL MRV PLAYGROUND · MAP-FIRST PIPELINE INSPECTOR</p>
            <h1 className={styles.labTitle}>How CarbonCoin Calculates Credits</h1>
          </div>

          <div className={styles.tourBar} role="region" aria-label="Guided 4-step demo walkthrough">
            {tourStepIdx === null ? (
              <button type="button" className={styles.tourStartBtn} onClick={() => applyTourStep(0)}>
                Start 4-Step Guided Tour →
              </button>
            ) : (
              <div className={styles.tourActivePill}>
                <div className={styles.tourCopy}>
                  <strong>
                    Tour {tourStepIdx + 1}/4: {GUIDED_TOUR_STEPS[tourStepIdx].title}
                  </strong>
                  <span>{GUIDED_TOUR_STEPS[tourStepIdx].caption}</span>
                </div>
                <div className={styles.tourNavBtns}>
                  <button
                    type="button"
                    disabled={tourStepIdx === 0}
                    onClick={() => applyTourStep(tourStepIdx - 1)}
                    className={styles.tourStepBtn}
                  >
                    Prev
                  </button>
                  {tourStepIdx < GUIDED_TOUR_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => applyTourStep(tourStepIdx + 1)}
                      className={styles.tourStepBtnPrimary}
                    >
                      Next →
                    </button>
                  ) : (
                    <button type="button" onClick={() => setTourStepIdx(null)} className={styles.tourStepBtnPrimary}>
                      Finish Tour
                    </button>
                  )}
                  <button type="button" onClick={() => setTourStepIdx(null)} className={styles.tourExitBtn}>
                    Exit
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Unified 6-Scenario Bar (Replaces 3 competing preset strips) */}
        <div className={styles.unifiedScenarioBar} role="group" aria-label="Unified ecosystem scenarios">
          {ENVIRONMENT_BIOMES.map((biome) => (
            <button
              key={biome.id}
              type="button"
              aria-pressed={activeBiomeId === biome.id}
              onClick={() => {
                setTourStepIdx(null);
                applyBiome(biome);
              }}
              className={`${styles.biomeBtn} ${activeBiomeId === biome.id ? styles.biomeBtnActive : ''}`}
            >
              {biome.label}
            </button>
          ))}
        </div>

        {/* Map-First Split-Screen Workspace: Left 58% Sticky Map | Right 42% Model Inspector */}
        <div className={styles.splitWorkspace}>
          <div className={styles.leftStickyMapCol}>
            <LiveMapIntake
              mapLocation={mapLocation}
              environmentName={environmentName}
              adaptationNote={adaptationNote}
              polygonGeometry={polygonGeometry}
              areaHa={inputs.areaHa}
              decision={activeDecision}
              decisionFlags={activeFlags}
              overlayMode={overlayMode}
              onChangeOverlayMode={setOverlayMode}
              telemetrySourceMode={telemetrySourceMode}
              onChangeTelemetryMode={(mode) => {
                if (mode === 'live' && !liveScanPayload) {
                  handleRunLiveSatelliteScan();
                } else {
                  setTelemetrySourceMode(mode);
                }
              }}
              onRunLiveScan={handleRunLiveSatelliteScan}
              isLiveScanning={isLiveScanning}
              liveScanError={liveScanError}
              spatialCells={spatialCells}
              nearbyEmitters={nearbyEmitters}
              neighborFactoryDistanceKm={inputs.neighborFactoryDistanceKm}
              fpoPooled={Boolean(inputs.fpoPooled)}
              fpoClusterHa={inputs.fpoClusterHa || 25.0}
              forestLoss5yrPct={inputs.forestLoss5yrPct}
              onMapLocationChange={handleMapLocationChange}
            />
          </div>

          <div className={styles.rightInspectorCol}>
            {/* Pinned Live Output Summary Strip */}
            <div className={styles.liveSummaryTile} role="status" aria-live="polite">
              <div>
                <span className={styles.tileKicker}>
                  LIVE OUTPUT · {inputs.species.toUpperCase()} · {telemetrySourceMode === 'live' ? 'SATELLITE VERIFIED' : 'SANDBOX'}
                </span>
                <strong className={styles.tileBigNumber}>
                  {sim.waterfall.eligibleCarbonCoins.toFixed(3)} <span>CarbonCoins/yr</span>
                </strong>
              </div>
              <div className={styles.tileMetaCol}>
                <span
                  className={`${styles.decisionPill} ${
                    activeDecision === 'APPROVED'
                      ? styles.pillApproved
                      : activeDecision === 'MANUAL_REVIEW'
                      ? styles.pillReview
                      : styles.pillBlocked
                  }`}
                >
                  {activeDecision}
                </span>
                <span className={styles.tileSub}>
                  U₉₀%: {sim.uncertainty.uncertaintyDiscountPct.toFixed(2)}% · ₹
                  {sim.waterfall.inrLow.toLocaleString('en-IN')}–₹{sim.waterfall.inrHigh.toLocaleString('en-IN')}/yr
                </span>
              </div>
            </div>

            {/* Compact Stage Filter Tabs */}
            <div className={styles.tabRowWrapper}>
              <div className={styles.tabList} role="tablist" aria-label="Model pipeline stage filter">
                {STAGE_TABS.map((tab) => {
                  const selected = activeStage === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`${styles.tabButton} ${selected ? styles.tabActive : ''}`}
                      onClick={() => setActiveStage(tab.id)}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Biophysical Controls Card */}
            <section className={styles.compactControlsCard} aria-label="Parcel telemetry simulation controls">
              <div className={styles.controlsGridTwoCol}>
                <div className={styles.controlItem}>
                  <label htmlFor={speciesId} className={styles.controlLabel}>
                    Dominant Species
                  </label>
                  <select
                    id={speciesId}
                    value={inputs.species}
                    onChange={(e) => updateField('species', e.target.value)}
                    className={styles.selectControl}
                  >
                    <option value="neem">Neem (peak 11.5 t/ha/yr)</option>
                    <option value="teak">Teak (peak 15.0 t/ha/yr)</option>
                    <option value="bamboo">Bamboo (peak 18.0 t/ha/yr)</option>
                    <option value="mangrove">Mangrove (peak 16.5 t/ha/yr)</option>
                    <option value="banyan">Banyan (peak 14.0 t/ha/yr)</option>
                    <option value="mango">Mango (peak 9.5 t/ha/yr)</option>
                  </select>
                </div>

                <SliderField
                  label="Stand Age"
                  value={inputs.treeAgeYears}
                  min={0.5}
                  max={30}
                  step={0.5}
                  unit=" yrs"
                  onChange={(v) => updateField('treeAgeYears', v)}
                />

                <SliderField
                  label="Woody Canopy"
                  value={inputs.treeCoverPct}
                  min={5}
                  max={95}
                  step={1}
                  unit="%"
                  onChange={(v) => updateField('treeCoverPct', v)}
                />

                <SliderField
                  label="Sentinel-2 12m NDVI"
                  value={inputs.ndviMean12m}
                  min={0.15}
                  max={0.9}
                  step={0.01}
                  unit=""
                  onChange={(v) => updateField('ndviMean12m', v)}
                />

                <SliderField
                  label="Built-Up / Urban"
                  value={inputs.builtUpPct}
                  min={0}
                  max={60}
                  step={1}
                  unit="%"
                  onChange={(v) => updateField('builtUpPct', v)}
                />

                <SliderField
                  label="5-Yr Clearing Loss"
                  value={inputs.forestLoss5yrPct}
                  min={0}
                  max={25}
                  step={1}
                  unit="%"
                  onChange={(v) => updateField('forestLoss5yrPct', v)}
                />

                <SliderField
                  label="Open Water Surface"
                  value={inputs.waterPct}
                  min={0}
                  max={75}
                  step={1}
                  unit="%"
                  onChange={(v) => updateField('waterPct', v)}
                />

                <SliderField
                  label="Neighbor Factory Dist."
                  value={inputs.neighborFactoryDistanceKm}
                  min={0.5}
                  max={15}
                  step={0.5}
                  unit=" km"
                  onChange={(v) => updateField('neighborFactoryDistanceKm', v)}
                />
              </div>

              <div className={styles.controlsToggleStrip}>
                <div className={styles.toggleRow}>
                  <input
                    id={fpoCheckboxId}
                    type="checkbox"
                    checked={Boolean(inputs.fpoPooled)}
                    onChange={(e) => {
                      updateField('fpoPooled', e.target.checked);
                      if (e.target.checked) setOverlayMode('fpo');
                    }}
                  />
                  <label htmlFor={fpoCheckboxId}>Pool into 25 ha FPO Block (U₉₀% 40% → 23.21%)</label>
                </div>

                <div className={styles.toggleRow}>
                  <input
                    id={riceCheckboxId}
                    type="checkbox"
                    checked={Boolean(inputs.hasRicePaddy)}
                    onChange={(e) => updateField('hasRicePaddy', e.target.checked)}
                  />
                  <label htmlFor={riceCheckboxId}>Seasonal Rice Paddy (-4.2 tCO₂e/ha/yr CH₄)</label>
                </div>
              </div>
            </section>

            {/* Synchronized Pipeline Stages */}
            <div className={styles.stagesColumn}>
              {(activeStage === 'all' || activeStage === 'boundary') && (
                <BoundaryFirewallViz inputs={inputs} sim={sim} />
              )}
              {(activeStage === 'all' || activeStage === 'cai') && (
                <GrowthCurveViz inputs={inputs} sim={sim} />
              )}
              {(activeStage === 'all' || activeStage === 'u90') && (
                <UncertaintyModelViz inputs={inputs} sim={sim} />
              )}
              {(activeStage === 'all' || activeStage === 'waterfall') && (
                <WaterfallLedgerViz
                  inputs={inputs}
                  sim={sim}
                  mapLocation={mapLocation}
                  polygonGeometry={polygonGeometry}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
