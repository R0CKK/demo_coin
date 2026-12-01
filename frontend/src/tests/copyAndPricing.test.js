import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Economics & CCTS Copy Alignment (P1)', () => {
  it('page.js strips hackathon badge while preserving CCTS Offset Mechanism and ₹1,550–₹1,780/tCO₂e ledger specs', () => {
    const homeSrc = fs.readFileSync(path.resolve(__dirname, '../app/page.js'), 'utf-8');
    expect(homeSrc).not.toContain('Hack for Viksit Bharat');
    expect(homeSrc).not.toContain('Viksit Bharat 2026');
    expect(homeSrc).not.toContain('/banner.png');
    expect(homeSrc).toContain('CCTS Offset Mechanism');
    expect(homeSrc).toContain('1,550');
    expect(homeSrc).toContain('1,780');
    expect(homeSrc).not.toContain('₹650/coin');
    expect(homeSrc).not.toContain('₹640–₹680/coin');
  });

  it('CO2TrendChart.jsx does not multiply tCO2e by 10 for CarbonCoins', () => {
    const chartSrc = fs.readFileSync(path.resolve(__dirname, '../components/CO2TrendChart.jsx'), 'utf-8');
    expect(chartSrc).not.toMatch(/\* 10\b/);
  });
});
