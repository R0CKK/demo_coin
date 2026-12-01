'use client';

import { useState } from 'react';
import { api } from '../lib/api';
import { showToast } from './Toast';

export default function FpoPoolingCard({ assets = [], clusters = [], onClusterUpdated }) {
  const [clusterForm, setClusterForm] = useState({
    name: '',
    fpoCode: '',
    district: 'Nagpur',
    state: 'Maharashtra'
  });
  const [clusterResult, setClusterResult] = useState(null);
  const [poolingBusy, setPoolingBusy] = useState(false);

  const handleCreateAndPoolCluster = async (e) => {
    e.preventDefault();
    const verifiedIds = assets.filter((a) => a.status === 'VERIFIED').map((a) => a.id);
    if (verifiedIds.length === 0) {
      showToast('You need at least one VERIFIED parcel to pool into an FPO cluster.', 'warning');
      return;
    }
    const name = (clusterForm.name || '').trim();
    const fpoCode = (clusterForm.fpoCode || '').trim();
    if (!name || !fpoCode) {
      showToast('Enter both Cluster Name and FPO Code.', 'warning');
      return;
    }
    setPoolingBusy(true);
    try {
      const created = await api.createCluster({
        name,
        fpoCode,
        district: clusterForm.district || 'Nagpur',
        state: clusterForm.state || 'Maharashtra'
      });
      const assigned = await api.assignParcelsToCluster(created.cluster.id, verifiedIds);
      setClusterResult(assigned);
      showToast(`Pooled ${assigned.memberCount} parcel(s): +${assigned.upliftPct}% uncertainty uplift!`, 'success');
      if (onClusterUpdated) {
        await onClusterUpdated();
      }
    } catch (err) {
      showToast(err.message || 'FPO pooling failed', 'error');
    } finally {
      setPoolingBusy(false);
    }
  };

  return (
    <section className="fpo-pooling-card" aria-labelledby="fpo-pooling-heading">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.8rem' }}>
        <div>
          <h2 id="fpo-pooling-heading" style={{ fontSize: '1.35rem', color: 'var(--dark-green)', marginBottom: '0.25rem' }}>
            Village FPO / Panchayat Spatial Pooling
          </h2>
          <p style={{ fontSize: '0.92rem', color: '#334155', margin: 0 }}>
            Pool smallholder parcels into a 5–25 ha cooperative block to reduce empirical AlphaEarth U90% uncertainty from 40% to 23.21%–23.62%.
          </p>
        </div>
        {clusters.length > 0 && (
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1b5e20', background: '#dcfce7', padding: '0.3rem 0.7rem', borderRadius: '999px' }}>
            {clusters.length} Active Cluster{clusters.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <form onSubmit={handleCreateAndPoolCluster}>
        <div className="fpo-form-grid">
          <div>
            <label htmlFor="fpo-cluster-name" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.25rem' }}>
              Cluster Name
            </label>
            <input
              id="fpo-cluster-name"
              type="text"
              className="form-input"
              placeholder="Katol Gram Panchayat FPO"
              value={clusterForm.name}
              onChange={(e) => setClusterForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="fpo-cluster-code" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.25rem' }}>
              FPO Code
            </label>
            <input
              id="fpo-cluster-code"
              type="text"
              className="form-input"
              placeholder="KATOL-FPO-01"
              value={clusterForm.fpoCode}
              onChange={(e) => setClusterForm((p) => ({ ...p, fpoCode: e.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="fpo-cluster-district" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.25rem' }}>
              District
            </label>
            <input
              id="fpo-cluster-district"
              type="text"
              className="form-input"
              value={clusterForm.district}
              onChange={(e) => setClusterForm((p) => ({ ...p, district: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              type="submit"
              className="action-button primary"
              disabled={poolingBusy}
              style={{ width: '100%' }}
            >
              {poolingBusy ? 'Calculating Uplift...' : 'Pool Into Village FPO Cluster'}
            </button>
          </div>
        </div>
      </form>

      {clusterResult && (
        <div className="fpo-uplift-banner" role="status" aria-live="polite">
          <div>
            <strong style={{ color: '#14532d' }}>
              {clusterResult.cluster?.name} ({clusterResult.memberCount} verified plot{clusterResult.memberCount === 1 ? '' : 's'}, {clusterResult.aggregateHa} ha pooled)
            </strong>
            <div style={{ fontSize: '0.88rem', color: '#334155', marginTop: '0.2rem' }}>
              Solo U90: <strong>{clusterResult.soloUncertaintyPct}%</strong> → Pooled U90: <strong>{clusterResult.pooledUncertaintyPct}%</strong> | Solo: {clusterResult.soloTotalTco2eYr} → Pooled: <strong>{clusterResult.pooledTotalTco2eYr} tCO2e/yr</strong>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#15803d' }}>
              +{clusterResult.upliftPct}% Uplift
            </div>
            <div style={{ fontSize: '0.82rem', color: '#166534' }}>
              +{clusterResult.upliftTco2eYr} tCO2e/yr unlocked
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
