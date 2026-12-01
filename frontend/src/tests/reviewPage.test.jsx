import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ReviewQueueClient from '../components/ReviewQueueClient';
import { api } from '../lib/api';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/review'
}));

describe('MRV Reviewer Queue Page (/review)', () => {
  beforeEach(() => {
    pushMock.mockReset();
    localStorage.clear();
    localStorage.setItem('isLoggedIn', 'true');
    localStorage.setItem('authToken', 'fake-jwt');
  });

  it('renders pending MANUAL_REVIEW parcels and triggers Approve decision for reviewers', async () => {
    vi.spyOn(api, 'getMe').mockResolvedValue({
      id: 'rev_1',
      name: 'MRV Reviewer',
      email: 'reviewer@carboncoin.in',
      role: 'reviewer',
      isIdentityVerified: true,
      carbonCoins: 0
    });
    vi.spyOn(api, 'getReviewQueue').mockResolvedValue([
      {
        id: 'parcel_1',
        owner_name: 'Raghav Sharma',
        species: 'neem',
        declared_tree_count: 500,
        verified_area_ha: 1.416,
        district: 'Nagpur',
        state: 'Maharashtra',
        status: 'MANUAL_REVIEW',
        flags: ['FLAG_STAC_NO_HANSEN_5YR'],
        carbon_balance_json: { provisionalCreditableTco2eYr: 6.37 }
      }
    ]);
    const decisionSpy = vi.spyOn(api, 'submitReviewDecision').mockResolvedValue({
      success: true,
      parcelId: 'parcel_1',
      status: 'VERIFIED',
      batch: { serial_id: 'IN-CC-2026-MH-001001', tco2e_issued: 6.37 }
    });

    render(<ReviewQueueClient />);

    await waitFor(() => {
      expect(screen.getByText(/Raghav Sharma/)).toBeDefined();
      expect(screen.getByText(/FLAG_STAC_NO_HANSEN_5YR/)).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Approve & Mint/i }));

    await waitFor(() => {
      expect(decisionSpy).toHaveBeenCalledWith('parcel_1', {
        decision: 'APPROVED',
        notes: ''
      });
    });
  });

  it('blocks non-reviewer accounts from accessing the review queue', async () => {
    vi.spyOn(api, 'getMe').mockResolvedValue({
      id: 'farmer_1',
      name: 'Farmer',
      role: 'farmer',
      isIdentityVerified: true
    });

    render(<ReviewQueueClient />);

    await waitFor(() => {
      expect(screen.getByText(/Reviewer or Admin role required/i)).toBeDefined();
    });
  });

  it('triggers one-click NDVI reversal simulation (-0.25) for live MRV demos', async () => {
    vi.spyOn(api, 'getMe').mockResolvedValue({
      id: 'rev_1',
      name: 'MRV Reviewer',
      role: 'reviewer',
      isIdentityVerified: true
    });
    vi.spyOn(api, 'getReviewQueue').mockResolvedValue([]);
    const revSpy = vi.spyOn(api, 'runReverify').mockResolvedValue({
      checkedCount: 1,
      flaggedParcels: [{ id: 'parcel_demo', species: 'Teak', dropDelta: -0.25 }]
    });

    render(<ReviewQueueClient />);
    const simBtn = await screen.findByRole('button', { name: /Simulate Demo NDVI Reversal/i });
    fireEvent.click(simBtn);

    await waitFor(() => {
      expect(revSpy).toHaveBeenCalledWith({ simulatedNdviDrop: -0.25 });
    });
  });
});
