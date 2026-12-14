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
