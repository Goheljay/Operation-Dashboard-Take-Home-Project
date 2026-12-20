function shiftUtcDate(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Computes the 7-day comparison windows anchored on the latest date in the dataset
 * rather than the wall-clock date.
 */
export function getWindows(rows) {
  if (!rows.length) {
    return {
      last7: { from: null, to: null },
      prev7: { from: null, to: null },
    };
  }

  let maxDate = rows[0].date;
  for (const row of rows) {
    if (row.date > maxDate) maxDate = row.date;
  }

  return {
    last7: {
      from: shiftUtcDate(maxDate, -6),
      to: maxDate,
    },
    prev7: {
      from: shiftUtcDate(maxDate, -13),
      to: shiftUtcDate(maxDate, -7),
    },
  };
}

function inWindow(date, window) {
  return window.from !== null && date >= window.from && date <= window.to;
}

function sumErrorRate(rows) {
  let requests = 0;
  let errors = 0;
  for (const row of rows) {
    requests += Number.isFinite(row.requests) ? row.requests : 0;
    errors += Number.isFinite(row.errors) ? row.errors : 0;
  }
  return {
    requests,
    errors,
    errorRate: requests > 0 ? errors / requests : null,
  };
}

function averageP95(rows) {
  const valid = rows
    .map((r) => r.p95_ms)
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  const excludedDays = rows.length - valid.length;
  if (valid.length === 0) {
    return { avg: null, excludedDays };
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return { avg: sum / valid.length, excludedDays };
}

function sumCost(rows) {
  let total = 0;
  let validDays = 0;
  let excludedDays = 0;

  for (const row of rows) {
    if (typeof row.cost_usd === 'number' && Number.isFinite(row.cost_usd)) {
      total += row.cost_usd;
      validDays += 1;
    } else {
      excludedDays += 1;
    }
  }

  return {
    total: validDays > 0 ? Number(total.toFixed(2)) : null,
    excludedDays,
  };
}

/**
 * Classifies a service's error-rate change over the last 7 days vs previous 7 days.
 * Both a relative threshold (>50%) and an absolute threshold (>=0.3 percentage points)
 * must trigger so tiny services/baselines don't cause noisy alerts.
 */
export function classifyStatus(errorRateLast7, errorRatePrev7) {
  if (
    errorRateLast7 === null ||
    errorRatePrev7 === null ||
    errorRatePrev7 === 0
  ) {
    return 'stable';
  }

  const diffPp = (errorRateLast7 - errorRatePrev7) * 100;
  const relChange = (errorRateLast7 - errorRatePrev7) / errorRatePrev7;

  if (relChange > 0.5 && diffPp >= 0.3) return 'worse';
  if (relChange < -0.5 && diffPp <= -0.3) return 'better';
  return 'stable';
}

function summarizeService(service, serviceRows, windows) {
  const last7Rows = serviceRows.filter((r) => inWindow(r.date, windows.last7));
  const prev7Rows = serviceRows.filter((r) => inWindow(r.date, windows.prev7));

  const last7Err = sumErrorRate(last7Rows);
  const prev7Err = sumErrorRate(prev7Rows);
  const p95Last7 = averageP95(last7Rows);
  const costLast7 = sumCost(last7Rows);
  const costPrev7 = sumCost(prev7Rows);

  const errorRateChangePp =
    last7Err.errorRate !== null && prev7Err.errorRate !== null
      ? (last7Err.errorRate - prev7Err.errorRate) * 100
      : null;

  const errorRateRelChange =
    last7Err.errorRate !== null && prev7Err.errorRate !== null && prev7Err.errorRate > 0
      ? (last7Err.errorRate - prev7Err.errorRate) / prev7Err.errorRate
      : null;

  return {
    service,
    region: serviceRows[0]?.region ?? null,
    requestsLast7: last7Err.requests,
    requestsPrev7: prev7Err.requests,
    errorsLast7: last7Err.errors,
    errorsPrev7: prev7Err.errors,
    errorRateLast7: last7Err.errorRate,
    errorRatePrev7: prev7Err.errorRate,
    errorRateChangePp,
    errorRateRelChange,
    avgP95Last7: p95Last7.avg,
    excludedP95DaysLast7: p95Last7.excludedDays,
    costLast7: costLast7.total,
    costPrev7: costPrev7.total,
    excludedCostDaysLast7: costLast7.excludedDays,
    excludedCostDaysPrev7: costPrev7.excludedDays,
    excludedCostDays: costLast7.excludedDays + costPrev7.excludedDays,
    status: classifyStatus(last7Err.errorRate, prev7Err.errorRate),
  };
}

export function computeSummary(rows, serviceFilter = null) {
  const windows = getWindows(rows);
  const byService = new Map();

  for (const row of rows) {
    if (serviceFilter && row.service !== serviceFilter) continue;
    if (!byService.has(row.service)) {
      byService.set(row.service, []);
    }
    byService.get(row.service).push(row);
  }

  const services = [...byService.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((svc) => summarizeService(svc, byService.get(svc), windows));

  const worstServices = services.filter((s) => s.status === 'worse');

  const highestErrorService = services
    .filter((s) => s.errorRateLast7 !== null)
    .reduce(
      (best, cur) => (best === null || cur.errorRateLast7 > best.errorRateLast7 ? cur : best),
      null,
    );

  const slowestService = services
    .filter((s) => s.avgP95Last7 !== null)
    .reduce(
      (best, cur) => (best === null || cur.avgP95Last7 > best.avgP95Last7 ? cur : best),
      null,
    );

  const totalCostLast7 = Number(
    services.reduce((acc, s) => acc + (s.costLast7 ?? 0), 0).toFixed(2),
  );
  const totalCostPrev7 = Number(
    services.reduce((acc, s) => acc + (s.costPrev7 ?? 0), 0).toFixed(2),
  );
  const totalExcludedCostDays = services.reduce((acc, s) => acc + s.excludedCostDays, 0);

  return {
    windows,
    services,
    worstServices: worstServices.map((s) => s.service),
    headlines: {
      highestError: highestErrorService
        ? {
            service: highestErrorService.service,
            errorRateLast7: highestErrorService.errorRateLast7,
            errorRatePrev7: highestErrorService.errorRatePrev7,
            errorRateChangePp: highestErrorService.errorRateChangePp,
            errorRateRelChange: highestErrorService.errorRateRelChange,
            status: highestErrorService.status,
          }
        : null,
      slowest: slowestService
        ? {
            service: slowestService.service,
            avgP95Last7: slowestService.avgP95Last7,
            excludedP95DaysLast7: slowestService.excludedP95DaysLast7,
          }
        : null,
      totalCost: {
        last7: totalCostLast7,
        prev7: totalCostPrev7,
        change: Number((totalCostLast7 - totalCostPrev7).toFixed(2)),
        excludedDays: totalExcludedCostDays,
      },
    },
  };
}
