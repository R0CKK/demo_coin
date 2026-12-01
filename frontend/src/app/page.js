import Link from 'next/link';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import TopographicContours from '../components/TopographicContours';
import styles from './landing.module.css';

const BOUNDARY_PILLARS = [
  {
    index: '01 · PARCEL BOUNDARY',
    title: 'Deduct parcel emissions, never neighboring factories',
    body:
      'On-plot paddy methane cycles, inland pond emissions, and 5-year tree-clearing losses are subtracted directly inside your polygon. Adjacent industrial facilities appear in regional context without penalizing the grower.',
    foot: 'IPCC Tier-1 boundary · AR5 GWP100 CH₄ = 28'
  },
  {
    index: '02 · EMPIRICAL UNCERTAINTY',
    title: 'Calibrated lower bounds over optimistic point guesses',
    body:
      'Single-footprint remote-sensing predictions carry high local variance. CarbonCoin benchmarks 64-D AlphaEarth embeddings against 6,055 NASA GEDI LiDAR footprints across 6 Indian agro-climatic zones before applying conservative U₉₀% discounts.',
    foot: 'L2 Ridge Spatial CV · Zero beam leakage'
  },
  {
    index: '03 · VILLAGE FPO POOLING',
    title: 'Smallholders pool adjacent blocks to unlock higher yield',
    body:
      'Joining a Gram Panchayat or FPO cluster aggregates 1–2 hectare plots into contiguous 5–25 hectare monitoring blocks, cutting contiguous biomass error by 41–42% and lowering calibrated uncertainty from 40.0% to 23.21%–23.62%.',
    foot: '+27% to +28% additional creditable tCO₂e/yr'
  }
];

const PIPELINE_STEPS = [
  {
    num: 'STEP 01',
    title: 'Polygon Lock & Additionality Gate',
    desc:
      'Geodesic PostGIS validation enforces non-overlapping survey boundaries and blocks urban/built-up land or parcels cleared within the last 5 years.',
    metric: 'ST_Intersects < 2% overlap'
  },
  {
    num: 'STEP 02',
    title: 'Multi-Sensor Phenology & Canopy',
    desc:
      'ESA WorldCover strata, 12-month Sentinel-2 NDVI/NDRE seasonality, and 10 m ETH canopy height separate native polyculture agroforestry from seasonal cropland.',
    metric: '10 m spectral + LiDAR calibration'
  },
  {
    num: 'STEP 03',
    title: 'Permanence Buffer & Annual Re-Scan',
    desc:
      '15% of net verified removals sit in a non-tradable reversal buffer. Automated annual NDVI re-verification freezes active batches immediately if abrupt loss occurs.',
    metric: '15% reserve · Continuous monitoring'
  },
  {
    num: 'STEP 04',
    title: 'CCTS Settlement & Public Audit',
    desc:
      'Every issued CarbonCoin equals 1 metric ton CO₂e, serialized annually and settled against CCTS Offset Mechanism benchmarks (₹1,550–₹1,780/tCO₂e) with public retirement URLs.',
    metric: '1 Coin = 1 tCO₂e · ₹1,550–₹1,780'
  }
];

export default function HomePage() {
  return (
    <div className="page-container">
      <Navbar />

      <main id="main-content" className={`main-content ${styles.landingRoot}`}>
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={styles.sectionInner}>
            <div className={styles.heroGrid}>
              <div>
                <p className={styles.kicker}>
                  Carbon Registry &amp; Verification · 1 CarbonCoin = 1 Metric Ton CO₂e
                </p>
                <h1 id="hero-heading" className={styles.heroTitle}>
                  Verified carbon removals from living landscapes.
                </h1>
                <p className={styles.heroLead}>
                  Open Earth observation replaces $20,000 manual field audits. Pin village agroforestry
                  or coastal mangrove parcels, screen 5-year permanence, pool smallholder plots into FPO
                  blocks, and settle serialized tCO₂e directly in Indian Rupees.
                </p>

                <div className={styles.actionRow}>
                  <Link href="/signup" className={styles.primaryAction}>
                    Register a Parcel
                  </Link>
                  <Link href="/login" className={styles.secondaryAction}>
                    1-Click Demo Workspace
                  </Link>
                </div>

                <div className={styles.specBar}>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>Verification Unit</span>
                    <span className={styles.specValue}>1 Coin = 1 tCO₂e</span>
                  </div>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>U₉₀% Discount Range</span>
                    <span className={styles.specValue}>23.21% – 40.00%</span>
                  </div>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>Reversal Pool</span>
                    <span className={styles.specValue}>15% Held Locked</span>
                  </div>
                </div>
              </div>

              <TopographicContours />
            </div>
          </div>
        </section>

        <section className={styles.latticeSection} aria-labelledby="boundaries-heading">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeader}>
              <h2 id="boundaries-heading" className={styles.sectionHeading}>
                Conservative ecological accounting
              </h2>
              <p className={styles.sectionNote}>
                Every issued batch starts from measured annual woody sequestration, subtracts parcel-level
                methane and clearing liabilities, and applies empirical spatial confidence discounts.
              </p>
            </div>

            <div className={styles.latticeGrid}>
              {BOUNDARY_PILLARS.map((pillar) => (
                <article key={pillar.index} className={styles.latticeCell}>
                  <span className={styles.cellIndex}>{pillar.index}</span>
                  <h3 className={styles.cellTitle}>{pillar.title}</h3>
                  <p className={styles.cellBody}>{pillar.body}</p>
                  <span className={styles.cellFoot}>{pillar.foot}</span>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.ledgerSection} aria-labelledby="pipeline-heading">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeader}>
              <h2 id="pipeline-heading" className={styles.sectionHeading}>
                From satellite evidence to serialized ledger
              </h2>
              <p className={styles.sectionNote}>
                Incomplete imagery or missing canopy layers automatically route parcels to{' '}
                <code>MANUAL_REVIEW</code> with provisional accounting so human auditors sign off before minting.
              </p>
            </div>

            <div className={styles.pipelineRows}>
              {PIPELINE_STEPS.map((step) => (
                <article key={step.num} className={styles.pipelineRow}>
                  <span className={styles.rowNum}>{step.num}</span>
                  <h3 className={styles.rowTitle}>{step.title}</h3>
                  <p className={styles.rowDesc}>{step.desc}</p>
                  <span className={styles.rowMetric}>{step.metric}</span>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.closingSection} aria-labelledby="impact-heading">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeader}>
              <h2 id="impact-heading" className={styles.sectionHeading}>
                Physical permanence &amp; open provenance
              </h2>
              <p className={styles.sectionNote}>
                Every retired certificate exposes its district, tree species, vintage year, and serial code
                without requiring an account.
              </p>
            </div>

            <div className={styles.equivStrip}>
              <div className={styles.equivCell}>
                <span className={styles.equivNumber}>12 tCO₂e</span>
                <p className={styles.equivLabel}>Annual offset equivalent to 2.6 passenger cars removed for a full year</p>
              </div>
              <div className={styles.equivCell}>
                <span className={styles.equivNumber}>5.8 homes</span>
                <p className={styles.equivLabel}>Urban household annual electricity emissions neutralized per reference block</p>
              </div>
              <div className={styles.equivCell}>
                <span className={styles.equivNumber}>6,055</span>
                <p className={styles.equivLabel}>NASA GEDI L4A footprints across 6 zones calibrating parcel error bounds</p>
              </div>
              <div className={styles.equivCell}>
                <span className={styles.equivNumber}>₹0 fee</span>
                <p className={styles.equivLabel}>Upfront screening cost for smallholders, FPOs, and local panchayats</p>
              </div>
            </div>

            <div className={styles.closingBar}>
              <div>
                <strong style={{ display: 'block', fontSize: '1.05rem', color: 'var(--ink)' }}>
                  Audit an existing retirement or screen a new land boundary
                </strong>
                <span style={{ fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
                  Built for native agroforestry, mangrove conservation, and transparent corporate offsets.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <Link href="/review" className={styles.inlineLink}>
                  MRV Reviewer Portal
                </Link>
                <Link href="/signup" className={styles.primaryAction}>
                  Start Screening
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
