const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function median(values) {
  const cleanVals = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  if (cleanVals.length === 0) return null;
  const mid = Math.floor(cleanVals.length / 2);
  return cleanVals.length % 2 === 1
    ? cleanVals[mid]
    : (cleanVals[mid - 1] + cleanVals[mid]) / 2;
}

/**
 * Relative distance between a row's numeric profile and a service's median profile.
 * Using relative error prevents high-magnitude fields (requests) from drowning out
 * lower-magnitude fields (p95_ms, cost_usd).
 */
function profileDistance(row, baseline) {
  const fields = ['requests', 'p95_ms', 'cost_usd'];
  let total = 0;
  let count = 0;

  for (const field of fields) {
    const val = row[field];
    const med = baseline[field];
    if (
      typeof val !== 'number' ||
      !Number.isFinite(val) ||
      val < 0 ||
      typeof med !== 'number' ||
      med <= 0
    ) {
      continue;
    }
    total += Math.abs(val - med) / med;
    count += 1;
  }

  return count > 0 ? total / count : Number.POSITIVE_INFINITY;
}

function buildBaseline(rows) {
  return {
    requests: median(rows.map((r) => r.requests)),
    p95_ms: median(rows.map((r) => r.p95_ms)),
    cost_usd: median(rows.map((r) => r.cost_usd)),
  };
}

function isExactDuplicate(a, b) {
  return (
    a.date === b.date &&
    a.service === b.service &&
    a.region === b.region &&
    a.requests === b.requests &&
    a.errors === b.errors &&
    a.p95_ms === b.p95_ms &&
    a.cost_usd === b.cost_usd
  );
}

/**
 * Pure data-cleaning pipeline.
 * Returns { rows, report } without mutating the input array or row objects.
 */
export function clean(rawRows) {
  if (!Array.isArray(rawRows)) {
    throw new TypeError('clean(rows) expects an array of row objects');
  }

  const report = [];
  const validShapeRows = [];

  // 1. Defensive validation: drop rows missing date/service or with invalid dates.
  for (const raw of rawRows) {
    if (!raw || typeof raw !== 'object') {
      report.push({
        issue: 'invalid_row',
        service: null,
        date: null,
        action: 'Dropped non-object row.',
      });
      continue;
    }

    const rawDate = typeof raw.date === 'string' ? raw.date.trim() : '';
    const rawService = typeof raw.service === 'string' ? raw.service.trim() : '';

    if (!rawDate || !isValidDateString(rawDate)) {
      report.push({
        issue: 'missing_or_invalid_date',
        service: rawService || null,
        date: rawDate || null,
        action: 'Dropped row because date is missing or not a valid YYYY-MM-DD value.',
      });
      continue;
    }

    if (!rawService) {
      report.push({
        issue: 'missing_service',
        service: null,
        date: rawDate,
        action: 'Dropped row because service name is missing.',
      });
      continue;
    }

    validShapeRows.push({
      ...raw,
      date: rawDate,
      rawService,
      service: rawService,
    });
  }

  // Identify canonical services from rows already written in lowercase form.
  const knownServices = new Set();
  const canonicalRowsByService = new Map();
  const canonicalDatesByService = new Map();
  const canonicalKeys = new Set();

  for (const row of validShapeRows) {
    const lower = row.rawService.toLowerCase();
    if (row.rawService === lower) {
      knownServices.add(lower);
      canonicalKeys.add(`${row.date}|${lower}`);
      if (!canonicalRowsByService.has(lower)) {
        canonicalRowsByService.set(lower, []);
        canonicalDatesByService.set(lower, new Set());
      }
      canonicalRowsByService.get(lower).push(row);
      canonicalDatesByService.get(lower).add(row.date);
    }
  }

  // 2. Normalise casing where safe, or relabel/quarantine colliding case mismatches.
  // Explicit judgement-call rule for mislabelled rows (e.g. "Payments-API" on 2026-10-19):
  // If a name only matches a known service case-insensitively AND (date, canonicalService)
  // already exists AND exactly one other known service is missing that date AND the row's
  // metrics are closer to that missing service's medians, reassign it; otherwise quarantine.
  const resolvedRows = [];

  for (const row of validShapeRows) {
    const lower = row.rawService.toLowerCase();

    if (row.rawService === lower) {
      resolvedRows.push(row);
      continue;
    }

    if (!knownServices.has(lower)) {
      resolvedRows.push({ ...row, service: lower });
      report.push({
        issue: 'normalised_service',
        service: lower,
        date: row.date,
        action: `Normalised service name "${row.rawService}" to "${lower}".`,
      });
      continue;
    }

    if (!canonicalKeys.has(`${row.date}|${lower}`)) {
      resolvedRows.push({ ...row, service: lower });
      report.push({
        issue: 'normalised_service',
        service: lower,
        date: row.date,
        action: `Normalised service name "${row.rawService}" to "${lower}" (no collision on ${row.date}).`,
      });
      continue;
    }

    // Collision case: find other known services missing this exact date.
    const missingServices = [...knownServices].filter(
      (svc) => svc !== lower && !canonicalDatesByService.get(svc).has(row.date),
    );

    if (missingServices.length === 1) {
      const candidate = missingServices[0];
      const collidingBaseline = buildBaseline(canonicalRowsByService.get(lower));
      const candidateBaseline = buildBaseline(canonicalRowsByService.get(candidate));

      const distToColliding = profileDistance(row, collidingBaseline);
      const distToCandidate = profileDistance(row, candidateBaseline);

      if (distToCandidate < distToColliding) {
        resolvedRows.push({ ...row, service: candidate });
        report.push({
          issue: 'mislabelled_service',
          service: candidate,
          date: row.date,
          action:
            `Relabelled "${row.rawService}" to "${candidate}" (judgement call): ` +
            `"${lower}" already exists on ${row.date}, "${candidate}" is the only service missing ${row.date}, ` +
            `and the row's metrics match "${candidate}" far more closely ` +
            `(relative distance ${distToCandidate.toFixed(2)} vs ${distToColliding.toFixed(2)} to "${lower}").`,
        });
        continue;
      }
    }

    report.push({
      issue: 'quarantined_service_collision',
      service: row.rawService,
      date: row.date,
      action:
        `Quarantined row "${row.rawService}" on ${row.date}: "${lower}" already has a row ` +
        `and could not be unambiguously reassigned to another service.`,
    });
  }

  // 3. Deduplicate by (date, service).
  const seen = new Map();
  const dedupedRows = [];

  for (const row of resolvedRows) {
    const key = `${row.date}|${row.service}`;
    if (!seen.has(key)) {
      const cleanCopy = {
        date: row.date,
        service: row.service,
        region: row.region ?? null,
        requests: row.requests,
        errors: row.errors,
        p95_ms: row.p95_ms === undefined ? null : row.p95_ms,
        cost_usd: row.cost_usd === undefined ? null : row.cost_usd,
      };
      seen.set(key, cleanCopy);
      dedupedRows.push(cleanCopy);
      continue;
    }

    const existing = seen.get(key);
    if (isExactDuplicate(existing, row)) {
      report.push({
        issue: 'duplicate',
        service: row.service,
        date: row.date,
        action: `Removed exact duplicate row for ${row.service} on ${row.date}; kept one copy.`,
      });
    } else {
      report.push({
        issue: 'duplicate_conflict',
        service: row.service,
        date: row.date,
        action: `Quarantined conflicting duplicate row for ${row.service} on ${row.date}; kept the first occurrence.`,
      });
    }
  }

  // 4. Value-level validation and flags (never invent missing/invalid values).
  const cleanedRows = dedupedRows.map((row) => {
    const next = { ...row };

    if (typeof next.cost_usd === 'number' && next.cost_usd < 0) {
      report.push({
        issue: 'negative_cost',
        service: next.service,
        date: next.date,
        action: `Set negative cost_usd (${next.cost_usd}) to null and excluded it from cost totals.`,
      });
      next.cost_usd = null;
    }

    if (next.p95_ms === null) {
      report.push({
        issue: 'missing_p95',
        service: next.service,
        date: next.date,
        action: 'Kept row for request/error totals; excluded null p95_ms from latency averages.',
      });
    }

    if (
      typeof next.errors === 'number' &&
      typeof next.requests === 'number' &&
      next.errors > next.requests
    ) {
      report.push({
        issue: 'errors_exceed_requests',
        service: next.service,
        date: next.date,
        action: `Flagged anomalous row where errors (${next.errors}) > requests (${next.requests}).`,
      });
    }

    return next;
  });

  cleanedRows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));

  return { rows: cleanedRows, report };
}
