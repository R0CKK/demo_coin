'use client';

import { useId } from 'react';
import dynamic from 'next/dynamic';
import styles from '../../app/methodology/methodology.module.css';
import { ENVIRONMENT_BIOMES } from '../../lib/mrvModelSimulator';

const LandMap = dynamic(() => import('../LandMap'), {
  ssr: false,
  loading: () => (
    <div className={styles.mapFallbackBox}>
      <p>Initializing Interactive Satellite Map...</p>
    </div>
  )
});

export default function LiveMapIntake({
  mapLocation,
  activeBiomeId,
  environmentName,
  adaptationNote,
  polygonGeometry,
  areaHa,
  onSelectBiome,
  onMapLocationChange
}) {
  const headingId = useId();
  const landAreaAcres = Number((Number(areaHa || 1.42) / 0.404686).toFixed(2));
  const vertexCount = Math.max(0, (polygonGeometry?.coordinates?.[0]?.length || 5) - 1);
  const firstVertex = polygonGeometry?.coordinates?.[0]?.[0];

  return (
    <section className={styles.mapIntakeSection} aria-labelledby={headingId}>
      <div className={styles.mapIntakeHeader}>
        <div>
          <span className={styles.stageKicker}>STAGE 00 · LIVE MAP INPUT &amp; BIOME ADAPTATION</span>
          <h2 id={headingId} className={styles.stageTitle}>
            Pin Land Anywhere in India &amp; Watch the Model Adapt
          </h2>
          <p className={styles.mapSubtitle}>
            Search a village, drag the boundary corners, or jump to an ecosystem preset below. Moving between dry
            agroforestry, coastal mangroves, paddy mosaics, and urban/water zones dynamically updates land-cover
            priors, methane rules, and eligibility gates.
          </p>
        </div>

        <div className={styles.biomeBadgeBox}>
          <span className={styles.tileKicker}>ACTIVE ENVIRONMENT PROFILE</span>
          <strong>{environmentName}</strong>
          <p>{adaptationNote}</p>
        </div>
      </div>

      <div className={styles.biomeStrip} role="group" aria-label="Jump map to Indian ecosystems">
        {ENVIRONMENT_BIOMES.map((biome) => (
          <button
            key={biome.id}
            type="button"
            aria-pressed={activeBiomeId === biome.id}
            onClick={() => onSelectBiome(biome)}
            className={`${styles.biomeBtn} ${activeBiomeId === biome.id ? styles.biomeBtnActive : ''}`}
          >
            {biome.label}
          </button>
        ))}
      </div>

      <div className={styles.mapSplitGrid}>
        <div className={styles.liveMapWrapper}>
          <LandMap
            initialLat={mapLocation.lat}
            initialLng={mapLocation.lng}
            landAreaAcres={landAreaAcres}
            onLocationSelect={onMapLocationChange}
            readOnly={false}
            showScanEffect={true}
          />
        </div>

        <aside className={styles.intakeTelemetryCard} aria-label="Captured geospatial input summary">
          <h3 className={styles.telemetryCardTitle}>Live Payload Captured From Map</h3>
          <dl className={styles.telemetryList}>
            <div>
              <dt>Center Coordinates</dt>
              <dd>{mapLocation.coordinatesString}</dd>
            </div>
            <div>
              <dt>Polygon Geometry</dt>
              <dd>RFC-7946 Polygon ({vertexCount} vertices)</dd>
            </div>
            <div>
              <dt>Computed Geodesic Area</dt>
              <dd>
                {Number(areaHa).toFixed(3)} ha ({landAreaAcres} ac)
              </dd>
            </div>
            <div>
              <dt>First Vertex [Lng, Lat]</dt>
              <dd>
                {firstVertex
                  ? `[${Number(firstVertex[0]).toFixed(4)}, ${Number(firstVertex[1]).toFixed(4)}]`
                  : 'Default katabatic ring'}
              </dd>
            </div>
          </dl>

          <p className={styles.helperCopy}>
            Drag any corner handle on the map to expand or shrink the parcel polygon—<code>computePolygonAreaHa()</code>{' '}
            instantly feeds the new hectare boundary into the 4 pipeline stages below.
          </p>
        </aside>
      </div>
    </section>
  );
}
