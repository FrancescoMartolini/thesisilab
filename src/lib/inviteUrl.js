/**
 * Indirizzo pubblico di un invito.
 *   su thesisilab.com (o un suo sottodominio)  ->  https://<slug>.thesisilab.com
 *   altrove (workers.dev, locale)              ->  <origine>/i/<slug>
 * Il dominio arriva da VITE_INVITE_DOMAIN (impostato da `npm run build:worker`).
 */
export const INVITE_DOMAIN = (import.meta.env.VITE_INVITE_DOMAIN || "").toLowerCase();

// nomi che non possono diventare un invito (servono al sito o alla posta)
export const RESERVED_SUBDOMAINS = ["www", "admin", "api", "app", "mail", "email", "smtp", "ftp", "risposte", "i", "assets", "static", "cdn", "dev", "test", "staging", "shop", "blog"];

const onInviteDomain = () =>
  !!INVITE_DOMAIN && (location.hostname === INVITE_DOMAIN || location.hostname.endsWith("." + INVITE_DOMAIN));

export function inviteUrl(slug) {
  if (onInviteDomain()) return `${location.protocol}//${slug}.${INVITE_DOMAIN}`;
  return `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/i/${slug}`;
}

/** Su <slug>.thesisilab.com restituisce lo slug, altrimenti "" */
export function slugFromHost() {
  if (!INVITE_DOMAIN || !location.hostname.endsWith("." + INVITE_DOMAIN)) return "";
  const sub = location.hostname.slice(0, -(INVITE_DOMAIN.length + 1));
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(sub) && !RESERVED_SUBDOMAINS.includes(sub) ? sub : "";
}

export const inviteHostLabel = () => (onInviteDomain() ? `.${INVITE_DOMAIN}` : "");
