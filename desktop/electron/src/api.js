export const API_BASE = window.tradehub?.apiBase || 'http://127.0.0.1:8765';

export const API = async (endpoint, opts = {}) => {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(opts.headers || {}),
  };
  
  const res = await fetch(url, {
    ...opts,
    headers,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API Error ${res.status}: ${text || res.statusText}`);
  }

  return res.json();
};
