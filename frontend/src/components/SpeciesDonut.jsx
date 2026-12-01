'use client';

export default function SpeciesDonut({ assets = [] }) {
  // Aggregate species counts from assets
  const counts = {};
  if (assets.length > 0) {
    assets.forEach((a) => {
      const sp = a.species || 'Mixed Native';
      counts[sp] = (counts[sp] || 0) + (Number(a.treeCount) || 100);
    });
  } else {
    counts['Neem'] = 200;
    counts['Teak'] = 150;
    counts['Bamboo'] = 100;
  }

  const entries = Object.entries(counts);
  const totalTrees = entries.reduce((acc, [, val]) => acc + val, 0);

  const colors = [
    '#2e7d32', // dark green
    '#4caf50', // medium green
    '#81c784', // light green
    '#a5d6a7', // soft green
    '#ffd54f', // yellow/gold
    '#ffb74d'  // orange
  ];

  // Calculate arc slices
  let accumulatedPercent = 0;
  const slices = entries.map(([name, count], idx) => {
    const percent = totalTrees > 0 ? (count / totalTrees) * 100 : 0;
    const slice = {
      name,
      count,
      percent: Number(percent.toFixed(1)),
      color: colors[idx % colors.length],
      offsetPercent: accumulatedPercent
    };
    accumulatedPercent += percent;
    return slice;
  });

  const radius = 60;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="species-donut-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">Tree Species Canopy Composition</h3>
          <p className="chart-subtitle">Biomass Diversity Across Registered Parcels</p>
        </div>
        <div className="chart-stat-badge">
          <span className="badge-highlight">{totalTrees.toLocaleString()} Trees</span>
        </div>
      </div>

      <div className="donut-content-layout">
        <div className="donut-chart-wrapper">
          <svg
            viewBox="0 0 160 160"
            className="donut-svg"
            role="img"
            aria-label="Tree species breakdown donut chart"
          >
            {/* Background ring */}
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="transparent"
              stroke="#f0f0f0"
              strokeWidth="20"
            />

            {/* Slices */}
            {slices.map((s, idx) => {
              const strokeDasharray = `${(s.percent / 100) * circumference} ${circumference}`;
              const strokeDashoffset = -((s.offsetPercent / 100) * circumference);

              return (
                <circle
                  key={idx}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="transparent"
                  stroke={s.color}
                  strokeWidth="20"
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                  transform="rotate(-90 80 80)"
                  style={{
                    transition: 'stroke-dasharray 0.6s ease, stroke-dashoffset 0.6s ease'
                  }}
                />
              );
            })}

            {/* Inner Center Label */}
            <text
              x="80"
              y="74"
              textAnchor="middle"
              fontSize="16"
              fontWeight="bold"
              fill="var(--primary-green)"
            >
              {totalTrees.toLocaleString()}
            </text>
            <text
              x="80"
              y="92"
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#000000"
            >
              Trees
            </text>
          </svg>
        </div>

        {/* Legend */}
        <div className="donut-legend-list">
          {slices.map((s, idx) => (
            <div key={idx} className="donut-legend-item">
              <span
                className="legend-dot"
                style={{ backgroundColor: s.color }}
              />
              <div className="legend-info">
                <span className="legend-name">{s.name}</span>
                <span className="legend-sub">
                  {s.count.toLocaleString()} trees ({s.percent}%)
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
