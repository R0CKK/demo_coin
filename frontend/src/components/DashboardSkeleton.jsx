'use client';

export default function DashboardSkeleton() {
  return (
    <div className="dashboard-container" aria-busy="true" aria-label="Loading portfolio...">
      {/* Header Skeleton */}
      <div className="skeleton-header-box">
        <div className="skeleton-line shimmer" style={{ width: '320px', height: '36px' }} />
        <div className="skeleton-line shimmer" style={{ width: '450px', height: '18px', marginTop: '10px' }} />
      </div>

      {/* Metric Cards Skeleton */}
      <div className="dashboard-cards" style={{ marginTop: '2rem' }}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="dashboard-card skeleton-card">
            <div className="skeleton-line shimmer" style={{ width: '60%', height: '16px', margin: '0 auto' }} />
            <div className="skeleton-line shimmer" style={{ width: '45%', height: '36px', margin: '14px auto 8px' }} />
            <div className="skeleton-line shimmer" style={{ width: '75%', height: '14px', margin: '0 auto' }} />
          </div>
        ))}
      </div>

      {/* Charts Grid Skeleton */}
      <div className="dashboard-charts-grid" style={{ marginTop: '2rem' }}>
        <div className="co2-trend-chart-card skeleton-card" style={{ height: '280px' }}>
          <div className="skeleton-line shimmer" style={{ width: '50%', height: '20px' }} />
          <div className="skeleton-line shimmer" style={{ width: '100%', height: '200px', marginTop: '1.5rem' }} />
        </div>
        <div className="species-donut-card skeleton-card" style={{ height: '280px' }}>
          <div className="skeleton-line shimmer" style={{ width: '50%', height: '20px' }} />
          <div className="skeleton-line shimmer" style={{ width: '100%', height: '200px', marginTop: '1.5rem' }} />
        </div>
      </div>

      {/* Table Skeleton */}
      <div className="portfolio-section skeleton-card" style={{ marginTop: '2rem' }}>
        <div className="skeleton-line shimmer" style={{ width: '30%', height: '24px', marginBottom: '1.5rem' }} />
        {[1, 2, 3].map((r) => (
          <div key={r} className="skeleton-row" style={{ display: 'flex', gap: '1rem', padding: '1rem 0' }}>
            <div className="skeleton-line shimmer" style={{ flex: 2, height: '20px' }} />
            <div className="skeleton-line shimmer" style={{ flex: 1.5, height: '20px' }} />
            <div className="skeleton-line shimmer" style={{ flex: 1, height: '20px' }} />
            <div className="skeleton-line shimmer" style={{ flex: 1, height: '20px' }} />
            <div className="skeleton-line shimmer" style={{ flex: 1, height: '20px' }} />
          </div>
        ))}
      </div>
    </div>
  );
}
