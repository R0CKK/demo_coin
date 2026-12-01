'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import styles from '../app/landing.module.css';

// Adapted from 21st.dev "Contour Line Light" (id: 46722) into an archival
// daylight topographic parcel specimen with explicit pause and reduced-motion safeguards.
const RINGS = 14;
const STEPS = 200;
const CX = 95;
const CY = 260;

function ringGeometry(i, time) {
  const u = (i + time * 0.35) % RINGS;
  const base = 16 + u * 15.5;
  let d = '';
  for (let s = 0; s <= STEPS; s++) {
    const t = -Math.PI + (s / STEPS) * 2 * Math.PI;
    const wob =
      1 +
      0.13 * Math.sin(2 * t + u * 0.05 - time * 0.4) +
      0.09 * Math.sin(3 * t + u * 0.05 + 1.2 - time * 0.3) +
      0.05 * Math.sin(5 * t + u * 0.05 - time * 0.55);
    const r = base * wob;
    const x = CX + r * Math.cos(t) * 1.4 + base * 0.08 * Math.sin(7 * t + u * 0.05 - time * 0.7);
    const y = CY + r * Math.sin(t);
    d += `${s === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  const opacity = 0.14 + 0.38 * Math.pow(Math.sin((Math.PI * u) / RINGS), 0.7);
  return { d, opacity };
}

export default function TopographicContours() {
  const containerRef = useRef(null);
  const pathRefs = useRef([]);
  const [animating, setAnimating] = useState(true);
  const [inView, setInView] = useState(true);

  const initial = useMemo(
    () => Array.from({ length: RINGS }, (_, i) => ringGeometry(i, 0)),
    []
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!animating || !inView) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }

    let raf = 0;
    let start = null;

    const tick = (now) => {
      if (start === null) start = now;
      const elapsedSec = (now - start) / 1000;
      for (let i = 0; i < RINGS; i++) {
        const pathEl = pathRefs.current[i];
        if (!pathEl) continue;
        const { d, opacity } = ringGeometry(i, elapsedSec);
        pathEl.setAttribute('d', d);
        pathEl.style.opacity = opacity.toFixed(3);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animating, inView]);

  return (
    <figure ref={containerRef} className={styles.specimenFrame}>
      <div className={styles.specimenCanvas}>
        <svg
          className={styles.contourSvg}
          viewBox="0 0 560 520"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          {initial.map((ring, idx) => (
            <path
              key={idx}
              ref={(el) => {
                pathRefs.current[idx] = el;
              }}
              d={ring.d}
              className={idx % 4 === 3 ? styles.contourIndex : styles.contourLine}
              style={{ opacity: ring.opacity }}
            />
          ))}
          {/* Reference registered agroforestry polygon */}
          <polygon
            points="210,175 375,155 415,275 340,360 195,325"
            className={styles.parcelBoundary}
          />
          <circle cx="210" cy="175" r="3.5" className={styles.parcelVertex} />
          <circle cx="375" cy="155" r="3.5" className={styles.parcelVertex} />
          <circle cx="415" cy="275" r="3.5" className={styles.parcelVertex} />
          <circle cx="340" cy="360" r="3.5" className={styles.parcelVertex} />
          <circle cx="195" cy="325" r="3.5" className={styles.parcelVertex} />
        </svg>

        <div className={styles.specimenOverlayTop}>
          <span className={styles.specimenTag}>FIELD SPECIMEN · MH-NGP-712-44A</span>
          <button
            type="button"
            className={styles.motionToggle}
            onClick={() => setAnimating((prev) => !prev)}
          >
            {animating ? 'Pause contours' : 'Animate contours'}
          </button>
        </div>

        <dl className={styles.specimenLedger}>
          <div>
            <dt>Coordinates</dt>
            <dd>21.3413° N, 78.5169° E</dd>
          </div>
          <div>
            <dt>Verified Boundary</dt>
            <dd>1.416 ha · Dry Deciduous</dd>
          </div>
          <div>
            <dt>12m NDVI Mean</dt>
            <dd>+0.742 (Sentinel-2 L2A)</dd>
          </div>
          <div>
            <dt>Conservative Yield</dt>
            <dd>12.00 tCO₂e/yr · Active</dd>
          </div>
        </dl>
      </div>
      <figcaption className={styles.specimenCaption}>
        Geodesic PostGIS boundary plotted over smoothed topographic elevation rings and 10 m multispectral canopy strata.
      </figcaption>
    </figure>
  );
}
