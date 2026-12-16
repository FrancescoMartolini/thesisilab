// Indirizzo del backend. Vuoto = stesso dominio (deploy su Cloudflare).
// Se il sito gira altrove (es. GitHub Pages), imposta VITE_API_BASE=https://thesisilab.<account>.workers.dev
// Il pacchetto per un dominio esterno la imposta all'avvio (setApiBase) con l'indirizzo di thesisilab.com.
export let API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
export const setApiBase = (url) => { API_BASE = String(url || "").replace(/\/$/, ""); };

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.code = body?.error;
    this.body = body;
  }
}

export async function api(path, { method = "GET", body, token, raw } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API_BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (raw && res.ok) return res;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const getEvent = (slug) => api(`/api/events/${encodeURIComponent(slug)}`);
export const sendRsvp = (slug, payload) => api(`/api/rsvp/${encodeURIComponent(slug)}`, { method: "POST", body: payload });

// upload di un file binario (immagini dell'Admin)
export async function uploadBlob(path, blob, token) {
  const res = await fetch(API_BASE + path, {
    method: "POST", body: blob,
    headers: { "Content-Type": blob.type, Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}
