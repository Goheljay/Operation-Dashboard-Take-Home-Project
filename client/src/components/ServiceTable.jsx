import React from 'react';
import { formatCount, formatMs, formatPct, formatUsd, formatWindow } from '../format.js';

const STATUS_LABEL = {
  worse: 'Worse',
  better: 'Better',
  stable: 'Stable',
};

export default function ServiceTable({ services, windows, searchQuery, onSearchChange }) {
  const query = searchQuery.trim().toLowerCase();
  const filtered = query
    ? services.filter((s) => s.service.toLowerCase().includes(query))
    : services;

  return (
    <section className="panel" aria-label="Service breakdown">
      <div className="panel-header">
        <div>
          <h2>Per-service summary</h2>
          <p className="panel-subtitle">
            Last 7 days ({formatWindow(windows?.last7)}) vs previous 7 days (
            {formatWindow(windows?.prev7)})
          </p>
        </div>
        <div className="search-box">
          <label htmlFor="service-search" className="sr-only">
            Filter services by name
          </label>
          <input
            id="service-search"
            type="search"
            placeholder="Filter services…"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          No services match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th className="num">Requests (7d)</th>
                <th className="num">Error rate (prev → last)</th>
                <th className="num">Avg p95</th>
                <th className="num">Cost (prev → last)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((svc) => (
                <tr key={svc.service} className={svc.status === 'worse' ? 'row-worse' : ''}>
                  <td className="svc-name">
                    {svc.service}
                    {svc.region && <span className="svc-region">{svc.region}</span>}
                  </td>
                  <td className="num">{formatCount(svc.requestsLast7)}</td>
                  <td className="num">
                    <span className="muted">{formatPct(svc.errorRatePrev7)}</span>
                    <span className="arrow"> → </span>
                    <strong>{formatPct(svc.errorRateLast7)}</strong>
                  </td>
                  <td className="num">
                    {formatMs(svc.avgP95Last7)}
                    {svc.excludedP95DaysLast7 > 0 && (
                      <span className="cell-note" title="Null latency day excluded">
                        *
                      </span>
                    )}
                  </td>
                  <td className="num">
                    <span className="muted">{formatUsd(svc.costPrev7)}</span>
                    <span className="arrow"> → </span>
                    <strong>{formatUsd(svc.costLast7)}</strong>
                    {svc.excludedCostDays > 0 && (
                      <span className="cell-note" title="Invalid cost day excluded">
                        *
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={`badge badge-${svc.status}`}>
                      {STATUS_LABEL[svc.status] ?? svc.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
