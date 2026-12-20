import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../server/app.js';

describe('API endpoints', () => {
  it('GET /api/data returns 240 cleaned rows with no Payments-API', async () => {
    const res = await request(app).get('/api/data');
    expect(res.status).toBe(200);
    expect(res.body.rows).toHaveLength(240);
    expect(res.body.services).toHaveLength(8);
    expect(res.body.services).not.toContain('Payments-API');
    expect(res.body.dateRange).toEqual({ min: '2026-10-01', max: '2026-10-30' });
  });

  it('GET /api/data filters by service and date range', async () => {
    const res = await request(app).get(
      '/api/data?service=search&from=2026-10-24&to=2026-10-30',
    );
    expect(res.status).toBe(200);
    expect(res.body.rows).toHaveLength(7);
    expect(res.body.rows.every((r) => r.service === 'search')).toBe(true);
    expect(res.body.rows[0].date).toBe('2026-10-24');
    expect(res.body.rows[6].date).toBe('2026-10-30');
  });

  it('GET /api/summary flags search as worse and no other service as worse', async () => {
    const res = await request(app).get('/api/summary');
    expect(res.status).toBe(200);
    expect(res.body.windows).toEqual({
      last7: { from: '2026-10-24', to: '2026-10-30' },
      prev7: { from: '2026-10-17', to: '2026-10-23' },
    });
    expect(res.body.services).toHaveLength(8);

    const worse = res.body.services.filter((s) => s.status === 'worse');
    expect(worse.map((s) => s.service)).toEqual(['search']);
    expect(res.body.worstServices).toEqual(['search']);
    expect(worse[0].errorRatePrev7).toBeCloseTo(0.00841, 4);
    expect(worse[0].errorRateLast7).toBeCloseTo(0.02695, 4);
  });

  it('GET /api/summary filters to a single service', async () => {
    const res = await request(app).get('/api/summary?service=web-gateway');
    expect(res.status).toBe(200);
    expect(res.body.services).toHaveLength(1);
    expect(res.body.services[0].service).toBe('web-gateway');
    expect(res.body.selectedService).toBe('web-gateway');
  });

  it('GET /api/quality returns cleaning report with all 4 known issues', async () => {
    const res = await request(app).get('/api/quality');
    expect(res.status).toBe(200);
    expect(res.body.rawRowCount).toBe(241);
    expect(res.body.cleanRowCount).toBe(240);

    const issues = res.body.report.map((entry) => entry.issue);
    expect(issues).toContain('duplicate');
    expect(issues).toContain('negative_cost');
    expect(issues).toContain('missing_p95');
    expect(issues).toContain('mislabelled_service');
  });

  it('returns 400 JSON error for unknown service', async () => {
    const res1 = await request(app).get('/api/summary?service=nonexistent');
    expect(res1.status).toBe(400);
    expect(res1.body.error).toMatch(/unknown service/i);

    const res2 = await request(app).get('/api/data?service=nope');
    expect(res2.status).toBe(400);
    expect(res2.body.error).toMatch(/unknown service/i);
  });

  it('returns 400 JSON error for malformed or inverted dates', async () => {
    const res1 = await request(app).get('/api/data?from=10-01-2026');
    expect(res1.status).toBe(400);
    expect(res1.body.error).toMatch(/invalid "from"/i);

    const res2 = await request(app).get('/api/data?to=2026-02-31');
    expect(res2.status).toBe(400);
    expect(res2.body.error).toMatch(/invalid "to"/i);

    const res3 = await request(app).get(
      '/api/data?from=2026-10-20&to=2026-10-10',
    );
    expect(res3.status).toBe(400);
    expect(res3.body.error).toMatch(/date range/i);
  });
});
