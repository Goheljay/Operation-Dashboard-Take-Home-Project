export function formatPct(rate, digits = 2) {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return '—';
  return `${(rate * 100).toFixed(digits)}%`;
}

export function formatPp(pp) {
  if (pp === null || pp === undefined || Number.isNaN(pp)) return '—';
  const sign = pp > 0 ? '+' : '';
  return `${sign}${pp.toFixed(2)} pp`;
}

export function formatRel(rel) {
  if (rel === null || rel === undefined || Number.isNaN(rel)) return '';
  const sign = rel > 0 ? '+' : '';
  return `${sign}${Math.round(rel * 100)}%`;
}

export function formatMs(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  return `${Math.round(ms)} ms`;
}

export function formatUsd(amount) {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCount(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const [, month, day] = dateStr.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(day)} ${months[Number(month) - 1] ?? month}`;
}

export function formatWindow(window) {
  if (!window?.from || !window?.to) return '—';
  return `${formatShortDate(window.from)}–${formatShortDate(window.to)}`;
}
