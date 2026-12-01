import { useId, useMemo } from 'react';
import styles from '../../app/methodology/methodology.module.css';
import { BENCHMARK_RMSE_BY_SCALE, LORO_ZONE_BENCHMARKS } from '../../lib/mrvModelSimulator';

function gaussianPath(sigmaScaled, width = 460, height = 135) {
  const cx = width * 0.52;
  const pts = [];
  for (let x = 20; x <= width - 20; x += 6) {
    const z = (x - cx) / sigmaScaled;
    const y = height - 22 - Math.exp(-0.5 * z * z) * (height - 40) * (32 / sigmaScaled);
    pts.push(`${pts.length === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export default function UncertaintyModelViz({ inputs, sim }) {
  const headingId = useId();
  const titleId = useId();
  const { uncertainty } = sim;

  const basePath = useMemo(() => gaussianPath(68), []);
  const activeSigmaPx = uncertainty.fpoPooled ? 36 : 54;
  const ridgePath = useMemo(() => gaussianPath(activeSigmaPx), [activeSigmaPx]);
  const u90CutX = 460 * 0.52 - 1.2816 * activeSigmaPx;

  // Deterministic 24-cell preview of 64-D AlphaEarth embeddings driven by land cover
  const embeddingTiles = useMemo(() => {
    const seed = inputs.treeCoverPct * 0.7 + inputs.ndviMean12m * 40 + inputs.waterPct * 1.3;
    return Array.from({ length: 24 }, (_, idx) => {
      const val = Math.sin(seed + idx * 0.85) * 0.5 + 0.5;
      return Number(val.toFixed(2));
    });
  }, [inputs.treeCoverPct, inputs.ndviMean12m, inputs.waterPct]);

  return (
    <section className={styles.stageCard} aria-labelledby={headingId}>
      <div className={styles.stageHeader}>
        <div>
          <span className={styles.stageKicker}>STAGE 03 · ALPHAEARTH 64-D → NASA GEDI L4A</span>
          <h2 id={headingId} className={styles.stageTitle}>
            Spatial Error Calibration &amp; FPO Pooling Effect
          </h2>
        </div>
        <div className={styles.headerStat}>
          <span>Applied U₉₀% Discount</span>
          <strong>{uncertainty.uncertaintyDiscountPct.toFixed(2)}%</strong>
        </div>
      </div>

      <div className={styles.stageBodySplit}>
        <div className={styles.readoutStack}>
          <figure className={styles.svgPanel}>
            <svg viewBox="0 0 460 150" className={styles.vizSvg} role="img" aria-labelledby={titleId}>
              <title id={titleId}>
                Comparison of Baseline optical RMSE vs AlphaEarth L2 Ridge residual spread before and after FPO spatial pooling
              </title>

              <line x1="20" y1="128" x2="440" y2="128" stroke="#bdb8ac" strokeWidth="1" />
              <path d={basePath} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 4" />
              <path d={ridgePath} fill="rgba(27, 67, 50, 0.14)" stroke="#1b4332" strokeWidth="2.5" />

              {/* U90% conservative one-sided cut */}
              <line x1={u90CutX} y1="16" x2={u90CutX} y2="128" stroke="#b45309" strokeWidth="2" />
              <text x={u90CutX - 6} y="26" textAnchor="end" className={styles.svgSmallAmber}>
                U90% Bound ({uncertainty.uncertaintyDiscountPct}%)
              </text>
              <text x="239" y="144" textAnchor="middle" className={styles.svgAxisText}>
                Centered Mean AGBD (39.452 Mg/ha) · Ridge RMSE = {uncertainty.activeRidgeRmse} Mg/ha
              </text>
            </svg>
          </figure>

          <div className={styles.embeddingPanel}>
            <div className={styles.meterHeader}>
              <span>AlphaEarth 64-D Latent Vector Slice (A₀₀–A₂₃)</span>
              <code>n = 6,055 GEDI footprints</code>
            </div>
            <div className={styles.barcodeRow} aria-hidden="true">
              {embeddingTiles.map((v, i) => (
                <span
                  key={i}
                  className={styles.barcodeCell}
                  style={{ opacity: 0.25 + v * 0.75 }}
                />
              ))}
            </div>
            <p className={styles.helperCopy}>
              <strong>Stock vs. Flow Boundary:</strong> GEDI L4A (Mg/ha) calibrates uncertainty bounds only—standing stock is never sold as new annual flow credits.
            </p>
          </div>
        </div>

        <div className={styles.benchmarkTables}>
          <table className={styles.compactTable}>
            <caption>Contiguous Cluster Scaling (Pan-India Spatial CV)</caption>
            <thead>
              <tr>
                <th scope="col">Block Scale</th>
                <th scope="col">Opt. RF</th>
                <th scope="col">AE Ridge</th>
                <th scope="col">U₉₀% Discount</th>
              </tr>
            </thead>
            <tbody>
              {BENCHMARK_RMSE_BY_SCALE.map((row) => (
                <tr key={row.scale}>
                  <td>{row.scale}</td>
                  <td>{row.baselineRmse.toFixed(1)}</td>
                  <td>{row.ridgeRmse.toFixed(1)}</td>
                  <td><strong>{row.discountPct.toFixed(2)}%</strong></td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className={styles.compactTable} style={{ marginTop: '0.85rem' }}>
            <caption>Leave-One-Region-Out (Cross-Biome RMSE Mg/ha)</caption>
            <thead>
              <tr>
                <th scope="col">Agro-Climatic Zone</th>
                <th scope="col">Baseline RF</th>
                <th scope="col">AE Ridge</th>
              </tr>
            </thead>
            <tbody>
              {LORO_ZONE_BENCHMARKS.map((z) => (
                <tr key={z.zone}>
                  <td>{z.zone}</td>
                  <td>{z.baselineRmse.toFixed(1)}</td>
                  <td><strong>{z.ridgeRmse.toFixed(1)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
