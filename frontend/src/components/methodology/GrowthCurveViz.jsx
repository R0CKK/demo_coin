import { useId } from 'react';
import styles from '../../app/methodology/methodology.module.css';

const W = 520;
const H = 220;
const PAD = { top: 20, right: 20, bottom: 32, left: 42 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

export default function GrowthCurveViz({ inputs, sim }) {
  const headingId = useId();
  const titleId = useId();

  const maxY = 20;
  const xPos = (age) => PAD.left + (Math.min(30, Math.max(0, age)) / 30) * PLOT_W;
  const yPos = (val) => PAD.top + PLOT_H - (Math.min(maxY, Math.max(0, val)) / maxY) * PLOT_H;

  const caiPath = sim.caiSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(pt.age).toFixed(1)} ${yPos(pt.cai).toFixed(1)}`)
    .join(' ');

  const areaPath = `${caiPath} L${xPos(30).toFixed(1)} ${yPos(0).toFixed(1)} L${xPos(0).toFixed(1)} ${yPos(0).toFixed(1)} Z`;

  const legacyPath = sim.caiSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(pt.age).toFixed(1)} ${yPos(pt.legacy).toFixed(1)}`)
    .join(' ');

  const curX = xPos(inputs.treeAgeYears);
  const curY = yPos(sim.caiCurrentRateHaYr);

  return (
    <section className={styles.stageCard} aria-labelledby={headingId}>
      <div className={styles.stageHeader}>
        <div>
          <span className={styles.stageKicker}>STAGE 02 · BIOLOGICAL CAI &amp; NDVI SCALAR</span>
          <h2 id={headingId} className={styles.stageTitle}>
            Skewed Tree Growth Curve &amp; Canopy Health
          </h2>
        </div>
        <div className={styles.headerStat}>
          <span>Current Rate</span>
          <strong>{sim.caiCurrentRateHaYr.toFixed(2)} tCO₂e/ha/yr</strong>
        </div>
      </div>

      <div className={styles.stageBodySplit}>
        <figure className={styles.svgPanel}>
          <svg viewBox={`0 0 ${W} ${H}`} className={styles.vizSvg} role="img" aria-labelledby={titleId}>
            <title id={titleId}>
              Biological current annual increment sequestration curve from year 0 to 30
            </title>

            {/* Horizontal grid lines */}
            {[0, 5, 10, 15, 20].map((tick) => (
              <g key={tick}>
                <line x1={PAD.left} y1={yPos(tick)} x2={W - PAD.right} y2={yPos(tick)} stroke="#e5e2d9" strokeWidth="1" />
                <text x={PAD.left - 8} y={yPos(tick) + 4} textAnchor="end" className={styles.svgAxisText}>
                  {tick}
                </text>
              </g>
            ))}

            {/* X-axis age ticks */}
            {[0, 5, 10, 15, 20, 25, 30].map((yr) => (
              <text key={yr} x={xPos(yr)} y={H - 10} textAnchor="middle" className={styles.svgAxisText}>
                {yr}y
              </text>
            ))}

            {/* Legacy linear baseline vs Bio CAI */}
            <path d={areaPath} fill="rgba(27, 67, 50, 0.12)" />
            <path d={legacyPath} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 4" />
            <path d={caiPath} fill="none" stroke="#1b4332" strokeWidth="2.5" />

            {/* Interactive Age Crosshair */}
            <line x1={curX} y1={PAD.top} x2={curX} y2={H - PAD.bottom} stroke="#b45309" strokeWidth="1.2" strokeDasharray="3 3" />
            <circle cx={curX} cy={curY} r="5.5" fill="#f7f5f0" stroke="#1b4332" strokeWidth="2.5" />

            <text x={Math.min(curX + 8, W - 125)} y={Math.max(PAD.top + 14, curY - 10)} className={styles.svgMonoDark}>
              Age {inputs.treeAgeYears}y → {sim.caiCurrentRateHaYr} t/ha/yr
            </text>
          </svg>
        </figure>

        <div className={styles.readoutStack}>
          <div className={styles.formulaPanel}>
            <span className={styles.formulaLabel}>Skewed CAI Formula (growth_curves.py)</span>
            <code className={styles.formulaCode}>
              rate = peak × clamp(0.10, 1.0, (age/peak_age)^1.6 × e^(1.6×(1 - age/peak_age)))
            </code>
            <p className={styles.helperCopy}>
              Dashed grey line shows the legacy <code>min(1, age/5)</code> clamp that over-credited seedlings and ignored mature decline.
            </p>
          </div>

          <div className={styles.ndviMeterBox}>
            <div className={styles.meterHeader}>
              <span>Sentinel-2 12m NDVI Health Scalar</span>
              <strong>{(sim.healthScalar * 100).toFixed(0)}% capacity</strong>
            </div>
            <div className={styles.meterTrack} aria-hidden="true">
              <div className={styles.meterFill} style={{ width: `${sim.healthScalar * 100}%` }} />
            </div>
            <p className={styles.helperCopy}>
              NDVI {inputs.ndviMean12m.toFixed(2)} → <code>clamp(0, 1, (NDVI - 0.25) / 0.45) = {sim.healthScalar}</code> multiplied across{' '}
              <strong>{sim.effectiveCanopyHa} ha</strong> verified woody canopy.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
