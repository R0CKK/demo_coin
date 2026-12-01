'use client';

import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import Link from 'next/link';
import AnimatedCounter from '../components/AnimatedCounter';

const HomePage = () => {
  return (
    <div className="page-container">
      <Navbar />

      <main id="main-content" className="main-content">
        {/* 1. Hero Section with Live Impact Counters */}
        <section className="hero-section">
          <div className="hero-content">
            <div className="hero-badge">
              Hack for Viksit Bharat 2026 • National Green Credit Programme
            </div>
            <h1 className="hero-title" style={{ color: 'white', maxWidth: '850px', margin: '0 auto 1rem' }}>
              Turn Standing Trees Into <span style={{ textDecoration: 'underline', textDecorationColor: '#ffd54f' }}>Digital Carbon Credits</span>
            </h1>
            <p className="hero-subtitle" style={{ color: 'white', maxWidth: '700px', margin: '0 auto 2rem' }}>
              Pin your land on satellite maps, verify canopy density via Sentinel-2 AI, and mint tradable Carbon Coins directly into Indian Rupees.
            </p>

            {/* Live Impact Counters Row */}
            <div className="hero-stats-row">
              <div className="hero-stat">
                <span className="hero-stat-number">
                  <AnimatedCounter target={12} suffix="+" /> Tons
                </span>
                <span className="hero-stat-label">CO₂ Sequestered</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-number">
                  ₹<AnimatedCounter target={850} suffix="K+" />
                </span>
                <span className="hero-stat-label">Farmer Value Unlocked</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-number">
                  <AnimatedCounter target={25} suffix="+" /> Hubs
                </span>
                <span className="hero-stat-label">Indian Farming Centers</span>
              </div>
            </div>

            <div style={{ marginTop: '2.5rem', display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <Link href="/signup" className="cta-button">
                Get Started — It's Free
              </Link>
              <Link href="/login" className="action-button secondary" style={{ fontSize: '1.2rem', padding: '1rem 2rem' }}>
                1-Click Demo Login
              </Link>
            </div>

            <div className="banner-placeholder" style={{ marginTop: '3rem' }}>
              <img
                style={{
                  width: '100%',
                  maxWidth: '1000px',
                  height: 'auto',
                  border: '2px solid rgba(255,255,255,0.3)',
                  borderRadius: '2rem',
                  objectFit: 'cover',
                  display: 'block',
                  margin: '0 auto',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.3)'
                }}
                src="/banner.png"
                alt="CarbonCoin Banner"
              />
            </div>
          </div>
        </section>

        {/* 2. How It Works Section */}
        <section className="how-it-works-section">
          <div className="container">
            <h2 className="section-title">How CarbonCoin Works in 3 Simple Steps</h2>
            <p style={{ maxWidth: '650px', margin: '0 auto', color: '#000000', fontWeight: 500 }}>
              Democratizing voluntary carbon markets for smallholder farmers and landowners with zero expensive auditors.
            </p>

            <div className="steps-visual">
              <article className="step-card">
                <div className="step-number">1</div>
                <div className="step-icon-wrapper" style={{ margin: '1rem auto', width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: '#e8f5e9', color: 'var(--primary-green)' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
                    <circle cx="12" cy="9" r="2.5"/>
                  </svg>
                </div>
                <h3>Pin Your Land</h3>
                <p>
                  Search your village or district on high-res satellite maps and adjust the interactive green parcel boundary.
                </p>
              </article>

              <div className="step-arrow" aria-hidden="true">→</div>

              <article className="step-card">
                <div className="step-number">2</div>
                <div className="step-icon-wrapper" style={{ margin: '1rem auto', width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: '#e8f5e9', color: 'var(--primary-green)' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="2" x2="12" y2="12"/>
                    <line x1="12" y1="12" x2="19.07" y2="4.93"/>
                  </svg>
                </div>
                <h3>AI Satellite Scan</h3>
                <p>
                  Sentinel-2 multi-spectral radar computes NDVI canopy density and validates annual photosynthetic biomass.
                </p>
              </article>

              <div className="step-arrow" aria-hidden="true">→</div>

              <article className="step-card">
                <div className="step-number">3</div>
                <div className="step-icon-wrapper" style={{ margin: '1rem auto', width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: '#e8f5e9', color: 'var(--primary-green)' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9"/>
                    <path d="M14.5 9h-5v6h5"/>
                    <path d="M9.5 12h4"/>
                  </svg>
                </div>
                <h3>Mint & Liquidate</h3>
                <p>
                  Receive Carbon Coins in your wallet. Liquidate directly to verified corporate buyers at ₹650/coin into your bank account.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 3. Real-World Environmental Impact Showcase */}
        <section className="impact-showcase">
          <div className="container">
            <h2 className="section-title">Visualizing Real-World Environmental Impact</h2>
            <p style={{ maxWidth: '650px', margin: '0 auto', color: '#000000', fontWeight: 500 }}>
              Translating verified carbon offsets into tangible equivalents based on EPA benchmarks.
            </p>

            <div className="equivalency-cards">
              <article className="eq-card">
                <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', color: 'var(--primary-green)' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="5" width="20" height="14" rx="2"/>
                    <path d="M2 10h20"/>
                  </svg>
                </div>
                <p>
                  <strong>12 Metric Tons CO₂</strong> equals taking <strong>2.6 passenger cars</strong> completely off the road for an entire year.
                </p>
              </article>

              <article className="eq-card">
                <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', color: 'var(--primary-green)' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
                  </svg>
                </div>
                <p>
                  Offsets the annual electricity emissions generated by <strong>5.8 urban households</strong>.
                </p>
              </article>

              <article className="eq-card">
                <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', color: 'var(--primary-green)' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 2L11 13"/>
                    <path d="M22 2l-7 20-4-9-9-4 20-7z"/>
                  </svg>
                </div>
                <p>
                  Negates the carbon footprint of <strong>3.5 roundtrip passenger flights</strong> between Delhi and London.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 4. About Us & Viksit Bharat Mission Section */}
        <section className="about-section" style={{ padding: '4rem 0', background: '#f9fbf9', color: '#000000', colorScheme: 'light' }}>
          <div className="container">
            <h2 className="section-title">About CarbonCoin</h2>

            <div style={{ maxWidth: '850px', margin: '0 auto', fontSize: '1.1rem', lineHeight: '1.8', color: '#000000' }}>
              <p>
                CarbonCoin is a next-generation <strong>Carbon Capitalization Marketplace</strong> built under the
                <strong> Viksit Bharat 2047</strong> vision to turn everyday environmental conservation into
                <strong> verified, tradable economic wealth</strong>. We believe the carbon credit economy should not be limited
                to multinational conglomerates—<strong>smallholder farmers, rural landowners, and local panchayats</strong> must
                reap direct financial dividends for protecting our planet.
              </p>

              <p style={{ marginTop: '1rem' }}>
                Instead of prohibitive manual auditing ($20,000+ per certification) and 18-month approval bottlenecks,
                CarbonCoin utilizes <strong>AI-powered multi-spectral satellite imagery (Sentinel-2 / Landsat)</strong> to
                verify canopy density (NDVI) in seconds, ensuring additionality, fraud prevention, and complete transparency.
              </p>
            </div>

            <div className="features-grid" style={{ marginTop: '3rem', marginBottom: '1rem' }}>
              <article className="feature-card">
                <h3 className="feature-title">Democratization</h3>
                <p className="feature-desc">
                  Empowering smallholders with parcels as small as 0.5 acres to participate in climate finance.
                </p>
              </article>

              <article className="feature-card">
                <h3 className="feature-title">AI & Satellite Verification</h3>
                <p className="feature-desc">
                  Multi-spectral NIR band reflectance calculates photosynthetic biomass with sub-meter precision.
                </p>
              </article>

              <article className="feature-card">
                <h3 className="feature-title">Direct INR Liquidation</h3>
                <p className="feature-desc">
                  Instant corporate matching with transparent quotes (₹640–₹680/coin) and automated settlement.
                </p>
              </article>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default HomePage;
