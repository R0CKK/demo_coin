'use client';

import { useId } from 'react';
import dynamic from 'next/dynamic';
import styles from '../../app/methodology/methodology.module.css';

const LandMap = dynamic(() => import('../LandMap'), {
  ssr: false,
  loading: () => (
    <div className={styles.mapFallbackBox}>
      <p>Initializing Interactive Satellite Map...</p>
    </div>
  )
});

const OVERLAY_TABS = [
  { id: 'satellite', label: 'Satellite Polygon' },
  { id: 'worldcover', label: 'WorldCover 10m' },
  { id: 'ndvi', label: 'NDVI Health' },
  { id: 'firewall', label: 'Boundary Firewall' },
  { id: 'fpo', label: 'FPO Cluster Mosaic' },
  { id: 'clearing', label: '5-Yr Clearing' }
];

export default function LiveMapIntake({
  mapLocation,
  environmentName,
  adaptationNote,
  polygonGeometry,
  areaHa,
  decision,
  decisionFlags,
  overlayMode,
  onChangeOverlayMode,
  telemetrySourceMode,
  onChangeTelemetryMode,
  onRunLiveScan,
  isLiveScanning,
  liveScanError,
  spatialCells,
  nearbyEmitters,
  neighborFactoryDistanceKm,
  fpoPooled,
  fpoClusterHa,
  forestLoss5yrPct,
  onMapLocationChange
}) {
  const headingId = useId();
  const landAreaAcres = Number((Number(areaHa || 1.42) / 0.404686).toFixed(2));
  const vertexCount = Math.max(0, (polygonGeometry?.coordinates?.[0]?.length || 5) - 1);
  const firstVertex = polygonGeometry?.coordinates?.[0]?.[0];

  return (
    <section className={styles.mapCanvasPanel} aria-labelledby={headingId}>
      <div className={styles.mapPanelTopBar}>
        <div>
          <span className={styles.stageKicker}>GEOSPATIAL MRV CANVAS · {telemetrySourceMode === 'live' ? 'LIVE GEE / STAC PIXELS' : 'INSTANT SANDBOX (0 MS)'}</span>
          <h2 id={headingId} className={styles.mapCanvasHeading}>
            {environmentName}
          </h2>
        </div>

        <div className={styles.modeSwitchGroup} role="group" aria-label="Telemetry computation mode">
          <button
            type="button"
            aria-pressed={telemetrySourceMode === 'sandbox'}
            onClick={() => onChangeTelemetryMode('sandbox')}
            className={`${styles.modeSwitchBtn} ${telemetrySourceMode === 'sandbox' ? styles.modeSwitchActive : ''}`}
          >
            Instant Sandbox
          </button>
          <button
            type="button"
            aria-pressed={telemetrySourceMode === 'live'}
            onClick={() => onChangeTelemetryMode('live')}
            className={`${styles.modeSwitchBtn} ${telemetrySourceMode === 'live' ? styles.modeSwitchActive : ''}`}
          >
            Live Satellite Mode
          </button>
        </div>
      </div>

      {/* Overlay Layer Selector Pills */}
      <div className={styles.overlayBar} role="group" aria-label="Interactive map data layers">
        {OVERLAY_TABS.map((layer) => (
          <button
            key={layer.id}
            type="button"
            aria-pressed={overlayMode === layer.id}
            onClick={() => onChangeOverlayMode(layer.id)}
            className={`${styles.overlayPill} ${overlayMode === layer.id ? styles.overlayPillActive : ''}`}
          >
            {layer.label}
          </button>
        ))}
      </div>

      <div className={styles.liveMapWrapper}>
        <LandMap
          initialLat={mapLocation.lat}
          initialLng={mapLocation.lng}
          landAreaAcres={landAreaAcres}
          onLocationSelect={onMapLocationChange}
          readOnly={false}
          hidePresets={true}
          isScanning={isLiveScanning}
          showScanEffect={false}
          decision={decision}
          decisionFlags={decisionFlags}
          overlayMode={overlayMode}
          spatialCells={spatialCells}
          nearbyEmitters={nearbyEmitters}
          neighborFactoryDistanceKm={neighborFactoryDistanceKm}
          fpoPooled={fpoPooled}
          fpoClusterHa={fpoClusterHa}
          forestLoss5yrPct={forestLoss5yrPct}
        />
      </div>

      {/* Live Satellite Telemetry Trigger & Adaptation Bar */}
      <div className={styles.liveScanActionBar}>
        <div className={styles.liveScanCopy}>
          <strong>{adaptationNote}</strong>
          <span className={styles.telemetryMetaText}>
            {mapLocation.coordinatesString} · {vertexCount} vertices · {Number(areaHa).toFixed(3)} ha ({landAreaAcres} ac)
            {firstVertex ? ` · Start [${Number(firstVertex[0]).toFixed(4)}, ${Number(firstVertex[1]).toFixed(4)}]` : ''}
          </span>
          {liveScanError && (
            <span className={styles.scanErrorText} role="alert">
              {liveScanError}
            </span>
          )}
        </div>

        <button
          type="button"
          className={styles.runLiveScanBtn}
          onClick={onRunLiveScan}
          disabled={isLiveScanning}
        >
          {isLiveScanning ? 'Scanning GEE / STAC Pixels...' : 'Run Real Satellite Telemetry on This Polygon'}
        </button>
      </div>
    </section>
  );
}
