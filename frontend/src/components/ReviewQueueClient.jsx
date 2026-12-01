'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Navbar from './Navbar';
import Footer from './Footer';
import { api } from '../lib/api';
import { showToast } from './Toast';

export default function ReviewQueueClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [queue, setQueue] = useState([]);
  const [notesById, setNotesById] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [reverifyResult, setReverifyResult] = useState(null);

  const loadQueue = useCallback(async () => {
    const me = await api.getMe();
    if (!me) {
      router.push('/login');
      return;
    }
    if (me.role !== 'reviewer' && me.role !== 'admin') {
      setAuthorized(false);
      setLoading(false);
      return;
    }
    setAuthorized(true);
    try {
      const items = await api.getReviewQueue();
      setQueue(items);
    } catch (err) {
      showToast(err.message || 'Unable to load review queue', 'error');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDecision = async (parcelId, decision) => {
    setBusyId(parcelId);
    try {
      const res = await api.submitReviewDecision(parcelId, {
        decision,
        notes: notesById[parcelId] || ''
      });
      if (decision === 'APPROVED' && res.batch?.serial_id) {
        showToast(`Approved & minted ${res.batch.tco2e_issued} tCO2e (${res.batch.serial_id})`, 'success');
      } else {
        showToast(`Parcel marked ${res.status}`, 'info');
      }
      await loadQueue();
    } catch (err) {
      showToast(err.message || 'Review decision failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTriggerReverify = async (simulatedNdviDrop) => {
    setBusyId('reverify');
    try {
      const res = await api.runReverify(
        simulatedNdviDrop !== undefined ? { simulatedNdviDrop } : {}
      );
      setReverifyResult(res);
      showToast(`Checked ${res.checkedCount} verified parcel(s); flagged ${res.flaggedParcels.length}.`, 'info');
      await loadQueue();
    } catch (err) {
      showToast(err.message || 'Re-verification failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page-container">
      <Navbar />
      <main id="main-content" className="main-content">
        <div className="dashboard-container">
          <div className="dashboard-header" style={{ textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h1 className="dashboard-title">MRV Reviewer Queue</h1>
                <p className="dashboard-subtitle">
                  Audit MANUAL_REVIEW and REVERSAL_FLAGGED parcels before serialized CarbonCoin issuance or batch freezing.
                </p>
              </div>
              {authorized && (
                <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={() => handleTriggerReverify()}
                    disabled={busyId === 'reverify'}
                  >
                    {busyId === 'reverify' ? 'Checking NDVI...' : 'Run Annual Re-Verification'}
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    style={{ background: '#b45309', color: '#ffffff' }}
                    onClick={() => handleTriggerReverify(-0.25)}
                    disabled={busyId === 'reverify'}
                  >
                    Simulate Demo NDVI Reversal (-0.25)
                  </button>
                  <Link href="/dashboard" className="action-button primary">Back to Dashboard</Link>
                </div>
              )}
            </div>
          </div>

          <div className="dashboard-content">
            {loading ? (
              <div className="wizard-card"><p>Loading reviewer queue...</p></div>
            ) : !authorized ? (
              <div className="wizard-card" style={{ textAlign: 'center' }}>
                <h2>Reviewer or Admin role required</h2>
                <p style={{ margin: '1rem 0' }}>
                  Sign in with a reviewer account (e.g., <code>reviewer@carboncoin.in</code>) to inspect and approve flagged parcels.
                </p>
                <Link href="/dashboard" className="action-button primary">Return to Dashboard</Link>
              </div>
            ) : (
              <div className="portfolio-section">
                {reverifyResult && (
                  <div className="mrv-panel" style={{ marginBottom: '1.2rem' }}>
                    <strong>Re-Verification Summary:</strong> Checked {reverifyResult.checkedCount} verified parcel(s), flagged {reverifyResult.flaggedParcels.length} reversal(s).
                  </div>
                )}

                {queue.length === 0 ? (
                  <div className="empty-assets-box">
                    <p>No parcels currently pending manual review or reversal investigation.</p>
                  </div>
                ) : (
                  <div tabIndex={0} role="region" aria-labelledby="review-queue-caption" className="table-wrapper">
                    <table className="assets-table">
                      <caption id="review-queue-caption" style={{ textAlign: 'left', fontWeight: 700, marginBottom: '0.8rem' }}>
                        Pending MRV Queue ({queue.length})
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Owner &amp; Parcel</th>
                          <th scope="col">Status &amp; Flags</th>
                          <th scope="col">Provisional tCO2e/yr</th>
                          <th scope="col">Reviewer Notes</th>
                          <th scope="col">Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {queue.map((item) => {
                          const bal = item.carbon_balance_json || {};
                          const provisional = Number(bal.provisionalCreditableTco2eYr ?? bal.netCreditableTco2eYr ?? 0);
                          return (
                            <tr key={item.id}>
                              <th scope="row" style={{ textAlign: 'left', fontWeight: 600 }}>
                                <div>{item.owner_name}</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 400 }}>
                                  {item.species} • {Number(item.verified_area_ha || 0).toFixed(2)} ha ({item.district}, {item.state})
                                </div>
                              </th>
                              <td>
                                <span className={`mrv-badge ${item.status === 'REVERSAL_FLAGGED' ? 'blocked' : 'review'}`}>
                                  {item.status}
                                </span>
                                <div className="mrv-flags-row">
                                  {(item.flags || []).map((f) => (
                                    <span key={f} className="mrv-flag-pill">{f}</span>
                                  ))}
                                </div>
                              </td>
                              <td><strong>{provisional} tCO2e</strong></td>
                              <td>
                                <label htmlFor={`notes-${item.id}`} className="visually-hidden">Reviewer notes</label>
                                <input
                                  id={`notes-${item.id}`}
                                  type="text"
                                  className="upload-input"
                                  placeholder="Optional audit notes..."
                                  value={notesById[item.id] || ''}
                                  onChange={(e) => setNotesById({ ...notesById, [item.id]: e.target.value })}
                                />
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <button
                                    type="button"
                                    className="action-button primary"
                                    disabled={busyId === item.id}
                                    onClick={() => handleDecision(item.id, 'APPROVED')}
                                  >
                                    Approve &amp; Mint
                                  </button>
                                  <button
                                    type="button"
                                    className="action-button logout-btn"
                                    disabled={busyId === item.id}
                                    onClick={() => handleDecision(item.id, 'BLOCKED')}
                                  >
                                    Block
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
