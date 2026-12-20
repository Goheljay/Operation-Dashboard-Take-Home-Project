import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { clean } from '../server/cleaning.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataPath = path.resolve(__dirname, '../data/service-usage.json');
const rawData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));

describe('clean() on actual service-usage.json', () => {
  const { rows, report } = clean(rawData);

  it('produces exactly 8 services x 30 days = 240 rows', () => {
    expect(rows).toHaveLength(240);
    const services = new Set(rows.map((r) => r.service));
    const dates = new Set(rows.map((r) => r.date));
    expect(services.size).toBe(8);
    expect(dates.size).toBe(30);
    expect(services.has('Payments-API')).toBe(false);
  });

  it('removes exact duplicate payments-api 2026-10-12 row so exactly one remains', () => {
    const matches = rows.filter(
      (r) => r.service === 'payments-api' && r.date === '2026-10-12',
    );
    expect(matches).toHaveLength(1);
    expect(
      report.some(
        (e) =>
          e.issue === 'duplicate' &&
          e.service === 'payments-api' &&
          e.date === '2026-10-12',
      ),
    ).toBe(true);
  });

  it('sets negative search cost on 2026-10-09 to null and reports it (never flips sign)', () => {
    const row = rows.find((r) => r.service === 'search' && r.date === '2026-10-09');
    expect(row).toBeDefined();
    expect(row.cost_usd).toBeNull();
    expect(
      report.some(
        (e) =>
          e.issue === 'negative_cost' &&
          e.service === 'search' &&
          e.date === '2026-10-09' &&
          e.action.includes('-130.28'),
      ),
    ).toBe(true);
  });

  it('keeps rows with null p95_ms and reports them', () => {
    const mediaRow = rows.find(
      (r) => r.service === 'media-resize' && r.date === '2026-10-05',
    );
    const authRow = rows.find(
      (r) => r.service === 'auth-api' && r.date === '2026-10-15',
    );
    expect(mediaRow).toBeDefined();
    expect(mediaRow.p95_ms).toBeNull();
    expect(mediaRow.requests).toBeGreaterThan(0);

    expect(authRow).toBeDefined();
    expect(authRow.p95_ms).toBeNull();
    expect(authRow.requests).toBeGreaterThan(0);

    expect(
      report.filter((e) => e.issue === 'missing_p95').map((e) => `${e.service}|${e.date}`).sort(),
    ).toEqual(['auth-api|2026-10-15', 'media-resize|2026-10-05']);
  });

  it('relabels Payments-API on 2026-10-19 to web-gateway with no conflicting payments-api row', () => {
    const paymentsOct19 = rows.filter(
      (r) => r.service === 'payments-api' && r.date === '2026-10-19',
    );
    const gatewayOct19 = rows.filter(
      (r) => r.service === 'web-gateway' && r.date === '2026-10-19',
    );
    expect(paymentsOct19).toHaveLength(1);
    expect(paymentsOct19[0].requests).toBe(95398);

    expect(gatewayOct19).toHaveLength(1);
    expect(gatewayOct19[0].requests).toBe(588035);
    expect(gatewayOct19[0].p95_ms).toBe(46);
    expect(gatewayOct19[0].cost_usd).toBe(147.03);

    expect(
      report.some(
        (e) =>
          e.issue === 'mislabelled_service' &&
          e.service === 'web-gateway' &&
          e.date === '2026-10-19',
      ),
    ).toBe(true);
  });

  it('does not mutate the input dataset', () => {
    const negRow = rawData.find(
      (r) => r.service === 'search' && r.date === '2026-10-09',
    );
    expect(negRow.cost_usd).toBe(-130.28);
  });
});

describe('clean() defensive checks on small fixtures', () => {
  it('drops rows missing date or service and flags errors > requests', () => {
    const fixture = [
      { date: '', service: 'auth-api', region: 'us-east-1', requests: 100, errors: 1, p95_ms: 50, cost_usd: 10 },
      { date: '2026-10-01', service: '  ', region: 'us-east-1', requests: 100, errors: 1, p95_ms: 50, cost_usd: 10 },
      { date: '2026-10-01', service: ' Auth-Api ', region: 'us-east-1', requests: 100, errors: 120, p95_ms: 50, cost_usd: 10 },
    ];
    const { rows, report } = clean(fixture);
    expect(rows).toHaveLength(1);
    expect(rows[0].service).toBe('auth-api');
    expect(report.some((e) => e.issue === 'missing_or_invalid_date')).toBe(true);
    expect(report.some((e) => e.issue === 'missing_service')).toBe(true);
    expect(report.some((e) => e.issue === 'normalised_service')).toBe(true);
    expect(report.some((e) => e.issue === 'errors_exceed_requests')).toBe(true);
  });

  it('quarantines colliding case-mismatched rows when reassignment is ambiguous', () => {
    const fixture = [
      { date: '2026-10-01', service: 'svc-a', region: 'r1', requests: 100, errors: 1, p95_ms: 50, cost_usd: 10 },
      { date: '2026-10-01', service: 'svc-b', region: 'r1', requests: 500, errors: 5, p95_ms: 20, cost_usd: 40 },
      { date: '2026-10-01', service: 'svc-c', region: 'r1', requests: 300, errors: 3, p95_ms: 80, cost_usd: 25 },
      { date: '2026-10-02', service: 'svc-a', region: 'r1', requests: 105, errors: 1, p95_ms: 52, cost_usd: 11 },
      // Both svc-b and svc-c are missing 2026-10-02 -> ambiguous, must quarantine.
      { date: '2026-10-02', service: 'Svc-A', region: 'r1', requests: 505, errors: 5, p95_ms: 21, cost_usd: 41 },
    ];
    const { rows, report } = clean(fixture);
    expect(rows).toHaveLength(4);
    expect(
      report.some(
        (e) =>
          e.issue === 'quarantined_service_collision' &&
          e.service === 'Svc-A' &&
          e.date === '2026-10-02',
      ),
    ).toBe(true);
  });

  it('normalises a casing variant when there is no collision on that date', () => {
    const fixture = [
      { date: '2026-10-01', service: 'payments-api', region: 'r1', requests: 100, errors: 1, p95_ms: 100, cost_usd: 20 },
      { date: '2026-10-02', service: 'Payments-API', region: 'r1', requests: 110, errors: 2, p95_ms: 105, cost_usd: 21 },
    ];
    const { rows, report } = clean(fixture);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.service === 'payments-api')).toBe(true);
    expect(report.some((e) => e.issue === 'normalised_service')).toBe(true);
  });
});
