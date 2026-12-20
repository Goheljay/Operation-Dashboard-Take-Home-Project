import React from 'react';
import { formatPct, formatPp, formatRel } from '../format.js';

export default function AlertBanner({ services }) {
  if (!services || services.length === 0) return null;

  const worse = services.filter((s) => s.status === 'worse');

  if (worse.length === 0) {
    return (
      <section className="alert-banner alert-ok" role="status" aria-live="polite">
        <div className="alert-title">Nothing needs attention</div>
        <p className="alert-detail">
          No service had a significant error-rate increase over the last 7 days.
        </p>
      </section>
    );
  }

  return (
    <section className="alert-banner alert-warn" role="alert" aria-live="polite">
      <div className="alert-title">
        {worse.length === 1
          ? '1 service needs attention'
          : `${worse.length} services need attention`}
      </div>
      <ul className="alert-list">
        {worse.map((svc) => (
          <li key={svc.service}>
            <strong>{svc.service}</strong>: error rate {formatPct(svc.errorRatePrev7, 1)} →{' '}
            {formatPct(svc.errorRateLast7, 1)} over the last week (
            {formatPp(svc.errorRateChangePp)}, {formatRel(svc.errorRateRelChange)})
          </li>
        ))}
      </ul>
    </section>
  );
}
