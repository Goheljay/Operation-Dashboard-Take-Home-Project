import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatShortDate } from '../format.js';

// Calm palette where "search" stands out clearly in crimson so the alert spike is obvious.
const SERVICE_COLORS = {
  search: '#c2410c',
  reports: '#64748b',
  'media-resize': '#0f766e',
  'payments-api': '#4f46e5',
  notifications: '#7c3aed',
  'auth-api': '#2563eb',
  ledger: '#475569',
  'web-gateway': '#15803d',
};

const FALLBACK_COLORS = [
  '#2563eb',
  '#0f766e',
  '#64748b',
  '#7c3aed',
  '#4f46e5',
  '#15803d',
  '#c2410c',
  '#475569',
];

function getServiceColor(service, idx) {
  return SERVICE_COLORS[service] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
}

export default function ErrorChart({ rows, selectedService, worseServices }) {
  const worseSet = useMemo(() => new Set(worseServices || []), [worseServices]);

  const { chartData, series } = useMemo(() => {
    const byDate = new Map();
    const svcSet = new Set();

    for (const row of rows) {
      svcSet.add(row.service);
      if (!byDate.has(row.date)) {
        byDate.set(row.date, { date: row.date });
      }
      const ratePct =
        row.requests > 0 ? Number(((row.errors / row.requests) * 100).toFixed(3)) : null;
      byDate.get(row.date)[row.service] = ratePct;
    }

    const sortedDates = [...byDate.keys()].sort();
    return {
      chartData: sortedDates.map((d) => byDate.get(d)),
      series: [...svcSet].sort((a, b) => a.localeCompare(b)),
    };
  }, [rows]);

  return (
    <section className="panel" aria-label="Daily error rate chart">
      <div className="panel-header">
        <div>
          <h2>Daily error rate</h2>
          <p className="panel-subtitle">
            {selectedService
              ? `Showing ${selectedService}`
              : 'All services (worse services highlighted)'}
          </p>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="empty-state">No data points for the selected filters.</div>
      ) : (
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData} margin={{ top: 8, right: 20, left: 0, bottom: 4 }}>
              <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                tick={{ fill: '#6b7280', fontSize: 12 }}
                axisLine={{ stroke: '#d1d5db' }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={(v) => `${v}%`}
                tick={{ fill: '#6b7280', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={48}
              />
              <Tooltip
                labelFormatter={formatShortDate}
                formatter={(value, name) => [`${Number(value).toFixed(2)}%`, name]}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  fontSize: '13px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              {series.map((svc, idx) => {
                const isEmphasized = Boolean(selectedService) || worseSet.has(svc);
                return (
                  <Line
                    key={svc}
                    type="monotone"
                    dataKey={svc}
                    name={svc}
                    stroke={getServiceColor(svc, idx)}
                    strokeWidth={isEmphasized ? 2.5 : 1.5}
                    strokeOpacity={isEmphasized ? 1 : 0.6}
                    dot={Boolean(selectedService) ? { r: 2.5 } : false}
                    activeDot={{ r: 4 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
