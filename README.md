# Service Operations Dashboard

A calm, one-page operations dashboard built over 30 days of daily usage data (1–30 Oct 2026) for 8 services. Designed so an operations lead can open it in the morning and answer *"Does anything need my attention today?"* in seconds.

## Run instructions

Requires Node.js 18+.

```bash
npm install && npm start
```

`npm start` builds the React frontend into `dist/` and starts Express on **http://localhost:3000**, serving both the API and the built UI.

For local development with hot reload:

```bash
# Terminal 1: API server on http://localhost:3000
npm run dev:api

# Terminal 2: Vite dev server on http://localhost:5173 (proxies /api to :3000)
npm run dev
```

## Tests

```bash
npm test
```

Runs Vitest against `tests/cleaning.test.js`, `tests/summary.test.js`, and `tests/api.test.js` (Supertest hits `server/app.js` directly without binding a port).

## Deploying to Netlify

The Express app in `server/app.js` is wrapped as a Netlify Function via `netlify/functions/api.js` (`serverless-http`), and `netlify.toml` builds `dist/`, bundles `data/**`, and proxies `/api/*` to the function.

1. Push the repository to GitHub.
2. In Netlify, choose **Add new site → Import an existing project** and select the repo.
3. Netlify reads `netlify.toml` automatically (`npm run build`, publish `dist`, functions `netlify/functions`). Click **Deploy site**.

Local `npm install && npm start` continues to work unchanged.

## API overview

All data is loaded and cleaned once at startup in `server/app.js`.

- `GET /api/data?service=<name>&from=<YYYY-MM-DD>&to=<YYYY-MM-DD>` — Cleaned daily rows (all query params optional). Returns `400` JSON errors for unknown services, malformed dates, or `from > to`.
- `GET /api/summary?service=<name>` — Per-service summary comparing the final 7 days in the dataset (`2026-10-24` to `2026-10-30`) against the 7 days before (`2026-10-17` to `2026-10-23`). Reference dates come from the data itself, not the current clock.
  - `errorRateLast7`, `errorRatePrev7`, `errorRateChangePp`, `errorRateRelChange` (weighted `sum(errors) / sum(requests)`)
  - `avgP95Last7` (excluding `null` values)
  - `costLast7`, `costPrev7`, and excluded invalid cost day counts
  - `status`: `"worse"` if error rate rose by >50% relative **and** ≥0.3 percentage points; `"better"` if it fell by the same thresholds; else `"stable"`.
- `GET /api/quality` — Returns the cleaning report (`issue`, `service`, `date`, `action`) plus raw and clean row counts.

## Data problems found and how I handled them

All cleaning lives in `server/cleaning.js` as a pure function `clean(rows)` that returns `{ rows, report }` without mutating its input. After cleaning, the dataset contains **8 services × 30 days = 240 rows**.

| Problem | Where | What I did |
| --- | --- | --- |
| Exact duplicate row | `payments-api` on `2026-10-12` (identical row appears twice) | Kept one copy, dropped the duplicate, and recorded it in the report. |
| Negative cost | `search` on `2026-10-09` (`cost_usd = -130.28`; Oct 7–8 are `$121.68` / `$133.76`, Oct 10–11 are `$71.05` / `$77.72`) | Treated as invalid: set `cost_usd` to `null` and excluded it from cost totals. Did **not** flip the sign or guess a replacement. |
| Missing `p95_ms` (`null`) | `media-resize` on `2026-10-05` and `auth-api` on `2026-10-15` | Kept both rows (requests and errors are valid), excluded `null` from latency averages, and never treated `null` as `0`. |
| Mislabelled service name **(judgement call)** | `Payments-API` on `2026-10-19` (`588,035` req, `737` err, `46` ms, `$147.03`, `ap-south-1`) | Relabelled to `web-gateway`. Simply lowercasing it would have created a conflicting second `payments-api` row on `2026-10-19`. Instead, I implemented an explicit rule: if a name matches a known service only case-insensitively, that `(date, service)` already exists, **exactly one** other known service is missing that date, and the row's median-relative distance (`requests`, `p95_ms`, `cost_usd`) is closer to the missing service (`web-gateway` median: ~`583k` req, `44` ms, `$145`) than to the colliding service (`payments-api` median: ~`90k` req, `179` ms, `$89`), reassign it. Otherwise, quarantine the row and surface it in the report. |
| Defensive checks | General | Drop rows missing/invalid `date` or `service`, normalise casing/whitespace when there is no collision, quarantine conflicting duplicates, and flag rows where `errors > requests`. |

All handled items are also surfaced inside the collapsed **Data quality notes** section at the bottom of the dashboard.

## Headline numbers and why they help

1. **Highest error rate (last 7 days) + change vs previous 7 days** — Immediately surfaces which service is failing most and whether it is a fresh regression or steady-state noise.
2. **Slowest service by avg p95 (last 7 days)** — Catches user-facing latency degradation that doesn't trigger HTTP errors (while excluding `null` telemetry days so gaps don't masquerade as fast responses).
3. **Total cost (last 7 days vs previous 7 days)** — Spots unexpected spend swings early before month-end billing, while disclosing any invalid cost days excluded from the sum.

## What I skipped

- TypeScript, state-management libraries, CSS frameworks, and monorepo tooling (kept the stack minimal with plain JS/ESM and vanilla CSS).
- Database persistence, authentication, and background ingestion (the JSON file is loaded and cleaned once at startup).
- Multiple extra charts (latency/cost time series) and CSV export — kept the page focused on one clear daily error-rate chart for a 10-minute morning check-in.
- Server-side caching headers, pagination, and container/CI config.

## One thing I would change with more time

I would go back to the data owner and confirm what actually produced the `Payments-API` row on `2026-10-19` instead of inferring that it belongs to `web-gateway`. Even though the request volume, latency, cost, and missing date all line up cleanly, relabelling telemetry in code is a judgement call—if two services had overlapped or drifted in traffic, an automated heuristic could hide an upstream pipeline bug rather than fixing it.

## Note on tooling

I used an AI coding agent to help scaffold, implement, and test this project, and reviewed the cleaning rules, metric calculations, and final output against the actual dataset.
