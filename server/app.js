import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { clean } from './cleaning.js';
import { computeSummary } from './summary.js';

const CURRENT_DIR =
  typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

const DEFAULT_DATA_PATH =
  [
    path.resolve(CURRENT_DIR, '../data/service-usage.json'),
    path.resolve(process.cwd(), 'data/service-usage.json'),
  ].find((candidate) => fs.existsSync(candidate)) ??
  path.resolve(process.cwd(), 'data/service-usage.json');

const DIST_DIR = path.resolve(CURRENT_DIR, '../dist');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateParam(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function createApp({ rawRows, dataPath = DEFAULT_DATA_PATH } = {}) {
  // Load and clean dataset once at startup instead of on every request.
  const sourceRows = rawRows ?? JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  const { rows: cleanRows, report: qualityReport } = clean(sourceRows);

  const availableServices = [...new Set(cleanRows.map((r) => r.service))].sort((a, b) =>
    a.localeCompare(b),
  );
  const serviceSet = new Set(availableServices);

  const dates = [...new Set(cleanRows.map((r) => r.date))].sort();
  const minDate = dates[0] ?? null;
  const maxDate = dates[dates.length - 1] ?? null;

  const app = express();

  function validateServiceParam(req, res) {
    const raw = req.query.service;
    if (raw === undefined || raw === '' || raw === 'all') return { value: null };
    if (typeof raw !== 'string') {
      res.status(400).json({ error: 'Invalid "service" query parameter.' });
      return { error: true };
    }
    const normalized = raw.trim().toLowerCase();
    if (!serviceSet.has(normalized)) {
      res.status(400).json({
        error: `Unknown service "${raw}". Valid services: ${availableServices.join(', ')}.`,
      });
      return { error: true };
    }
    return { value: normalized };
  }

  app.get('/api/data', (req, res) => {
    const serviceResult = validateServiceParam(req, res);
    if (serviceResult.error) return;

    const { from, to } = req.query;

    if (from !== undefined && from !== '') {
      if (!isValidDateParam(from)) {
        res.status(400).json({
          error: `Invalid "from" date "${from}". Expected format YYYY-MM-DD.`,
        });
        return;
      }
    }

    if (to !== undefined && to !== '') {
      if (!isValidDateParam(to)) {
        res.status(400).json({
          error: `Invalid "to" date "${to}". Expected format YYYY-MM-DD.`,
        });
        return;
      }
    }

    const fromDate = from || null;
    const toDate = to || null;

    if (fromDate && toDate && fromDate > toDate) {
      res.status(400).json({
        error: `Invalid date range: "from" (${fromDate}) must be on or before "to" (${toDate}).`,
      });
      return;
    }

    const filtered = cleanRows.filter((row) => {
      if (serviceResult.value && row.service !== serviceResult.value) return false;
      if (fromDate && row.date < fromDate) return false;
      if (toDate && row.date > toDate) return false;
      return true;
    });

    res.json({
      rows: filtered,
      services: availableServices,
      dateRange: { min: minDate, max: maxDate },
      filters: { service: serviceResult.value, from: fromDate, to: toDate },
    });
  });

  app.get('/api/summary', (req, res) => {
    const serviceResult = validateServiceParam(req, res);
    if (serviceResult.error) return;

    const summary = computeSummary(cleanRows, serviceResult.value);
    res.json({
      ...summary,
      availableServices,
      selectedService: serviceResult.value,
    });
  });

  app.get('/api/quality', (_req, res) => {
    res.json({
      report: qualityReport,
      rawRowCount: sourceRows.length,
      cleanRowCount: cleanRows.length,
    });
  });

  // Unknown API routes return JSON 404 rather than falling through to index.html.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built React app when dist/ exists (created by `npm run build` / `npm start`).
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.use((req, res, next) => {
      if (req.method !== 'GET') {
        next();
        return;
      }
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return app;
}

const app = createApp();
export default app;
