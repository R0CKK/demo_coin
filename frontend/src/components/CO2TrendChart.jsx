'use client';

import { useState } from 'react';

export default function CO2TrendChart({ currentTons = 12.0 }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  // Generate 12-month trend with realistic seasonal growth pattern
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const baseTons = Number(currentTons) || 12.0;

  // Monthly factors showing tree maturation over the annual cycle
  const monthlyFactors = [0.42, 0.48, 0.55, 0.61, 0.68, 0.74, 0.81, 0.86, 0.91, 0.94, 0.97, 1.0];
  const chartData = months.map((m, idx) => ({
    month: m,
    tons: Number((baseTons * monthlyFactors[idx]).toFixed(1)),
    coins: Math.round(baseTons * monthlyFactors[idx] * 10)
  }));

  const maxVal = Math.max(...chartData.map((d) => d.tons)) * 1.25 || 15;
  const width = 640;
  const height = 230;
  const padLeft = 45;
  const padRight = 30;
  const padTop = 25;
  const padBottom = 40;

  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;
  const xStep = chartWidth / (chartData.length - 1);

  const points = chartData.map((d, idx) => {
    const x = padLeft + idx * xStep;
    const y = padTop + chartHeight - (d.tons / maxVal) * chartHeight;
    return { x, y, ...d };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + chartHeight).toFixed(1)} L ${padLeft} ${(padTop + chartHeight).toFixed(1)} Z`;

  return (
    <div className="co2-trend-chart-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">Annual CO₂ Sequestration Growth</h3>
          <p className="chart-subtitle">12-Month Earth Observation Biomass Yield Curve</p>
        </div>
        <div className="chart-stat-badge">
          <span className="badge-highlight">+{baseTons} Tons/yr</span>
        </div>
      </div>

      <div className="chart-svg-wrapper">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="trend-chart-svg"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Annual CO2 Sequestration Growth Chart"
        >
          <defs>
            <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2e7d32" stopOpacity="0.35" />
              <stop offset="60%" stopColor="#4caf50" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#81c784" stopOpacity="0.0" />
            </linearGradient>
            <filter id="glowEffect" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#2e7d32" floodOpacity="0.3" />
            </filter>
          </defs>

          {/* Horizontal gridlines */}
          {[0.25, 0.5, 0.75, 1.0].map((ratio, i) => {
            const y = padTop + chartHeight * (1 - ratio);
            const val = (maxVal * ratio).toFixed(1);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e0e0e0"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#000000" fontWeight="600">
                  {val}t
                </text>
              </g>
            );
          })}

          {/* Area fill */}
          <path d={areaPath} fill="url(#areaGradient)" />

          {/* Trend line */}
          <path
            d={linePath}
            fill="none"
            stroke="#2e7d32"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#glowEffect)"
          />

          {/* Data Points */}
          {points.map((p, idx) => (
            <g
              key={idx}
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
              style={{ cursor: 'pointer' }}
            >
              {/* Invisible larger hit target for easy hovering */}
              <circle cx={p.x} cy={p.y} r="14" fill="transparent" />

              {/* Data point circle */}
              <circle
                cx={p.x}
                cy={p.y}
                r={hoveredIndex === idx ? '6' : '3.5'}
                fill={hoveredIndex === idx ? '#1b5e20' : '#2e7d32'}
                stroke="#ffffff"
                strokeWidth="2"
                style={{ transition: 'all 0.2s ease' }}
              />

              {/* Month label */}
              <text
                x={p.x}
                y={padTop + chartHeight + 20}
                textAnchor="middle"
                fontSize="11"
                fontWeight={hoveredIndex === idx ? 'bold' : '600'}
                fill={hoveredIndex === idx ? '#1b5e20' : '#000000'}
              >
                {p.month}
              </text>
            </g>
          ))}

          {/* Active Hover Tooltip */}
          {hoveredIndex !== null && points[hoveredIndex] && (
            <g transform={`translate(${points[hoveredIndex].x}, ${Math.max(points[hoveredIndex].y - 35, 15)})`}>
              <rect
                x="-42"
                y="-18"
                width="84"
                height="26"
                rx="6"
                fill="#1b5e20"
                filter="url(#glowEffect)"
              />
              <text x="0" y="-1" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">
                {points[hoveredIndex].tons} Tons
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
