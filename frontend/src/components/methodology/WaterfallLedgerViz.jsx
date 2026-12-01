import { useId } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../../app/methodology/methodology.module.css';

export default function WaterfallLedgerViz({ inputs, sim, mapLocation, polygonGeometry }) {
  const router = useRouter();
  const headingId = useId();
  const titleId = useId();
  const { waterfall, decision } = sim;

  const handleHandoffToVerify = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'carboncoin_methodology_handoff',
        JSON.stringify({
          lat: mapLocation?.lat,
          lng: mapLocation?.lng,
          geometry: polygonGeometry,
          species: inputs.species,
          treeAgeYears: inputs.treeAgeYears,
          areaHa: inputs.areaHa,
          hasRicePaddy: Boolean(inputs.hasRicePaddy)
        })
      );
    }
    router.push('/property-verification');
  };

  const gross = Math.max(0.01, waterfall.grossRemovalsCentral);
  const scale = (v) => Math.max(0, Math.min(100, (v / gross) * 100));

  const bars = [
    {
      label: '1. Gross Canopy Removals',
      value: waterfall.grossRemovalsCentral,
      pct: 100,
      tone: 'positive',
      sign: '+'
    },
    {
      label: '2. On-Plot Emissions (Rice CH₄ / Pond / Loss)',
      value: waterfall.totalOwnEmissions,
      pct: scale(waterfall.totalOwnEmissions),
      tone: 'deduct',
      sign: '-'
    },
    {
      label: `3. AlphaEarth U₉₀% Discount (${waterfall.uncertaintyDiscountPct}%)`,
      value: waterfall.uncertaintyDeduction,
      pct: scale(waterfall.uncertaintyDeduction),
      tone: 'deduct',
      sign: '-'
    },
    {
      label: `4. Reversal Buffer Pool (${waterfall.bufferPoolPct}% locked)`,
      value: waterfall.bufferDeduction,
      pct: scale(waterfall.bufferDeduction),
      tone: 'buffer',
      sign: '-'
    },
    {
      label: '5. Net Creditable Flow (1 Coin = 1 tCO₂e)',
      value: waterfall.eligibleCarbonCoins,
      pct: scale(waterfall.eligibleCarbonCoins),
      tone: 'final',
      sign: '='
    }
  ];

  return (
    <section className={styles.stageCard} aria-labelledby={headingId}>
      <div className={styles.stageHeader}>
        <div>
          <span className={styles.stageKicker}>STAGE 04 · CONSERVATIVE LEDGER WATERFALL</span>
          <h2 id={headingId} className={styles.stageTitle}>
            From Raw Canopy Growth to Tradable tCO₂e
          </h2>
        </div>
        <div className={styles.headerStat}>
          <span>Eligible Yield</span>
          <strong>{waterfall.eligibleCarbonCoins.toFixed(3)} CarbonCoins/yr</strong>
        </div>
      </div>

      <div className={styles.waterfallWrap} role="region" aria-labelledby={titleId}>
        <span id={titleId} className="visually-hidden">
          Accounting waterfall deducting parcel emissions, uncertainty, and reversal buffer
        </span>

        {bars.map((row) => (
          <div key={row.label} className={styles.wfRow}>
            <div className={styles.wfLabelCol}>
              <span>{row.label}</span>
              <strong className={styles.wfVal}>
                {row.sign} {row.value.toFixed(3)} tCO₂e/yr
              </strong>
            </div>
            <div className={styles.wfTrack} aria-hidden="true">
              <div
                className={`${styles.wfBar} ${
                  row.tone === 'deduct'
                    ? styles.wfBarDeduct
                    : row.tone === 'buffer'
                    ? styles.wfBarBuffer
                    : row.tone === 'final'
                    ? styles.wfBarFinal
                    : styles.wfBarPositive
                }`}
                style={{ width: `${row.pct.toFixed(1)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className={styles.equationSummary}>
        <div>
          <span className={styles.formulaLabel}>Instantiated Conservative Formula (carbon_math.py)</span>
          <code className={styles.formulaCode}>
            max(0, ({waterfall.grossRemovalsCentral} - {waterfall.totalOwnEmissions}) × (1 -{' '}
            {waterfall.uncertaintyDiscountPct / 100}) × 0.85) ={' '}
            {decision === 'BLOCKED' ? '0.000 (HARD BLOCKED)' : `${waterfall.netCreditableTco2eYr} tCO₂e/yr`}
          </code>
          <p className={styles.helperCopy}>
            Estimated annual CCTS settlement at ₹1,550–₹1,780/tCO₂e:{' '}
            <strong>
              ₹{waterfall.inrLow.toLocaleString('en-IN')} – ₹{waterfall.inrHigh.toLocaleString('en-IN')}/yr
            </strong>{' '}
            (for {inputs.areaHa} ha plot).
          </p>
        </div>

        <button type="button" onClick={handleHandoffToVerify} className={styles.launchScanLink}>
          Take This Polygon to Live Verification →
        </button>
      </div>
    </section>
  );
}
