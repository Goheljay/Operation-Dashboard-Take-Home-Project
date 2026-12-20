import React from 'react';

const ISSUE_LABELS = {
  duplicate: 'Duplicate row',
  duplicate_conflict: 'Conflicting duplicate',
  negative_cost: 'Negative cost',
  missing_p95: 'Missing latency',
  mislabelled_service: 'Mislabelled service',
  normalised_service: 'Normalised name',
  quarantined_service_collision: 'Quarantined row',
  missing_or_invalid_date: 'Invalid date',
  missing_service: 'Missing service',
  errors_exceed_requests: 'Anomalous errors',
  invalid_row: 'Invalid row',
};

export default function QualityNotes({ quality }) {
  if (!quality) return null;

  const { report = [], rawRowCount, cleanRowCount } = quality;

  return (
    <details className="quality-notes">
      <summary>
        <span>Data quality notes</span>
        <span className="quality-summary-meta">
          {report.length} issue{report.length === 1 ? '' : 's'} handled ({rawRowCount} raw →{' '}
          {cleanRowCount} clean rows)
        </span>
      </summary>
      <div className="quality-body">
        {report.length === 0 ? (
          <p className="empty-inline">No data quality issues detected.</p>
        ) : (
          <ul className="quality-list">
            {report.map((entry, idx) => (
              <li key={`${entry.issue}-${entry.service}-${entry.date}-${idx}`}>
                <span className="quality-tag">
                  {ISSUE_LABELS[entry.issue] ?? entry.issue}
                </span>
                <span className="quality-ref">
                  {entry.service ?? 'unknown'} · {entry.date ?? 'unknown date'}
                </span>
                <span className="quality-action">{entry.action}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
