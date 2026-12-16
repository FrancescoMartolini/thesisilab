/**
 * Indirizzo pubblico di un invito.
 *   build con VITE_INVITE_DOMAIN (npm run build:worker / deploy)  ->  https://<slug>.thesisilab.com
 *     anche se l'Admin è aperto da workers.dev: il link da mandare è sempre quello sul dominio
 *   sviluppo in locale (localhost, 127.0.0.1) o build senza dominio ->  <origine>/i/<slug>
 */
export const INVITE_DOMAIN = (import.meta.env.VITE_INVITE_DOMAIN || "").toLowerCase();

// nomi che non possono diventare un invito (servono al sito o alla posta)
export const RESERVED_SUBDOMAINS = ["www", "admin", "api", "app", "mail", "email", "smtp", "ftp", "risposte", "i", "assets", "static", "cdn", "dev", "test", "staging", "shop", "blog"];

const isLocal = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname);
const useSubdomains = () => !!INVITE_DOMAIN && !isLocal();

export function inviteUrl(slug) {
  if (useSubdomains()) return `https://${slug}.${INVITE_DOMAIN}`;
  return `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/i/${slug}`;
}

/** Su <slug>.thesisilab.com restituisce lo slug, altrimenti "" */
export function slugFromHost() {
  if (!INVITE_DOMAIN || !location.hostname.endsWith("." + INVITE_DOMAIN)) return "";
  const sub = location.hostname.slice(0, -(INVITE_DOMAIN.length + 1));
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(sub) && !RESERVED_SUBDOMAINS.includes(sub) ? sub : "";
}

export const inviteHostLabel = () => (useSubdomains() ? `.${INVITE_DOMAIN}` : "");

/**
 * Dominio esterno scritto nell'Admin -> "sofiaegiulio.it" (o "sito.it/matrimonio" se l'invito sta in una cartella).
 * "" se non è valido. Tenere allineato con normalizeDomain in worker/index.js.
 */
export function normalizeDomain(v) {
  const raw = String(v || "").trim().toLowerCase();
  if (!raw) return "";
  let u;
  try { u = new URL(/^[a-z]+:\/\//.test(raw) ? raw : `https://${raw}`); } catch { return ""; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  const host = u.hostname.replace(/\.$/, "");
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(host)) return "";
  if (INVITE_DOMAIN && (host === INVITE_DOMAIN || host.endsWith("." + INVITE_DOMAIN))) return "";
  const path = u.pathname.replace(/\/+$/, "");
  return host + (/^[a-z0-9/_.~-]*$/.test(path) ? path : "");
}

/** Link da mandare agli invitati: il dominio esterno se l'invito vive lì, altrimenti <slug>.thesisilab.com */
export function publicUrl(ev) {
  return ev?.hosting === "external" && ev.external_domain ? `https://${ev.external_domain}` : inviteUrl(ev.slug);
}

/** Indirizzo delle API per il pacchetto esterno: il dominio The Sisi Lab (in produzione) o l'origine dell'Admin */
export function apiOrigin() {
  const fromEnv = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (useSubdomains()) return `https://${INVITE_DOMAIN}`;
  return location.origin;
}
