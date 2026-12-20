async function fetchJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body;
}

export function fetchData({ service, from, to } = {}) {
  const params = new URLSearchParams();
  if (service) params.set('service', service);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return fetchJson(`/api/data${qs ? `?${qs}` : ''}`);
}

export function fetchSummary({ service } = {}) {
  const params = new URLSearchParams();
  if (service) params.set('service', service);
  const qs = params.toString();
  return fetchJson(`/api/summary${qs ? `?${qs}` : ''}`);
}

export function fetchQuality() {
  return fetchJson('/api/quality');
}
