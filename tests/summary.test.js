import { describe, expect, it } from 'vitest';
import { classifyStatus, computeSummary, getWindows } from '../server/summary.js';

function makeDays(service, startDay, count, overrides = {}) {
  return Array.from({ length: count }, (_, idx) => {
    const day = String(startDay + idx).padStart(2, '0');
    return {
      date: `2026-10-${day}`,
      service,
      region: 'us-east-1',
      requests: 1000,
      errors: 10,
      p95_ms: 100,
      cost_usd: 10,
      ...overrides,
    };
  });
}

describe('getWindows()', () => {
  it('anchors last 7 and prev 7 on the latest dataset date, not today', () => {
    const rows = [
      { date: '2026-10-01' },
      { date: '2026-10-30' },
      { date: '2026-10-15' },
    ];
    expect(getWindows(rows)).toEqual({
      last7: { from: '2026-10-24', to: '2026-10-30' },
      prev7: { from: '2026-10-17', to: '2026-10-23' },
    });
  });
});

describe('classifyStatus()', () => {
  it('requires both >50% relative increase AND >=0.3pp absolute increase for worse', () => {
    // +100% relative, only +0.1pp -> stable
    expect(classifyStatus(0.002, 0.001)).toBe('stable');
    // +40% relative, +0.4pp -> stable
    expect(classifyStatus(0.014, 0.01)).toBe('stable');
    // +100% relative and +0.5pp -> worse
    expect(classifyStatus(0.01, 0.005)).toBe('worse');
    // -60% relative and -0.6pp -> better
    expect(classifyStatus(0.004, 0.01)).toBe('better');
  });
});

describe('computeSummary()', () => {
  it('excludes null p95_ms from latency averages instead of treating null as 0', () => {
    const rows = [
      ...makeDays('alpha', 17, 7, { p95_ms: 100 }),
      ...makeDays('alpha', 24, 5, { p95_ms: 200 }),
      ...makeDays('alpha', 29, 2, { p95_ms: null }),
    ];
    const summary = computeSummary(rows);
    expect(summary.services[0].avgP95Last7).toBe(200);
    expect(summary.services[0].excludedP95DaysLast7).toBe(2);
  });

  it('excludes null cost_usd from cost totals and reports excluded day counts', () => {
    const rows = [
      ...makeDays('alpha', 17, 6, { cost_usd: 10 }),
      ...makeDays('alpha', 23, 1, { cost_usd: null }),
      ...makeDays('alpha', 24, 5, { cost_usd: 20 }),
      ...makeDays('alpha', 29, 2, { cost_usd: null }),
    ];
    const summary = computeSummary(rows);
    const svc = summary.services[0];
    expect(svc.costPrev7).toBe(60);
    expect(svc.excludedCostDaysPrev7).toBe(1);
    expect(svc.costLast7).toBe(100);
    expect(svc.excludedCostDaysLast7).toBe(2);
    expect(svc.excludedCostDays).toBe(3);
  });

  it('uses weighted sum(errors)/sum(requests), not average of daily rates', () => {
    const rows = [
      ...makeDays('alpha', 17, 7, { requests: 1000, errors: 5 }),
      ...makeDays('alpha', 24, 6, { requests: 100, errors: 0 }),
      ...makeDays('alpha', 30, 1, { requests: 1000, errors: 100 }),
    ];
    const summary = computeSummary(rows);
    // Weighted: 100 / (600 + 1000) = 0.0625
    expect(summary.services[0].errorRateLast7).toBeCloseTo(100 / 1600, 6);
  });
});
