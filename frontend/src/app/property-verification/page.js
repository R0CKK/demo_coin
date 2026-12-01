'use client';

import { useState, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/api';
import { buildClosedParcelGeoJson } from '../../lib/geojsonHelper';
import StepTransition from '../../components/StepTransition';
import { showToast } from '../../components/Toast';

const LandMap = dynamic(() => import('../../components/LandMap'), {
  ssr: false,
  loading: () => (
    <div className="map-view-box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#e8f5e9', height: '400px', borderRadius: '16px' }}>
      <p style={{ color: 'var(--primary-green)', fontWeight: 'bold' }}>Initializing Interactive Satellite Map...</p>
    </div>
  )
});

const SAMPLE_PATTA_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='350' height='220' viewBox='0 0 350 220'><rect width='350' height='220' rx='8' fill='%23fffde7' stroke='%23fbc02d' stroke-width='2'/><rect width='350' height='35' fill='%23fbc02d'/><text x='15' y='24' fill='%23333' font-family='sans-serif' font-weight='bold' font-size='14'>REVENUE DEPT - 7/12 LAND RECORD EXTRACT</text><text x='20' y='65' font-family='monospace' font-size='12' fill='%23444'>District: Nagpur | Taluka: Katol</text><text x='20' y='90' font-family='monospace' font-size='12' fill='%23444'>Survey / Gat No: 712/44A</text><text x='20' y='115' font-family='monospace' font-size='12' fill='%23444'>Land Area: 3.50 Acres</text><text x='20' y='140' font-family='monospace' font-size='12' fill='%23444'>Land Use: Agricultural &amp; Agroforestry</text><rect x='20' y='160' width='160' height='40' fill='%23e8f5e9' rx='4'/><text x='30' y='185' font-family='sans-serif' font-weight='bold' font-size='12' fill='%232e7d32'>TITLE VERIFIED</text></svg>";
const SAMPLE_CANOPY_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='350' height='220' viewBox='0 0 350 220'><rect width='350' height='220' rx='8' fill='%23e8f5e9'/><circle cx='80' cy='110' r='50' fill='%232e7d32' opacity='0.7'/><circle cx='150' cy='90' r='60' fill='%23388e3c' opacity='0.8'/><circle cx='220' cy='120' r='55' fill='%234caf50' opacity='0.75'/><circle cx='290' cy='100' r='45' fill='%231b5e20' opacity='0.85'/><text x='20' y='200' font-family='sans-serif' font-weight='bold' font-size='13' fill='%231b5e20'>SENTINEL-2 CANOPY COVERAGE</text></svg>";

const SCAN_STAGES = [
  '1. Fetching ESA WorldCover 10 m canopy & cropland strata',
  '2. Sampling 12-month Sentinel-2 NDVI / NDRE seasonality',
  '3. Checking ETH 10 m Canopy Height & 5-year Hansen Forest Loss',
  '4. Querying Climate TRACE v7 & OpenStreetMap regional context',
  '5. Computing U90% uncertainty & 15% buffer pool credit balance'
];

const LAND_COVER_SEGMENTS = [
  { key: 'treeCoverPct', label: 'Tree Cover', color: '#1b5e20' },
  { key: 'mangrovePct', label: 'Mangrove', color: '#00695c' },
  { key: 'grassShrubPct', label: 'Grass/Shrub', color: '#8bc34a' },
  { key: 'croplandPct', label: 'Cropland', color: '#fbc02d' },
  { key: 'bareSoilPct', label: 'Bare Soil', color: '#a1887f' },
  { key: 'waterPct', label: 'Water', color: '#0288d1' },
  { key: 'builtUpPct', label: 'Built-up', color: '#d32f2f' }
];

const PropertyVerificationPage = () => {
  const router = useRouter();
  const stepHeadingRef = useRef(null);
  const [currentStep, setCurrentStep] = useState(1);

  const [formData, setFormData] = useState({
    assetType: 'Agroforestry & Tree Plantation',
    species: 'neem',
    treeCount: 500,
    landArea: 3.5,
    treeAgeYears: 6,
    state: 'Maharashtra',
    district: 'Nagpur',
    surveyNumber: 'MH-NGP-712-44A',
    hasRicePaddy: false,
    hasFarmPond: false,
    provider: 'auto'
  });

  const [pattaDoc, setPattaDoc] = useState(null);
  const [canopyPhoto, setCanopyPhoto] = useState(null);
  const [coordinates, setCoordinates] = useState('21.3413° N, 78.5169° E');
  const [coordPoints, setCoordPoints] = useState({ lat: 21.3413, lng: 78.5169 });
  const [parcelGeometry, setParcelGeometry] = useState(() => buildClosedParcelGeoJson(21.3413, 78.5169, 3.5));

  const [isScanning, setIsScanning] = useState(false);
  const [scanStage, setScanStage] = useState(0);
  const [scanResults, setScanResults] = useState(null);
  const [mintResult, setMintResult] = useState(null);
  const [isMinting, setIsMinting] = useState(false);

  useEffect(() => {
    if (!isScanning) {
      setScanStage(0);
      return;
    }
    setScanStage(0);
    const interval = setInterval(() => {
      setScanStage((prev) => (prev < SCAN_STAGES.length - 1 ? prev + 1 : prev));
    }, 1500);
    return () => clearInterval(interval);
  }, [isScanning]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem('carboncoin_methodology_handoff');
      if (!raw) return;
      const handoff = JSON.parse(raw);
      sessionStorage.removeItem('carboncoin_methodology_handoff');
      if (handoff.lat && handoff.lng) {
        setCoordPoints({ lat: handoff.lat, lng: handoff.lng });
        setCoordinates(
          `${Math.abs(handoff.lat).toFixed(4)}° ${handoff.lat >= 0 ? 'N' : 'S'}, ${Math.abs(handoff.lng).toFixed(4)}° ${handoff.lng >= 0 ? 'E' : 'W'}`
        );
      }
      if (handoff.geometry) {
        setParcelGeometry(handoff.geometry);
      }
      const acres = handoff.areaHa ? Number((handoff.areaHa / 0.404686).toFixed(2)) : undefined;
      setFormData((prev) => ({
        ...prev,
        ...(handoff.species ? { species: handoff.species } : {}),
        ...(handoff.treeAgeYears !== undefined ? { treeAgeYears: handoff.treeAgeYears } : {}),
        ...(acres ? { landArea: acres } : {}),
        ...(handoff.hasRicePaddy !== undefined ? { hasRicePaddy: Boolean(handoff.hasRicePaddy) } : {})
      }));
      showToast('Loaded polygon and species parameters from Model & Math sandbox.', 'info');
    } catch {
      // Ignore malformed handoff state
    }
  }, []);

  const goToStep = (next) => {
    setCurrentStep(next);
    setTimeout(() => stepHeadingRef.current?.focus(), 50);
  };

  const fillSampleAsset = () => {
    setFormData({
      assetType: 'Agroforestry & Teak/Neem Plantation',
      species: 'neem',
      treeCount: 500,
      landArea: 3.5,
      treeAgeYears: 6,
      state: 'Maharashtra',
      district: 'Nagpur',
      surveyNumber: 'MH-NGP-712-44A',
      hasRicePaddy: false,
      hasFarmPond: false,
      provider: 'auto'
    });
    setPattaDoc(SAMPLE_PATTA_SVG);
    setCanopyPhoto(SAMPLE_CANOPY_SVG);
    setCoordinates('21.3413° N, 78.5169° E');
    setCoordPoints({ lat: 21.3413, lng: 78.5169 });
    setParcelGeometry(buildClosedParcelGeoJson(21.3413, 78.5169, 3.5));
    showToast('Katol Nagpur orchard sample parcel autofilled.', 'info');
  };

  const loadSampleDocs = () => {
    setPattaDoc(SAMPLE_PATTA_SVG);
    setCanopyPhoto(SAMPLE_CANOPY_SVG);
    showToast('Sample 7/12 land records loaded.', 'info');
  };

  const handleLocationPicked = (loc) => {
    setCoordinates(loc.coordinatesString);
    setCoordPoints({ lat: loc.lat, lng: loc.lng });
    if (loc.geometry) setParcelGeometry(loc.geometry);
    if (loc.state || loc.district || loc.presetMeta) {
      setFormData((prev) => ({
        ...prev,
        ...(loc.state ? { state: loc.state } : {}),
        ...(loc.district ? { district: loc.district } : {}),
        ...(loc.presetMeta || {})
      }));
      setScanResults(null);
    }
  };

  const handleStartScan = async () => {
    setIsScanning(true);
    setScanResults(null);
    try {
      const result = await api.scanParcel({
        ...formData,
        geometry: parcelGeometry
      });
      setScanResults(result);
      if (result.offlinePreview) {
        showToast('Backend offline: showing unverified offline calculator preview.', 'warning');
      } else if (result.decision === 'APPROVED') {
        showToast(`Satellite scan APPROVED: ${result.carbonAccounting.eligibleCarbonCoins} tCO2e/yr`, 'success');
      } else if (result.decision === 'MANUAL_REVIEW') {
        showToast('Parcel flagged for MRV manual review.', 'warning');
      } else {
        showToast(`Parcel BLOCKED: ${(result.flags || []).join(', ')}`, 'error');
      }
    } catch (err) {
      showToast(err.message || 'Scan failed', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const handleMintAndFinish = async () => {
    const canSubmit = scanResults && (scanResults.decision === 'APPROVED' || scanResults.decision === 'MANUAL_REVIEW') && !scanResults.offlinePreview;
    if (!canSubmit) {
      return;
    }
    setIsMinting(true);
    try {
      const res = await api.verifyAndMintParcel({
        ...formData,
        geometry: parcelGeometry
      });
      setMintResult(res);
      if (res.decision === 'APPROVED') {
        showToast(`Minted ${res.carbonAccounting?.eligibleCarbonCoins} CarbonCoins (${res.batch?.serial_id})!`, 'success');
      } else {
        showToast('Parcel submitted to MRV Reviewer Queue for approval.', 'info');
      }
      setTimeout(() => router.push('/dashboard'), 1600);
    } catch (err) {
      showToast(err.message || 'Verification submission failed', 'error');
    } finally {
      setIsMinting(false);
    }
  };

  const decisionBadgeClass = (decision) => {
    if (decision === 'APPROVED') return 'mrv-badge approved';
    if (decision === 'MANUAL_REVIEW') return 'mrv-badge review';
    return 'mrv-badge blocked';
  };

  return (
    <div className="page-container">
      <Navbar />

      <main id="main-content" className="main-content">
        <div className="container">
          <div className="dashboard-container">
            <div className="dashboard-header">
              <h1 className="dashboard-title">Satellite-Verified MRV &amp; Parcel Onboarding</h1>
              <p className="dashboard-subtitle">
                Draw or select your parcel GeoJSON boundary, run multi-sensor satellite verification (1 CarbonCoin = 1 tCO2e), and mint serialized credits.
              </p>
            </div>

            <nav className="stepper-bar" aria-label="Verification progress">
              <div className={`step-item ${currentStep >= 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`} aria-current={currentStep === 1 ? 'step' : undefined}>
                <div className="step-circle">1</div>
                <div className="step-label">Asset Details</div>
              </div>
              <div className="step-line" />
              <div className={`step-item ${currentStep >= 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`} aria-current={currentStep === 2 ? 'step' : undefined}>
                <div className="step-circle">2</div>
                <div className="step-label">GeoJSON Boundary</div>
              </div>
              <div className="step-line" />
              <div className={`step-item ${currentStep >= 3 ? 'active' : ''} ${currentStep > 3 ? 'completed' : ''}`} aria-current={currentStep === 3 ? 'step' : undefined}>
                <div className="step-circle">3</div>
                <div className="step-label">Satellite Evidence</div>
              </div>
              <div className="step-line" />
              <div className={`step-item ${currentStep >= 4 ? 'active' : ''}`} aria-current={currentStep === 4 ? 'step' : undefined}>
                <div className="step-circle">4</div>
                <div className="step-label">Mint Credits</div>
              </div>
            </nav>

            <div className="dashboard-content">
              {currentStep === 1 && (
                <StepTransition stepKey={1}>
                  <div className="wizard-card">
                    <div className="wizard-card-header">
                      <h2 ref={stepHeadingRef} tabIndex={-1}>Step 1: Green Asset &amp; Parcel Boundary Declarations</h2>
                      <button type="button" onClick={fillSampleAsset} className="demo-autofill-btn">
                        Auto-fill Sample Asset
                      </button>
                    </div>

                    <div className="form-grid">
                      <div className="form-group">
                        <label htmlFor="assetType">Asset Category / Project Type</label>
                        <select
                          id="assetType"
                          name="assetType"
                          value={formData.assetType}
                          onChange={(e) => setFormData({ ...formData, assetType: e.target.value })}
                          className="upload-input"
                        >
                          <option>Agroforestry &amp; Tree Plantation</option>
                          <option>Teak &amp; Timber Plantation</option>
                          <option>Bamboo Biomass Plantation</option>
                          <option>Fruit Orchard (Mango/Guava)</option>
                          <option>Mangrove Coastal Restoration</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label htmlFor="species">Dominant Tree / Plant Species</label>
                        <select
                          id="species"
                          name="species"
                          value={formData.species}
                          onChange={(e) => setFormData({ ...formData, species: e.target.value })}
                          className="upload-input"
                        >
                          <option value="neem">Neem (Azadirachta indica)</option>
                          <option value="teak">Teak (Tectona grandis)</option>
                          <option value="bamboo">Bamboo (Bambusa vulgaris)</option>
                          <option value="banyan">Banyan / Peepal</option>
                          <option value="mango">Mango / Fruit Trees</option>
                          <option value="mangrove">Mangrove</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label htmlFor="treeCount">Declared Tree / Sapling Count</label>
                        <input
                          id="treeCount"
                          name="treeCount"
                          type="number"
                          min="0"
                          max="500000"
                          value={formData.treeCount}
                          onChange={(e) => setFormData({ ...formData, treeCount: Number(e.target.value) })}
                          className="upload-input"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="landArea">Declared Parcel Area (Acres)</label>
                        <input
                          id="landArea"
                          name="landArea"
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={formData.landArea}
                          onChange={(e) => setFormData({ ...formData, landArea: Number(e.target.value) })}
                          className="upload-input"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="treeAgeYears">Average Stand Age (Years)</label>
                        <input
                          id="treeAgeYears"
                          name="treeAgeYears"
                          type="number"
                          min="0"
                          max="150"
                          value={formData.treeAgeYears}
                          onChange={(e) => setFormData({ ...formData, treeAgeYears: Number(e.target.value) })}
                          className="upload-input"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="provider">Satellite Provider</label>
                        <select
                          id="provider"
                          name="provider"
                          value={formData.provider}
                          onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                          className="upload-input"
                        >
                          <option value="auto">Auto (Planetary Computer / GEE if configured)</option>
                          <option value="planetary_computer">Planetary Computer STAC (Open)</option>
                          <option value="gee">Google Earth Engine (GEE)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label htmlFor="stateInput">State</label>
                        <input
                          id="stateInput"
                          name="state"
                          type="text"
                          value={formData.state}
                          onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                          className="upload-input"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="districtInput">District</label>
                        <input
                          id="districtInput"
                          name="district"
                          type="text"
                          value={formData.district}
                          onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                          className="upload-input"
                        />
                      </div>
                    </div>

                    <fieldset className="mrv-fieldset" style={{ marginTop: '1.5rem' }}>
                      <legend>Parcel-Own Emission Sources (Project Boundary Rule)</legend>
                      <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', paddingTop: '0.5rem' }}>
                        <div className="mrv-checkbox-row">
                          <input
                            id="hasRicePaddy"
                            name="hasRicePaddy"
                            type="checkbox"
                            checked={formData.hasRicePaddy}
                            onChange={(e) => setFormData({ ...formData, hasRicePaddy: e.target.checked })}
                          />
                          <label htmlFor="hasRicePaddy">Includes irrigated/flooded rice paddy (CH₄ deduction)</label>
                        </div>
                        <div className="mrv-checkbox-row">
                          <input
                            id="hasFarmPond"
                            name="hasFarmPond"
                            type="checkbox"
                            checked={formData.hasFarmPond}
                            onChange={(e) => setFormData({ ...formData, hasFarmPond: e.target.checked })}
                          />
                          <label htmlFor="hasFarmPond">Includes farm pond / water reservoir (CH₄ deduction)</label>
                        </div>
                      </div>
                    </fieldset>

                    <div className="wizard-actions">
                      <Link href="/dashboard" className="action-button secondary">Cancel</Link>
                      <button type="button" onClick={() => goToStep(2)} className="action-button primary">
                        Next: Map &amp; GeoJSON Polygon
                      </button>
                    </div>
                  </div>
                </StepTransition>
              )}

              {currentStep === 2 && (
                <StepTransition stepKey={2}>
                  <div className="wizard-card">
                    <div className="wizard-card-header">
                      <h2 ref={stepHeadingRef} tabIndex={-1}>Step 2: Pin Land &amp; Refine GeoJSON Polygon</h2>
                      <button type="button" onClick={loadSampleDocs} className="demo-autofill-btn">
                        Load Sample Land Docs
                      </button>
                    </div>

                    <p className="wizard-card-desc">
                      Use the <strong>Nagpur MRV Demo Presets</strong> or click/drag the boundary handles to generate a closed RFC-7946 GeoJSON Polygon.
                    </p>

                    <LandMap
                      initialLat={coordPoints.lat}
                      initialLng={coordPoints.lng}
                      landAreaAcres={formData.landArea}
                      onLocationSelect={handleLocationPicked}
                    />

                    <div className="form-grid" style={{ marginTop: '2rem' }}>
                      <div className="upload-group">
                        <label htmlFor="pattaUpload" className="upload-label">Land Ownership Document / 7/12 Extract</label>
                        <input
                          id="pattaUpload"
                          type="file"
                          accept="image/*"
                          onChange={() => setPattaDoc(SAMPLE_PATTA_SVG)}
                          className="upload-input"
                        />
                        {pattaDoc && (
                          <div className="image-preview" style={{ marginTop: '0.8rem' }}>
                            <img src={pattaDoc} alt="Land Record" className="preview-image" />
                          </div>
                        )}
                      </div>

                      <div className="upload-group">
                        <label htmlFor="canopyUpload" className="upload-label">Geotagged Land / Canopy Photograph</label>
                        <input
                          id="canopyUpload"
                          type="file"
                          accept="image/*"
                          onChange={() => setCanopyPhoto(SAMPLE_CANOPY_SVG)}
                          className="upload-input"
                        />
                        {canopyPhoto && (
                          <div className="image-preview" style={{ marginTop: '0.8rem' }}>
                            <img src={canopyPhoto} alt="Canopy" className="preview-image" />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="wizard-actions">
                      <button type="button" onClick={() => goToStep(1)} className="action-button secondary">Back</button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!pattaDoc || !canopyPhoto) loadSampleDocs();
                          goToStep(3);
                        }}
                        className="action-button primary"
                      >
                        Next: Run Satellite Verification
                      </button>
                    </div>
                  </div>
                </StepTransition>
              )}

              {currentStep === 3 && (
                <StepTransition stepKey={3}>
                  <div className="wizard-card">
                    <div className="wizard-card-header">
                      <h2 ref={stepHeadingRef} tabIndex={-1}>Step 3: Multi-Sensor Satellite Evidence &amp; Carbon Balance</h2>
                    </div>

                    <p className="wizard-card-desc">
                      Querying Sentinel-2 L2A, ESA WorldCover, PostGIS overlap checks, and Climate TRACE v7 / OpenStreetMap area context for{' '}
                      <strong>{coordinates}</strong>.
                    </p>

                    <LandMap
                      initialLat={coordPoints.lat}
                      initialLng={coordPoints.lng}
                      landAreaAcres={formData.landArea}
                      readOnly={true}
                      showScanEffect={isScanning}
                    />

                    <div role="status" aria-live="polite" style={{ textAlign: 'center', margin: '1.5rem 0' }}>
                      {isScanning && (
                        <div>
                          <p><strong>Running GEE + Planetary Computer Satellite Evidence Pipeline...</strong></p>
                          <div className="progress-bar-container">
                            <div
                              className="progress-bar-fill"
                              style={{ width: `${Math.min(95, (scanStage + 1) * 19)}%` }}
                            />
                          </div>
                          <ul className="scan-stage-list" aria-label="Satellite verification progress stages">
                            {SCAN_STAGES.map((stageLabel, idx) => {
                              const stateClass = idx < scanStage ? 'done' : idx === scanStage ? 'active' : '';
                              const icon = idx < scanStage ? '[DONE]' : idx === scanStage ? '[RUN ]' : '[WAIT]';
                              return (
                                <li key={stageLabel} className={`scan-stage-item ${stateClass}`}>
                                  <span style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>{icon}</span>
                                  <span>{stageLabel}</span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      {!isScanning && !scanResults && (
                        <button
                          type="button"
                          onClick={handleStartScan}
                          className="action-button primary"
                          style={{ fontSize: '1.15rem', padding: '1rem 2.4rem' }}
                        >
                          Run Satellite MRV Scan
                        </button>
                      )}
                    </div>

                    {scanResults && (
                      <div className="scan-results-box">
                        <div className="scan-results-header">
                          <span className={decisionBadgeClass(scanResults.decision)}>
                            {scanResults.offlinePreview
                              ? 'OFFLINE PREVIEW (UNVERIFIED — MINTING DISABLED)'
                              : `DECISION: ${scanResults.decision}`}
                          </span>
                          <span>
                            Provider: <strong>{scanResults.providerUsed}</strong> • Area: <strong>{scanResults.parcelAreaHa} ha</strong>
                          </span>
                        </div>

                        {scanResults.error && (
                          <div className="error-message" style={{ marginTop: '1rem' }}>
                            {scanResults.error}
                          </div>
                        )}

                        {scanResults.flags?.length > 0 && (
                          <div className="mrv-flags-row">
                            {scanResults.flags.map((flag) => (
                              <span key={flag} className="mrv-flag-pill">{flag}</span>
                            ))}
                          </div>
                        )}

                        {scanResults.landCover && (
                          <div className="mrv-panel">
                            <h3>ESA WorldCover 10m Land-Cover Composition</h3>
                            <div className="landcover-stacked-bar" aria-label="Land cover percentage breakdown">
                              {LAND_COVER_SEGMENTS.map((seg) => {
                                const pct = Number(scanResults.landCover[seg.key] || 0);
                                if (pct <= 0) return null;
                                return (
                                  <div
                                    key={seg.key}
                                    style={{ width: `${pct}%`, backgroundColor: seg.color }}
                                    title={`${seg.label}: ${pct}%`}
                                  />
                                );
                              })}
                            </div>
                            <div className="landcover-legend">
                              {LAND_COVER_SEGMENTS.map((seg) => (
                                <span key={seg.key} className="legend-item">
                                  <span className="legend-dot" style={{ backgroundColor: seg.color }} />
                                  {seg.label}: <strong>{scanResults.landCover[seg.key]}%</strong>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {scanResults.carbonAccounting && (
                          <div className="mrv-panel">
                            <h3>Conservative Carbon Accounting Waterfall ({scanResults.carbonAccounting.tokenRatio})</h3>
                            <div className="waterfall-grid">
                              <div><span>Gross Removals (Canopy Area × CAI × NDVI)</span><strong>+{scanResults.carbonAccounting.grossRemovalsCentral} tCO2e/yr</strong></div>
                              <div><span>Parcel-Own Emissions (CH₄ + Clearing)</span><strong>−{scanResults.carbonAccounting.parcelOwnEmissions.total} tCO2e/yr</strong></div>
                              <div><span>Uncertainty Discount ({scanResults.carbonAccounting.uncertaintyDiscountPct}%)</span><strong>−{scanResults.carbonAccounting.uncertaintyDeduction} tCO2e/yr</strong></div>
                              <div><span>Reversal Buffer Pool ({scanResults.carbonAccounting.bufferPoolPct}%)</span><strong>−{scanResults.carbonAccounting.bufferDeduction} tCO2e/yr</strong></div>
                              <div className="waterfall-net">
                                <span>Net Creditable Issuance</span>
                                <strong>{scanResults.carbonAccounting.eligibleCarbonCoins} CarbonCoins (tCO2e/yr)</strong>
                              </div>
                            </div>
                          </div>
                        )}

                        {scanResults.areaContext && (
                          <div className="mrv-panel area-context-card">
                            <h3>Area Context (Informational Only — Not Deducted)</h3>
                            <p style={{ fontSize: '0.9rem', color: '#000000', marginBottom: '0.6rem' }}>
                              {scanResults.areaContext.note}
                            </p>
                            <div style={{ fontSize: '0.9rem', color: '#000000', marginBottom: '0.5rem' }}>
                              VIIRS Thermal Anomalies (12m): <strong>{scanResults.areaContext.viirsThermalAnomalies12m}</strong> •
                              OSM Industrial Overlap: <strong>{scanResults.areaContext.osmIndustrialOverlapPct}%</strong>
                            </div>
                            {scanResults.areaContext.nearbyEmitters?.length > 0 ? (
                              <ul className="emitter-list">
                                {scanResults.areaContext.nearbyEmitters.map((em, i) => (
                                  <li key={i}>
                                    <strong>{em.name}</strong> ({em.sector}) — {em.distanceKm} km away
                                    {em.annualCo2eTons ? ` • ${Number(em.annualCo2eTons).toLocaleString()} tCO2e/yr` : ''} [{em.source}]
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p style={{ fontSize: '0.88rem', color: '#000000' }}>No heavy industrial emitters reported within {scanResults.areaContext.searchRadiusKm} km.</p>
                            )}
                          </div>
                        )}

                        <div className="wizard-actions">
                          <button type="button" onClick={() => goToStep(2)} className="action-button secondary">Back to Map</button>
                          <button type="button" onClick={handleStartScan} className="action-button secondary">Re-run Scan</button>
                          <button
                            type="button"
                            onClick={() => goToStep(4)}
                            className="action-button primary"
                            disabled={!['APPROVED', 'MANUAL_REVIEW'].includes(scanResults.decision) || scanResults.offlinePreview}
                            title={scanResults.decision === 'BLOCKED' ? 'Blocked parcels cannot mint credits.' : ''}
                          >
                            {scanResults.decision === 'MANUAL_REVIEW'
                              ? 'Submit for Reviewer Approval'
                              : 'Proceed to Mint CarbonCoins'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </StepTransition>
              )}

              {currentStep === 4 && (
                <StepTransition stepKey={4}>
                  <div className="wizard-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <h2 ref={stepHeadingRef} tabIndex={-1} style={{ color: 'var(--primary-green)', fontSize: '2rem', marginBottom: '0.8rem' }}>
                      {scanResults?.decision === 'MANUAL_REVIEW'
                        ? 'Submit Parcel to MRV Reviewer Queue'
                        : 'Mint Serialized CarbonCoins (1 Coin = 1 tCO2e)'}
                    </h2>
                    <p style={{ maxWidth: '650px', margin: '0 auto 2rem', color: '#000000', fontSize: '1.05rem', lineHeight: 1.6 }}>
                      {scanResults?.decision === 'MANUAL_REVIEW'
                        ? `Parcel at ${coordinates} (${formData.species}, ${scanResults?.parcelAreaHa} ha) is flagged for manual reviewer sign-off before minting.`
                        : `Parcel at ${coordinates} (${formData.species}, ${scanResults?.parcelAreaHa} ha verified) passed all satellite eligibility gates.`}
                    </p>

                    <div className="mint-highlight-box">
                      <div style={{ fontSize: '1.05rem', color: '#000000', fontWeight: 600 }}>
                        {scanResults?.decision === 'MANUAL_REVIEW' ? 'Provisional Issuance (Pending Review):' : 'Net Creditable Issuance:'}
                      </div>
                      <div style={{ fontSize: '3.2rem', fontWeight: 'bold', color: 'var(--primary-green)', margin: '0.5rem 0' }}>
                        {scanResults?.decision === 'MANUAL_REVIEW'
                          ? (scanResults?.carbonAccounting?.provisionalCreditableTco2eYr ?? 0)
                          : (scanResults?.carbonAccounting?.eligibleCarbonCoins ?? 0)} CarbonCoins
                      </div>
                      <div style={{ color: '#000000', fontWeight: 500 }}>
                        Estimated Market Value (@ ₹1,550/tCO2e):{' '}
                        <strong>
                          ₹{Math.round(((scanResults?.decision === 'MANUAL_REVIEW'
                            ? scanResults?.carbonAccounting?.provisionalCreditableTco2eYr
                            : scanResults?.carbonAccounting?.eligibleCarbonCoins) ?? 0) * 1550).toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    {mintResult && (
                      <div className="success-message" style={{ margin: '1.5rem auto', maxWidth: '520px' }}>
                        {mintResult.batch?.serial_id
                          ? <>Issued Batch Serial: <code>{mintResult.batch.serial_id}</code>. Redirecting to dashboard...</>
                          : <>Queued for MRV Reviewer approval (<code>{mintResult.parcelStatus}</code>). Redirecting to dashboard...</>}
                      </div>
                    )}

                    <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                      <button type="button" onClick={() => goToStep(3)} className="action-button secondary">Back</button>
                      <button
                        type="button"
                        onClick={handleMintAndFinish}
                        className="submit-button"
                        disabled={isMinting || Boolean(mintResult) || !['APPROVED', 'MANUAL_REVIEW'].includes(scanResults?.decision) || scanResults?.offlinePreview}
                        style={{ maxWidth: '380px', fontSize: '1.15rem', padding: '1rem' }}
                      >
                        {isMinting
                          ? 'Recording on PostGIS Ledger...'
                          : scanResults?.decision === 'MANUAL_REVIEW'
                            ? 'Submit to Reviewer Queue'
                            : 'Mint Serialized Credits'}
                      </button>
                    </div>
                  </div>
                </StepTransition>
              )}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default PropertyVerificationPage;
