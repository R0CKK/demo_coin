'use client';

import { useId, useMemo, useState } from 'react';
import styles from '../../app/methodology/methodology.module.css';
import {
  ENVIRONMENT_BIOMES,
  SIMULATION_PRESETS,
  computePolygonAreaHa,
  inferEnvironmentFromLocation,
  simulateMrvPipeline
} from '../../lib/mrvModelSimulator';
import LiveMapIntake from './LiveMapIntake';
import BoundaryFirewallViz from './BoundaryFirewallViz';
import GrowthCurveViz from './GrowthCurveViz';
import UncertaintyModelViz from './UncertaintyModelViz';
import WaterfallLedgerViz from './WaterfallLedgerViz';

const STAGE_TABS = [
  { id: 'all', label: 'All 4 Stages' },
  { id: 'boundary', label: '01 · Boundary & Gates' },
  { id: 'cai', label: '02 · Biological CAI' },
  { id: 'u90', label: '03 · AlphaEarth U₉₀%' },
  { id: 'waterfall', label: '04 · Net Waterfall' }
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
  const [activePresetId, setActivePresetId] = useState(SIMULATION_PRESETS[0].id);
  const [inputs, setInputs] = useState(SIMULATION_PRESETS[0].inputs);
  const [activeStage, setActiveStage] = useState('all');
  const [activeBiomeId, setActiveBiomeId] = useState(ENVIRONMENT_BIOMES[0].id);
  const [environmentName, setEnvironmentName] = useState(ENVIRONMENT_BIOMES[0].environmentName);
  const [adaptationNote, setAdaptationNote] = useState(ENVIRONMENT_BIOMES[0].adaptationNote);
  const [mapLocation, setMapLocation] = useState({
    lat: SIMULATION_PRESETS[0].lat,
    lng: SIMULATION_PRESETS[0].lng,
    coordinatesString: '21.3413° N, 78.5169° E'
  });
  const [polygonGeometry, setPolygonGeometry] = useState(null);

  const sim = useMemo(() => simulateMrvPipeline(inputs), [inputs]);

  const applyPreset = (preset) => {
    setActivePresetId(preset.id);
    setInputs({ ...preset.inputs });
    setEnvironmentName(preset.environmentName || 'Custom Parcel');
    setAdaptationNote('Synced preset coordinates and satellite strata into the live pipeline.');
    setMapLocation({
      lat: preset.lat,
      lng: preset.lng,
      coordinatesString: `${Math.abs(preset.lat).toFixed(4)}° N, ${Math.abs(preset.lng).toFixed(4)}° E`
    });
  };

  const applyBiome = (biome) => {
    setActivePresetId('custom');
    setActiveBiomeId(biome.id);
    setEnvironmentName(biome.environmentName);
    setAdaptationNote(biome.adaptationNote);
    setInputs((prev) => ({ ...prev, ...biome.overrides }));
    setMapLocation({
      lat: biome.lat,
      lng: biome.lng,
      coordinatesString: `${Math.abs(biome.lat).toFixed(4)}° N, ${Math.abs(biome.lng).toFixed(4)}° E`
    });
  };

  const handleMapLocationChange = (loc) => {
    if (!loc) return;
    if (loc.geometry) setPolygonGeometry(loc.geometry);
    if (!loc.origin || loc.origin === 'init') return;

    setMapLocation({
      lat: loc.lat,
      lng: loc.lng,
      coordinatesString: loc.coordinatesString
    });

    if (loc.origin === 'user-vertex') {
      const draggedHa = computePolygonAreaHa(loc.geometry);
      if (draggedHa) {
        setActivePresetId('custom');
        setInputs((prev) => ({ ...prev, areaHa: Math.max(0.5, Math.min(25, draggedHa)) }));
      }
      return;
    }

    const adapted = inferEnvironmentFromLocation(loc, inputs);
    setActivePresetId('custom');
    setActiveBiomeId(adapted.biomeId);
    setEnvironmentName(adapted.environmentName);
    setAdaptationNote(adapted.adaptationNote);
    setInputs(adapted.inputs);
  };

  const updateField = (field, val) => {
    setActivePresetId('custom');
    setInputs((prev) => ({ ...prev, [field]: val }));
  };

  return (
    <div className={styles.labRoot}>
      <div className={styles.labInner}>
        <header className={styles.labHero}>
          <div>
            <p className={styles.kicker}>INTERACTIVE MRV MODEL SANDBOX · LIVE PIPELINE SIMULATOR</p>
            <h1 className={styles.labTitle}>How CarbonCoin Calculates Credits</h1>
            <p className={styles.labLead}>
              Inspect the inner workings of our satellite verification engine (<code>gates.py</code> →{' '}
              <code>growth_curves.py</code> → AlphaEarth <code>U₉₀%</code> → <code>carbon_math.py</code>). Adjust
              biophysical parameters on the left and observe every boundary gate, growth curve, uncertainty
              distribution, and net ledger deduction react live.
            </p>
          </div>

          <div className={styles.liveSummaryTile} role="status" aria-live="polite">
            <span className={styles.tileKicker}>LIVE OUTPUT · {inputs.species.toUpperCase()}</span>
            <strong className={styles.tileBigNumber}>
              {sim.waterfall.eligibleCarbonCoins.toFixed(3)} <span>CarbonCoins/yr</span>
            </strong>
            <div className={styles.tileMetaRow}>
              <span
                className={`${styles.decisionPill} ${
                  sim.decision === 'APPROVED'
                    ? styles.pillApproved
                    : sim.decision === 'MANUAL_REVIEW'
                    ? styles.pillReview
                    : styles.pillBlocked
                }`}
              >
                {sim.decision}
              </span>
              <span className={styles.tileSub}>U₉₀%: {sim.uncertainty.uncertaintyDiscountPct.toFixed(2)}%</span>
            </div>
          </div>
        </header>

        <LiveMapIntake
          mapLocation={mapLocation}
          activeBiomeId={activeBiomeId}
          environmentName={environmentName}
          adaptationNote={adaptationNote}
          polygonGeometry={polygonGeometry}
          areaHa={inputs.areaHa}
          onSelectBiome={applyBiome}
          onMapLocationChange={handleMapLocationChange}
        />

        {/* Stage View Filter Tabs */}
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

        <div className={styles.workspaceGrid}>
          {/* Left Sticky Parameter Controls */}
          <aside className={styles.controlRail} aria-label="Parcel telemetry simulation controls">
            <div className={styles.railSection}>
              <h2 className={styles.railHeading}>Scenario Presets</h2>
              <div className={styles.presetGrid} role="group" aria-label="Parcel scenario presets">
                {SIMULATION_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={activePresetId === p.id}
                    onClick={() => applyPreset(p)}
                    className={`${styles.presetBtn} ${activePresetId === p.id ? styles.presetBtnActive : ''}`}
                  >
                    <strong>{p.label}</strong>
                    <span>{p.summary}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.railSection}>
              <h2 className={styles.railHeading}>Biophysical &amp; Spectral Parameters</h2>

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
                  <option value="neem">Neem (peak 11.5 t/ha/yr @ yr 12)</option>
                  <option value="teak">Teak (peak 15.0 t/ha/yr @ yr 14)</option>
                  <option value="bamboo">Bamboo (peak 18.0 t/ha/yr @ yr 6)</option>
                  <option value="mangrove">Mangrove (peak 16.5 t/ha/yr @ yr 15)</option>
                  <option value="banyan">Banyan (peak 14.0 t/ha/yr @ yr 18)</option>
                  <option value="mango">Mango (peak 9.5 t/ha/yr @ yr 11)</option>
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
                label="Woody Canopy Cover"
                value={inputs.treeCoverPct}
                min={5}
                max={95}
                step={1}
                unit="%"
                onChange={(v) => updateField('treeCoverPct', v)}
              />

              <SliderField
                label="Sentinel-2 12m Mean NDVI"
                value={inputs.ndviMean12m}
                min={0.15}
                max={0.9}
                step={0.01}
                unit=""
                onChange={(v) => updateField('ndviMean12m', v)}
              />

              <SliderField
                label="Parcel Area"
                value={inputs.areaHa}
                min={0.5}
                max={10}
                step={0.1}
                unit=" ha"
                onChange={(v) => updateField('areaHa', v)}
              />

              <SliderField
                label="Built-Up / Urban Overlap"
                value={inputs.builtUpPct}
                min={0}
                max={60}
                step={1}
                unit="%"
                onChange={(v) => updateField('builtUpPct', v)}
              />

              <SliderField
                label="5-Yr Forest Clearing Loss"
                value={inputs.forestLoss5yrPct}
                min={0}
                max={25}
                step={1}
                unit="%"
                onChange={(v) => updateField('forestLoss5yrPct', v)}
              />

              <SliderField
                label="Neighboring Factory Distance"
                value={inputs.neighborFactoryDistanceKm}
                min={0.5}
                max={15}
                step={0.5}
                unit=" km"
                onChange={(v) => updateField('neighborFactoryDistanceKm', v)}
              />

              <div className={styles.toggleRow}>
                <input
                  id={fpoCheckboxId}
                  type="checkbox"
                  checked={Boolean(inputs.fpoPooled)}
                  onChange={(e) => updateField('fpoPooled', e.target.checked)}
                />
                <label htmlFor={fpoCheckboxId}>
                  Pool into 25 ha FPO Block (shrinks U₉₀% from 40% to 23.21%)
                </label>
              </div>

              <div className={styles.toggleRow}>
                <input
                  id={riceCheckboxId}
                  type="checkbox"
                  checked={Boolean(inputs.hasRicePaddy)}
                  onChange={(e) => updateField('hasRicePaddy', e.target.checked)}
                />
                <label htmlFor={riceCheckboxId}>
                  Parcel includes seasonal rice paddy (deducts 4.2 tCO₂e/ha/yr CH₄)
                </label>
              </div>
            </div>
          </aside>

          {/* Right Stage Visualizers */}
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
              <WaterfallLedgerViz inputs={inputs} sim={sim} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
