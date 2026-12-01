import { describe, it, expect } from 'vitest';
import {
  aggregateDashboardMetrics,
  calculateTradePayout,
  generateCertificateData
} from '../lib/portfolioHelper';

describe('Portfolio & Dashboard State Management (1:1 tCO2e)', () => {
  const sampleAssets = [
    { id: 'ast_1', status: 'VERIFIED', co2OffsetTons: 6.37, carbonCoinsEarned: 6.37, treeCount: 500 },
    { id: 'ast_2', status: 'VERIFIED', co2OffsetTons: 8.13, carbonCoinsEarned: 8.13, treeCount: 200 },
    { id: 'ast_3', status: 'MANUAL_REVIEW', co2OffsetTons: 0, carbonCoinsEarned: 0, treeCount: 300 },
    { id: 'ast_4', status: 'BLOCKED', co2OffsetTons: 0, carbonCoinsEarned: 0, treeCount: 100 }
  ];

  it('aggregates verified parcels, manual review count, and fractional tCO2e accurately', () => {
    const metrics = aggregateDashboardMetrics(sampleAssets, 14.5);
    expect(metrics.verifiedAssetsCount).toBe(2);
    expect(metrics.pendingDocumentsCount).toBe(1);
    expect(metrics.totalCo2OffsetTons).toBe(14.5);
    expect(metrics.totalTrees).toBe(1100);
    expect(metrics.carbonCoins).toBe(14.5);
  });

  it('calculates fractional tCO2e retirement payout and validates balance', () => {
    const trade = calculateTradePayout(2.5, 1550, 14.5);
    expect(trade.valid).toBe(true);
    expect(trade.payoutINR).toBe(3875);
    expect(trade.remainingCoins).toBe(12);

    const overTrade = calculateTradePayout(20, 1550, 14.5);
    expect(overTrade.valid).toBe(false);
    expect(overTrade.error).toContain('Insufficient');
  });

  it('generates verifiable certificate metadata with batch serial', () => {
    const cert = generateCertificateData({
      userName: 'Raghav Sharma',
      totalCo2Tons: 14.5,
      totalTrees: 700,
      serialNumber: 'IN-CC-2026-MH-000101'
    });
    expect(cert.serialNumber).toBe('IN-CC-2026-MH-000101');
    expect(cert.totalCo2Tons).toBe(14.5);
  });
});
