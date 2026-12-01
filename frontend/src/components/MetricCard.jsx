'use client';

export default function MetricCard({
  title,
  value,
  caption,
  badge,
  highlight = false,
  captionTone = 'default',
}) {
  return (
    <article className={`dashboard-card${highlight ? ' stat-card-highlight' : ''}`}>
      <header className="metric-card-header">
        <h3>{title}</h3>
        {badge ? <span className="metric-card-badge">{badge}</span> : null}
      </header>

      <p className="card-value">{value}</p>

      {caption ? (
        <small className={`metric-card-caption${captionTone === 'accent' ? ' is-accent' : ''}`}>
          {caption}
        </small>
      ) : (
        <span />
      )}
    </article>
  );
}
