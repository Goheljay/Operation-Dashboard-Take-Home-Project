import React from 'react';
import { formatMs, formatPct, formatPp, formatRel, formatUsd, formatWindow } from '../format.js';

export default function SummaryCards({ headlines, windows, selectedService }) {
  if (!headlines) return null;

  const { highestError, slowest, totalCost } = headlines;
  const isSingle = Boolean(selectedService);
  const costDelta = totalCost ? totalCost.last7 - totalCost.prev7 : 0;
  const costSign = costDelta > 0 ? '+' : costDelta < 0 ? '−' : '';
  const last7Label = formatWindow(windows?.last7);
  const prev7Label = formatWindow(windows?.prev7);

  return (
    <section className="kpi-grid" aria-label="Headline metrics">
      <article className={`kpi-card ${highestError?.status === 'worse' ? 'kpi-card-warn' : ''}`}>
        <div className="kpi-label">
          {isSingle ? 'Error rate (last 7d)' : 'Highest error rate (last 7d)'}
        </div>
        <div className="kpi-value">{formatPct(highestError?.errorRateLast7)}</div>
        <div className="kpi-meta">
          {highestError ? (
            <>
              {!isSingle && <span className="kpi-service">{highestError.service}</span>}
              <span>
                {formatPct(highestError.errorRatePrev7)} → {formatPct(highestError.errorRateLast7)} (
                {formatPp(highestError.errorRateChangePp)}
                {highestError.errorRateRelChange !== null
                  ? `, ${formatRel(highestError.errorRateRelChange)}`
                  : ''}
                )
              </span>
            </>
          ) : (
            <span>No data</span>
          )}
        </div>
      </article>

      <article className="kpi-card">
        <div className="kpi-label">
          {isSingle ? 'Avg p95 latency (last 7d)' : 'Slowest by avg p95 (last 7d)'}
        </div>
        <div className="kpi-value">{formatMs(slowest?.avgP95Last7)}</div>
        <div className="kpi-meta">
          {slowest ? (
            <>
              {!isSingle && <span className="kpi-service">{slowest.service}</span>}
              <span>
                {slowest.excludedP95DaysLast7 > 0
                  ? `${slowest.excludedP95DaysLast7} null day(s) excluded`
                  : `Across ${last7Label}`}
              </span>
            </>
          ) : (
            <span>No latency readings</span>
          )}
        </div>
      </article>

      <article className="kpi-card">
        <div className="kpi-label">
          {isSingle ? 'Cost (last 7d)' : 'Total cost (last 7d)'}
        </div>
        <div className="kpi-value">{formatUsd(totalCost?.last7)}</div>
        <div className="kpi-meta">
          <span>
            vs {formatUsd(totalCost?.prev7)} ({prev7Label}) · {costSign}
            {formatUsd(Math.abs(costDelta))}
          </span>
          {totalCost?.excludedDays > 0 && (
            <span className="kpi-note">
              {totalCost.excludedDays} invalid cost day(s) excluded
            </span>
          )}
        </div>
      </article>
    </section>
  );
}
