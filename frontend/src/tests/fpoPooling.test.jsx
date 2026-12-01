import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import FpoPoolingCard from '../components/FpoPoolingCard';
import { api } from '../lib/api';

describe('FPO / Panchayat Spatial Pooling Card', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('isLoggedIn', 'true');
    localStorage.setItem('authToken', 'fake-jwt');
  });

  it('creates an FPO cluster and assigns verified parcels to display pooled uncertainty uplift', async () => {
    const sampleAssets = [
      {
        id: '33333333-3333-4333-8333-333333333333',
        species: 'Teak',
        status: 'VERIFIED',
        landArea: 3.5,
        verifiedAreaHa: 1.416,
        co2Offset: 12.0,
        carbonCoins: 12.0,
        district: 'Nagpur',
        state: 'Maharashtra'
      }
    ];
    const onUpdated = vi.fn();

    const createSpy = vi.spyOn(api, 'createCluster').mockResolvedValue({
      cluster: {
        id: '88888888-8888-4888-8888-000000000001',
        name: 'Katol Gram FPO',
        fpoCode: 'KATOL-FPO-01',
        district: 'Nagpur',
        state: 'Maharashtra',
        memberCount: 0,
        aggregateHa: 0
      }
    });
    const assignSpy = vi.spyOn(api, 'assignParcelsToCluster').mockResolvedValue({
      cluster: { id: '88888888-8888-4888-8888-000000000001', name: 'Katol Gram FPO', fpoCode: 'KATOL-FPO-01' },
      memberCount: 1,
      aggregateHa: 6.4,
      soloUncertaintyPct: 40,
      pooledUncertaintyPct: 23.62,
      soloTotalTco2eYr: 12.0,
      pooledTotalTco2eYr: 15.276,
      upliftTco2eYr: 3.276,
      upliftPct: 27.3
    });

    render(<FpoPoolingCard assets={sampleAssets} clusters={[]} onClusterUpdated={onUpdated} />);

    fireEvent.change(screen.getByLabelText(/Cluster Name/i), { target: { value: 'Katol Gram FPO' } });
    fireEvent.change(screen.getByLabelText(/FPO Code/i), { target: { value: 'KATOL-FPO-01' } });
    fireEvent.click(screen.getByRole('button', { name: /Pool Into Village FPO Cluster/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
      expect(assignSpy).toHaveBeenCalledWith(
        '88888888-8888-4888-8888-000000000001',
        ['33333333-3333-4333-8333-333333333333']
      );
      expect(onUpdated).toHaveBeenCalled();
      expect(screen.getByText(/\+27\.3% Uplift/)).toBeDefined();
      expect(screen.getByRole('status').textContent).toContain('23.62%');
    });
  });
});
