'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import Link from 'next/link';
import { api } from '../../lib/api';
import { aggregateDashboardMetrics, calculateTradePayout, generateCertificateData } from '../../lib/portfolioHelper';
import { calculateEquivalencies } from '../../lib/impactEquivalencies';
import AnimatedCounter from '../../components/AnimatedCounter';
import CO2TrendChart from '../../components/CO2TrendChart';
import SpeciesDonut from '../../components/SpeciesDonut';
import DashboardSkeleton from '../../components/DashboardSkeleton';
import MetricCard from '../../components/MetricCard';
import FpoPoolingCard from '../../components/FpoPoolingCard';
import { showToast } from '../../components/Toast';

const LandMap = dynamic(() => import('../../components/LandMap'), {
  ssr: false,
  loading: () => (
    <div className="map-view-box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#e8f5e9', height: '350px', borderRadius: '16px' }}>
      <p style={{ color: 'var(--primary-green)' }}>Loading Land Satellite View...</p>
    </div>
  )
});

const DashboardPage = () => {
  const router = useRouter();
  const tradeDialogRef = useRef(null);
  const certDialogRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState({ name: 'Contributor', email: '' });
  const [assets, setAssets] = useState([]);
  const [batches, setBatches] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [carbonCoins, setCarbonCoins] = useState(0);

  const [showTradeModal, setShowTradeModal] = useState(false);
  const [showCertModal, setShowCertModal] = useState(false);

  const [clusters, setClusters] = useState([]);

  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [coinsToSell, setCoinsToSell] = useState(1.0);
  const [selectedBuyer, setSelectedBuyer] = useState({ id: 'cb_01', name: 'Viksit Bharat Clean Energy Corp', pricePerTco2eInr: 1550 });
  const [tradeReceipt, setTradeReceipt] = useState(null);
  const [tradeError, setTradeError] = useState('');
  const [isTrading, setIsTrading] = useState(false);

  const [certData, setCertData] = useState(null);
  const [portfolioView, setPortfolioView] = useState('table');

  const loadData = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const loggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const identityVerified = localStorage.getItem('identityVerified') === 'true';

    if (!loggedIn) {
      router.push('/login');
      return;
    }

    const serverUser = await api.getMe();
    const effectiveIdentityVerified = serverUser
      ? Boolean(serverUser.isIdentityVerified)
      : identityVerified;

    if (!effectiveIdentityVerified) {
      router.push('/verify-identity');
      return;
    }

    const name = serverUser?.name || localStorage.getItem('userName') || 'Raghav Sharma';
    const email = serverUser?.email || localStorage.getItem('userEmail') || 'demo@carboncoin.in';
    setUser({ name, email });

    const [userAssets, creditSummary, userClusters] = await Promise.all([
      api.getAssets(email),
      api.getCreditsSummary(),
      api.getClusters()
    ]);

    setAssets(userAssets);
    setClusters(userClusters || []);
    setCarbonCoins(creditSummary.carbonCoins || 0);
    const activeBatches = (creditSummary.batches || []).filter(
      (b) => b.status === 'ACTIVE' || b.status === 'PARTIALLY_RETIRED'
    );
    setBatches(activeBatches);
    if (activeBatches[0]) setSelectedBatchId(activeBatches[0].id);
    if (creditSummary.corporateBuyers?.length) {
      setBuyers(creditSummary.corporateBuyers);
      setSelectedBuyer(creditSummary.corporateBuyers[0]);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadData();
    const handleCoinUpdate = (e) => {
      if (e.detail !== undefined) setCarbonCoins(Number(e.detail) || 0);
    };
    window.addEventListener('carbonCoinsUpdated', handleCoinUpdate);
    return () => window.removeEventListener('carbonCoinsUpdated', handleCoinUpdate);
  }, [loadData]);

  useEffect(() => {
    const dlg = tradeDialogRef.current;
    if (!dlg) return;
    if (showTradeModal && !dlg.open) dlg.showModal();
    if (!showTradeModal && dlg.open) dlg.close();
  }, [showTradeModal]);

  useEffect(() => {
    const dlg = certDialogRef.current;
    if (!dlg) return;
    if (showCertModal && !dlg.open) dlg.showModal();
    if (!showCertModal && dlg.open) dlg.close();
  }, [showCertModal]);

  const metrics = aggregateDashboardMetrics(assets, carbonCoins);
  const equivalencies = calculateEquivalencies(metrics.totalCo2OffsetTons);
  const referenceRate = buyers[0]?.pricePerTco2eInr || 1550;

  const handleLogout = () => {
    api.logout();
    showToast('Logged out successfully.', 'info');
    router.push('/login');
  };

  const selectedBatch = batches.find((b) => b.id === selectedBatchId) || batches[0];

  const handleExecuteTrade = async (e) => {
    e.preventDefault();
    setTradeError('');
    setIsTrading(true);

    const availableInBatch = selectedBatch ? selectedBatch.tco2eAvailable : carbonCoins;
    const check = calculateTradePayout(coinsToSell, selectedBuyer.pricePerTco2eInr, availableInBatch);
    if (!check.valid) {
      setTradeError(check.error);
      showToast(check.error, 'error');
      setIsTrading(false);
      return;
    }

    const receipt = await api.retireCredits({
      batchId: selectedBatch?.id,
      tco2eToSell: Number(coinsToSell),
      buyerId: selectedBuyer.id,
      buyerName: selectedBuyer.name,
      pricePerTco2eInr: selectedBuyer.pricePerTco2eInr
    });

    if (receipt.success) {
      setTradeReceipt(receipt);
      setCarbonCoins(receipt.newBalance);
      showToast(`Retired ${receipt.coinsSold} tCO2e for ₹${receipt.payoutAmount.toLocaleString()}`, 'success');
      await loadData();
    } else {
      setTradeError(receipt.error || 'Retirement failed');
      showToast(receipt.error || 'Retirement failed', 'error');
    }
    setIsTrading(false);
  };

  const openCertificate = () => {
    const cert = generateCertificateData({
      userName: user.name,
      totalCo2Tons: metrics.totalCo2OffsetTons,
      totalTrees: metrics.totalTrees,
      assetType: assets[0]?.assetType || 'Agroforestry & Mixed Native Plantation',
      serialNumber: assets[0]?.serialId
    });
    setCertData(cert);
    setShowCertModal(true);
  };

  if (loading) {
    return (
      <div className="page-container">
        <Navbar />
        <main id="main-content" className="main-content"><DashboardSkeleton /></main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="page-container">
      <Navbar />

      <main id="main-content" className="main-content">
        <div className="dashboard-container">
          <div className="dashboard-header" style={{ textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                  <h1 className="dashboard-title">Welcome back, {user.name}</h1>
                  <span className="badge-verified">KYC Verified</span>
                </div>
                <p className="dashboard-subtitle">
                  CCTS-Aligned Carbon Registry • 1 CarbonCoin = 1 metric ton CO2e (tCO2e)
                </p>
              </div>

              <div className="quick-action-buttons">
                <Link href="/property-verification" className="action-button primary">
                  + Verify New Asset
                </Link>
                <button type="button" onClick={() => setShowTradeModal(true)} className="action-button secondary">
                  Retire / Sell Credits
                </button>
                <button type="button" onClick={openCertificate} className="action-button secondary">
                  View Certificate
                </button>
                <button type="button" onClick={handleLogout} className="action-button logout-btn" style={{ padding: '0.8rem 1.4rem' }}>
                  Logout
                </button>
              </div>
            </div>
          </div>

          <div className="dashboard-content">
            <div className="dashboard-cards">
              <MetricCard
                title="CarbonCoins Available"
                badge="1:1 tCO2e"
                highlight
                value={<AnimatedCounter target={carbonCoins} decimals={2} suffix=" tCO2e" />}
                caption={
                  <>
                    Est. Value (@ ₹{referenceRate}/tCO2e):{' '}
                    <strong>₹<AnimatedCounter target={Math.round(carbonCoins * referenceRate)} /></strong>
                  </>
                }
              />

              <MetricCard
                title="Verified Parcels"
                badge="PostGIS"
                value={<AnimatedCounter target={metrics.verifiedAssetsCount} />}
                caption="PostGIS + Satellite Validated"
                captionTone="accent"
              />

              <MetricCard
                title="Net Annual Removals"
                value={<AnimatedCounter target={metrics.totalCo2OffsetTons} decimals={2} suffix=" tCO2e/yr" />}
                caption={
                  <>
                    Across <AnimatedCounter target={metrics.totalTrees} /> Monitored Trees
                  </>
                }
              />

              <MetricCard
                title="Manual Review / Pending"
                value={<AnimatedCounter target={metrics.pendingDocumentsCount} />}
                caption="Awaiting Reviewer Sign-off"
              />
            </div>

            <div className="dashboard-charts-grid">
              <CO2TrendChart currentTons={metrics.totalCo2OffsetTons} />
              <SpeciesDonut assets={assets} />
            </div>

            <div className="impact-equiv-section">
              <div className="impact-equiv-header">
                <h2>Tangible Environmental Impact</h2>
                <p>Translating your verified {metrics.totalCo2OffsetTons} tCO2e/yr into real-world benchmarks</p>
              </div>
              <div className="equiv-grid">
                <article className="equiv-card"><div className="equiv-stat-value"><AnimatedCounter target={equivalencies.carsOffRoad} decimals={1} /></div><p className="equiv-desc">Passenger cars taken off Indian roads for 1 year</p></article>
                <article className="equiv-card"><div className="equiv-stat-value"><AnimatedCounter target={equivalencies.homesElectricity} decimals={1} /></div><p className="equiv-desc">Urban households’ annual electricity emissions offset</p></article>
                <article className="equiv-card"><div className="equiv-stat-value"><AnimatedCounter target={equivalencies.treeSeedlings} /></div><p className="equiv-desc">Equivalent tree seedlings grown for 10 years</p></article>
                <article className="equiv-card"><div className="equiv-stat-value"><AnimatedCounter target={equivalencies.smartphonesCharged} /></div><p className="equiv-desc">Smartphone full battery charges offset</p></article>
              </div>
            </div>

            <FpoPoolingCard assets={assets} clusters={clusters} onClusterUpdated={loadData} />

            <div className="portfolio-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem', flexWrap: 'wrap', gap: '0.8rem' }}>
                <div>
                  <h2 style={{ fontSize: '1.6rem', color: 'var(--dark-green)' }}>My Green Assets &amp; Serial Registry</h2>
                  <span style={{ fontSize: '0.95rem', color: '#000000', fontWeight: 500 }}>
                    Showing {assets.length} registered parcel{assets.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="map-layer-selector">
                  <button type="button" className={`layer-btn ${portfolioView === 'table' ? 'active' : ''}`} onClick={() => setPortfolioView('table')}>Table View</button>
                  <button type="button" className={`layer-btn ${portfolioView === 'map' ? 'active' : ''}`} onClick={() => setPortfolioView('map')}>Satellite Map View</button>
                </div>
              </div>

              {assets.length === 0 ? (
                <div className="empty-assets-box">
                  <p>You haven&apos;t registered any green assets yet.</p>
                  <Link href="/property-verification" className="action-button primary" style={{ marginTop: '1rem' }}>
                    Start Property Verification
                  </Link>
                </div>
              ) : portfolioView === 'map' ? (
                <LandMap
                  initialLat={21.2721}
                  initialLng={78.5869}
                  landAreaAcres={assets[0]?.landArea || 3.5}
                  parcels={assets}
                  readOnly={true}
                />
              ) : (
                <div className="table-responsive">
                  <table className="assets-table">
                    <thead>
                      <tr>
                        <th>Asset &amp; Species</th>
                        <th>Location &amp; Batch Serial</th>
                        <th>Area &amp; Trees</th>
                        <th>Satellite NDVI</th>
                        <th>Net tCO2e / yr</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assets.map((asset) => (
                        <tr key={asset.id}>
                          <td>
                            <strong>{asset.assetType}</strong>
                            <div style={{ fontSize: '0.85rem', color: '#000000' }}>Species: {asset.species}</div>
                          </td>
                          <td>
                            {asset.district}, {asset.state}
                            <div style={{ fontSize: '0.85rem', color: '#000000', fontWeight: 600 }}>
                              <code>{asset.serialId || asset.surveyNumber}</code>
                            </div>
                          </td>
                          <td>
                            <strong>{asset.landArea} Acres</strong>
                            <div style={{ fontSize: '0.85rem', color: '#000000' }}>{asset.treeCount} declared trees</div>
                          </td>
                          <td><span className="ndvi-badge">NDVI {asset.ndviScore ?? 'N/A'}</span></td>
                          <td><strong>{asset.co2OffsetTons} tCO2e</strong></td>
                          <td><span className="badge-verified">{asset.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Native accessible modal dialog for Atomic Credit Retirement */}
        <dialog
          ref={tradeDialogRef}
          aria-labelledby="trade-dialog-title"
          className="mrv-native-dialog"
          onClose={() => setShowTradeModal(false)}
        >
          <div className="modal-header">
            <h1 id="trade-dialog-title" style={{ fontSize: '1.4rem', margin: 0 }}>Retire &amp; Sell CarbonCoins (tCO2e)</h1>
            <button type="button" onClick={() => setShowTradeModal(false)} className="close-btn" aria-label="Close dialog">×</button>
          </div>

          {!tradeReceipt ? (
            <form onSubmit={handleExecuteTrade}>
              <div className="form-group">
                <label htmlFor="batchSelect">Credit Batch Serial</label>
                <select
                  id="batchSelect"
                  name="batchId"
                  className="upload-input"
                  value={selectedBatch?.id || ''}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.serialId} — {b.tco2eAvailable} tCO2e available ({b.district})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="buyerSelect">Select Corporate Buyer</label>
                <select
                  id="buyerSelect"
                  name="buyerId"
                  className="upload-input"
                  value={selectedBuyer.id}
                  onChange={(e) => {
                    const found = buyers.find((b) => b.id === e.target.value);
                    if (found) setSelectedBuyer(found);
                  }}
                >
                  {buyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} (₹{b.pricePerTco2eInr} / tCO2e)
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="tco2eQty">
                  tCO2e to Retire (Available in batch: {selectedBatch?.tco2eAvailable ?? carbonCoins})
                </label>
                <input
                  id="tco2eQty"
                  name="tco2eToSell"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedBatch?.tco2eAvailable ?? carbonCoins}
                  value={coinsToSell}
                  onChange={(e) => setCoinsToSell(Number(e.target.value))}
                  className="upload-input"
                  autoFocus
                />
              </div>

              <div className="trade-calc-summary">
                <div>Gross Proceeds:</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 'bold', color: 'var(--primary-green)' }}>
                  ₹{(Number(coinsToSell || 0) * Number(selectedBuyer.pricePerTco2eInr || 1550)).toLocaleString()}
                </div>
                <small>Atomic PostGIS ledger retirement (SELECT ... FOR UPDATE)</small>
              </div>

              {tradeError && (
                <div className="error-message" role="alert" style={{ margin: '1rem 0', textAlign: 'center' }}>
                  {tradeError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setShowTradeModal(false)} className="action-button secondary" style={{ flex: 1 }}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="action-button primary"
                  style={{ flex: 2 }}
                  disabled={isTrading || !selectedBatch || coinsToSell <= 0 || coinsToSell > (selectedBatch?.tco2eAvailable || 0)}
                >
                  {isTrading ? 'Retiring Batch...' : `Retire ${coinsToSell} tCO2e`}
                </button>
              </div>
            </form>
          ) : (
            <div style={{ textAlign: 'center' }}>
              <h2 style={{ color: 'var(--primary-green)', fontSize: '1.4rem' }}>Batch Retired Successfully</h2>
              <div className="receipt-box">
                <p><strong>Retirement Receipt:</strong> <code>{tradeReceipt.receiptId}</code></p>
                <p><strong>Batch Serial:</strong> <code>{tradeReceipt.serialId}</code></p>
                <p><strong>Retired Volume:</strong> {tradeReceipt.coinsSold} tCO2e</p>
                <p><strong>Total Payout:</strong> ₹{tradeReceipt.payoutAmount.toLocaleString()}</p>
                <p><strong>Remaining Balance:</strong> {tradeReceipt.newBalance} tCO2e</p>
                {tradeReceipt.receiptId && (
                  <p>
                    <Link href={`/verify-receipt/${tradeReceipt.receiptId}`} className="action-button secondary" style={{ display: 'inline-block', marginTop: '0.5rem' }}>
                      Verify Public Registry Receipt
                    </Link>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setTradeReceipt(null);
                  setShowTradeModal(false);
                }}
                className="submit-button"
                style={{ marginTop: '1.5rem' }}
              >
                Done
              </button>
            </div>
          )}
        </dialog>

        {/* Native accessible modal dialog for Green Certificate */}
        <dialog
          ref={certDialogRef}
          aria-labelledby="cert-dialog-title"
          className="mrv-native-dialog cert-modal"
          onClose={() => setShowCertModal(false)}
        >
          {certData && (
            <>
              <div className="cert-frame">
                <div className="cert-header">
                  <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: '#1b5e20', letterSpacing: '2px', marginBottom: '4px' }}>
                    CCTS-ALIGNED AGROFORESTRY REGISTRY
                  </div>
                  <h1 id="cert-dialog-title" style={{ fontSize: '1.35rem', margin: 0 }}>VERIFIED CARBON REMOVAL CERTIFICATE</h1>
                  <p>1 CARBONCOIN = 1 METRIC TON CO₂e</p>
                </div>
                <div className="cert-body">
                  <p className="cert-subtitle">This certifies that</p>
                  <h2 className="cert-recipient">{certData.userName}</h2>
                  <p className="cert-text">
                    holds satellite-verified carbon removal credits across <strong>{certData.totalTrees} trees</strong>, delivering net conservative sequestration of
                  </p>
                  <div className="cert-metric-badge">{certData.totalCo2Tons} tCO₂e / YEAR</div>
                  <div className="cert-footer-row">
                    <div><div className="cert-serial">Serial: {certData.serialNumber}</div></div>
                    <div style={{ textAlign: 'right' }}><div className="cert-date">Issued: {certData.issueDate}</div></div>
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => window.print()} className="action-button primary" style={{ marginRight: '1rem' }}>
                  Print / Download PDF
                </button>
                <button type="button" onClick={() => setShowCertModal(false)} className="action-button secondary">
                  Close
                </button>
              </div>
            </>
          )}
        </dialog>
      </main>

      <Footer />
    </div>
  );
};

export default DashboardPage;
