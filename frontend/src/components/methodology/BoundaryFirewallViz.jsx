import { useId } from 'react';
import styles from '../../app/methodology/methodology.module.css';

export default function BoundaryFirewallViz({ inputs, sim }) {
  const headingId = useId();
  const titleId = useId();
  const { gates, neighborContext, waterfall } = sim;

  // Map neighbor factory distance (0.5 km .. 15 km) horizontally outside the firewall wall (x=290..480)
  const clampedDist = Math.max(0.5, Math.min(15, neighborContext.distanceKm));
  const stackX = Math.round(308 + ((clampedDist - 0.5) / 14.5) * 162);

  return (
    <section className={styles.stageCard} aria-labelledby={headingId}>
      <div className={styles.stageHeader}>
        <div>
          <span className={styles.stageKicker}>STAGE 01 · PROJECT BOUNDARY &amp; GATES</span>
          <h2 id={headingId} className={styles.stageTitle}>
            Boundary Firewall &amp; Additionality Circuit
          </h2>
        </div>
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
      </div>

      <div className={styles.stageBodySplit}>
        <figure className={styles.svgPanel}>
          <svg
            viewBox="0 0 520 220"
            className={styles.vizSvg}
            role="img"
            aria-labelledby={titleId}
          >
            <title id={titleId}>
              Diagram separating inside-parcel methane deductions from outside neighboring industrial emissions
            </title>

            {/* Inside parcel polygon zone */}
            <rect x="14" y="18" width="248" height="184" rx="4" fill="#f0f4ef" stroke="#1b4332" strokeWidth="1.5" />
            <text x="26" y="38" className={styles.svgMonoLabel}>INSIDE PARCEL ({inputs.areaHa} ha)</text>

            {/* Canopy rings */}
            <circle cx="90" cy="108" r={Math.max(16, Math.min(46, sim.woodyPct * 0.52))} fill="rgba(27, 67, 50, 0.22)" stroke="#1b4332" strokeWidth="1.5" />
            <circle cx="145" cy="96" r={Math.max(12, Math.min(36, sim.woodyPct * 0.42))} fill="rgba(27, 67, 50, 0.28)" stroke="#1b4332" strokeWidth="1.5" />
            <text x="26" y="176" className={styles.svgSmallDark}>
              + Canopy Removals ({waterfall.grossRemovalsCentral} t/yr)
            </text>
            <text x="26" y="192" className={styles.svgSmallAmber}>
              - Own CH4 / Loss ({waterfall.totalOwnEmissions} t/yr deducted)
            </text>

            {/* Firewall Divider Line */}
            <line x1="278" y1="12" x2="278" y2="208" stroke="#112a1e" strokeWidth="2" strokeDasharray="5 4" />
            <text x="278" y="10" textAnchor="middle" className={styles.svgWallTag}>BOUNDARY WALL</text>

            {/* Outside Regional Context Zone */}
            <rect x="292" y="18" width="214" height="184" rx="4" fill="#f8f6f1" stroke="#bdb8ac" strokeWidth="1" />
            <text x="304" y="38" className={styles.svgMonoMuted}>REGIONAL CONTEXT (NOT DEDUCTED)</text>

            {/* Drifting thermal plume stopped at firewall */}
            <path
              d={`M ${stackX} 86 Q ${Math.max(288, stackX - 45)} 66 286 92`}
              fill="none"
              stroke="#b45309"
              strokeWidth="2"
              strokeDasharray="3 3"
            />
            <line x1="286" y1="74" x2="286" y2="112" stroke="#b45309" strokeWidth="2.5" />

            {/* Factory Chimney Stack */}
            <rect x={stackX - 10} y="102" width="20" height="44" fill="#64748b" />
            <rect x={stackX - 24} y="124" width="48" height="22" fill="#475569" />
            <text x={stackX} y="164" textAnchor="middle" className={styles.svgMonoDark}>
              {clampedDist.toFixed(1)} km away
            </text>
            <text x="304" y="192" className={styles.svgSmallMuted}>
              Excluded from credits (0.000 t deducted)
            </text>
          </svg>
        </figure>

        <div className={styles.gateListPanel}>
          <ul className={styles.gateChecks} aria-label="Automated eligibility gate evaluations">
            {gates.checks.map((chk) => (
              <li key={chk.label} className={styles.gateRow}>
                <span className={styles.gateName}>{chk.label}</span>
                <span className={styles.gateMetrics}>
                  <code className={styles.gateVal}>{chk.value}</code>
                  <span className={chk.passed ? styles.badgePass : styles.badgeFail}>
                    {chk.passed ? 'PASS' : 'TRIPPED'}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          {gates.flags.length > 0 && (
            <div className={styles.flagBox} role="status" aria-live="polite">
              <span className={styles.flagTitle}>Triggered Engine Flags</span>
              <div className={styles.flagPills}>
                {gates.flags.map((f) => (
                  <code key={f} className={styles.flagChip}>
                    {f}
                  </code>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
