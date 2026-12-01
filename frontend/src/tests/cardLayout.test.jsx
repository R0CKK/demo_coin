import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import MetricCard from '../components/MetricCard';
import DashboardSkeleton from '../components/DashboardSkeleton';
import CO2TrendChart from '../components/CO2TrendChart';
import SpeciesDonut from '../components/SpeciesDonut';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

describe('Card UI Architecture & Accessibility (TDD)', () => {
  it('renders MetricCard as a semantic <article> with heading, value, caption, and highlight variant', () => {
    render(
      <MetricCard
        title="CarbonCoins Available"
        value="12.00 tCO2e"
        caption="Est. Value: ₹18,600"
        badge="1:1 tCO2e"
        highlight
      />
    );

    const article = screen.getByRole('article');
    expect(article).toBeDefined();
    expect(article.className).toContain('dashboard-card');
    expect(article.className).toContain('stat-card-highlight');
    expect(screen.getByRole('heading', { name: 'CarbonCoins Available' })).toBeDefined();
    expect(screen.getByText('12.00 tCO2e')).toBeDefined();
    expect(screen.getByText('Est. Value: ₹18,600')).toBeDefined();
    expect(screen.getByText('1:1 tCO2e')).toBeDefined();
  });

  it('renders DashboardSkeleton with 4 metric skeletons and chart card skeletons', () => {
    const { container } = render(<DashboardSkeleton />);
    expect(container.querySelectorAll('.dashboard-cards .dashboard-card.skeleton-card').length).toBe(4);
    expect(container.querySelector('.co2-trend-chart-card.skeleton-card')).not.toBeNull();
    expect(container.querySelector('.species-donut-card.skeleton-card')).not.toBeNull();
  });

  it('renders CO2TrendChart and SpeciesDonut cards with accessible chart titles', () => {
    render(
      <div>
        <CO2TrendChart currentTons={14.5} />
        <SpeciesDonut assets={[{ species: 'Neem', treeCount: 300 }, { species: 'Teak', treeCount: 200 }]} />
      </div>
    );

    expect(screen.getByRole('heading', { name: /Annual CO₂ Sequestration Growth/i })).toBeDefined();
    expect(screen.getByRole('heading', { name: /Tree Species Canopy Composition/i })).toBeDefined();
    expect(screen.getByText('+14.5 Tons/yr')).toBeDefined();
    expect(screen.getByText('500 Trees')).toBeDefined();
  });

  it('uses semantic <article> cards in HomePage, AboutPage, and DashboardPage', () => {
    const homeSrc = fs.readFileSync(path.resolve(__dirname, '../app/page.js'), 'utf-8');
    const aboutSrc = fs.readFileSync(path.resolve(__dirname, '../app/about/page.js'), 'utf-8');
    const dashSrc = fs.readFileSync(path.resolve(__dirname, '../app/dashboard/page.js'), 'utf-8');

    expect((homeSrc.match(/<article\b/g) || []).length).toBeGreaterThanOrEqual(2);
    expect((aboutSrc.match(/<article\b/g) || []).length).toBe(3);
    expect(dashSrc).toContain('<MetricCard');
    expect((dashSrc.match(/<article\b/g) || []).length).toBe(4);
  });

  it('defines bordered white cards on a neutral canvas with subgrid/stretch alignment and black text in globals.css', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf-8');

    expect(css).toContain('--background: #f8fafc');
    expect(css).toContain('--foreground: #000000');
    expect(css).toContain('--card-border: #e2e8f0');
    expect(css).toContain('grid-template-rows: subgrid');
    expect(css).toContain('grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr)');
    expect(css).not.toContain('--foreground: #ededed');
  });
});
