/**
 * Backend RSVP + Admin (Cloudflare Worker + D1).
 *
 * Pubblico
 *   GET    /api/events/:slug                    info evento (titolo, scadenza, aperto/chiuso)
 *   POST   /api/rsvp/:slug                      invio/aggiornamento risposta di un invitato
 * Admin di The Sisi Lab (thesisilab.com/admin) — dietro Cloudflare Access + header Authorization: Bearer <token>
 *   GET    /api/admin/session                   con Cloudflare Access: { token, email } senza password
 *   POST   /api/admin/login                     { password } -> { token }   (solo se Access NON è configurato, es. sviluppo locale)
 *   GET    /api/admin/events                    eventi visibili + conteggi
 *   GET    /api/admin/events/:slug/responses    tutte le risposte
 *   GET    /api/admin/events/:slug/export.csv   CSV (?sep=; per Excel italiano, ?sep=, per gli altri)
 *                                               ?view=people = una riga per persona, senza email (catering)
 *   DELETE /api/admin/events/:slug/responses/:id
 * Admin — solo password master (inviti creati da template, senza codice)
 *   POST   /api/admin/events                    { slug, title, template?, kind?, hosting?, external_domain? } -> crea una bozza + password area riservata
 *   GET    /api/admin/events/:slug              evento completo (contenuti del template)
 *   PUT    /api/admin/events/:slug              { title?, deadline?, config?, published?, hosting?, external_domain? }
 *   DELETE /api/admin/events/:slug              elimina evento, risposte e immagini
 *   POST   /api/admin/events/:slug/password     genera una nuova password per l'area riservata
 *   POST   /api/admin/events/:slug/assets       corpo = immagine (image/webp|jpeg|png) -> { url }
 *                                               kind "card" = bigliettino fisico: solo il modulo indirizzi, online da subito
 *   GET    /api/admin/map?center=lng,lat&zoom=z&w=640&h=440   immagine della mappa (Mapbox Static, senza segnaposti)
 *   GET    /api/admin/geocode?q=indirizzo        { lat, lng, label } dal nome/indirizzo di un luogo
 *   GET    /api/admin/route?points=lng,lat;lng,lat   percorso in auto tra i luoghi: { coords, legs: [{ distance, duration }] }
 *   POST   /api/admin/issues                    { type: feature|change|bug, title, description, page? } -> issue su GitHub { number, url }
 * Area riservata di un evento (thesisilab.com/risposte/<codice>) per la wedding planner — password, niente Cloudflare Access
 *   POST   /api/risposte/login                     { event, password } -> { token }
 *   GET    /api/risposte/events/:slug              evento (per le etichette delle domande)
 *   GET    /api/risposte/events/:slug/responses
 *   GET    /api/risposte/events/:slug/export.csv
 *   GET/PUT /api/risposte/events/:slug/seating      disposizione dei tavoli (anche sotto /api/admin): { plan, version }
 *   DELETE /api/risposte/events/:slug/responses/:id
 * Immagini
 *   GET    /api/assets/:id
 *
 * Tutto il resto viene servito dagli asset statici (sito React in /dist).
 *
 * Inviti su un dominio esterno (hosting "external"): l'Admin scarica un pacchetto statico che gli sposi caricano sul loro
 * dominio; quel pacchetto legge i contenuti e invia le risposte a queste stesse API. Per questo le tre API pubbliche
 * (events, rsvp, assets) rispondono a qualunque origine (CORS "*", senza cookie né credenziali): sono già pubbliche
 * per definizione, il CORS aperto non dà accesso a nulla in più. Le API Admin e dell'area riservata restano chiuse.
 *
 * Variabili / secret (wrangler secret put ...):
 *   ADMIN_PASSWORD   password master di The Sisi Lab: vede tutti gli eventi
 *   SESSION_SECRET   stringa casuale lunga per firmare i token di sessione
 *   ALLOWED_ORIGINS  (facoltativa) origini extra ammesse via CORS, separate da virgola
 *   MAPBOX_TOKEN     (facoltativa) token Mapbox per le mappe dei luoghi. Senza, l'invito mostra solo i pulsanti dei navigatori
 *   GITHUB_TOKEN     (facoltativa) token GitHub con permesso Issues: lettura e scrittura, per il pulsante «Suggerisci una modifica»
 *   GITHUB_REPO      (var) repository delle issue, "proprietario/nome"
 *   MAPBOX_STYLE     (var, facoltativa) stile della mappa "utente/id-stile" creato in Mapbox Studio. Vuoto = mapbox/streets-v12
 * Cloudflare Access (vars in wrangler.jsonc). Se ACCESS_AUD è impostato, ogni /api/admin/* richiede il JWT di Access:
 *   ACCESS_TEAM_DOMAIN  es. "thesisilab.cloudflareaccess.com"
 *   ACCESS_AUD          "Application Audience (AUD) Tag" dell'applicazione Access
 *   ADMIN_EMAILS        (facoltativa) email ammesse, separate da virgola: un secondo controllo oltre alla policy di Access
 */
import { cleanPerson, peopleTable, peopleText } from "../src/rsvp/catering.js";
import { shareMeta } from "../src/lib/shareMeta.js";
import { cleanPlan } from "../src/seating/plan.js";
import { ADDRESS_HEADER, ADDRESS_KEYS, ADDRESS_REQUIRED, ADDRESS_TEXTS, addressRow, CARD_KIND } from "../src/rsvp/address.js";


const SESSION_HOURS = 12;
const PBKDF2_ITERATIONS = 100000;
const RESERVED = new Set(["name", "email", "attending", "guests", "website", "people"]);
const TEMPLATES = new Set(["classic"]);          // template disponibili nell'Admin (src/templates/<nome>)
const KINDS = new Set(["rsvp", "site", CARD_KIND]);
const HOSTINGS = new Set(["thesisilab", "external"]);
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// nomi che non possono diventare un invito su <slug>.thesisilab.com (tenere allineato con src/lib/inviteUrl.js)
const RESERVED_SUBDOMAINS = new Set(["www", "admin", "api", "app", "mail", "email", "smtp", "ftp", "risposte", "i", "assets", "static", "cdn", "dev", "test", "staging", "shop", "blog"]);
const MAX_CONFIG = 64 * 1024;
const MAX_ASSET = 1.5 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);
// intestazioni leggibili nel CSV per i campi standard; i campi personalizzati usano il loro nome
const CSV_LABELS = { people: "Dettaglio persone", allergens: "Allergeni", diet: "Esigenze alimentari", message: "Messaggio", privacy: "Consenso privacy" };
const enc = new TextEncoder();

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const sub = inviteSubdomain(url, env);
    // es. www.thesisilab.com: il sito è nei file statici del Worker (dietro il dominio non c'è un altro server a cui passare la richiesta)
    if (sub === "origin") return url.pathname.startsWith("/api/") ? fetch(req) : env.ASSETS.fetch(req);
    // robots.txt degli inviti (e di workers.dev): scansione libera, così Google legge il noindex qui sotto; niente sitemap
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
    if (sub && !url.pathname.startsWith("/api/")) {
      // <slug>.thesisilab.com: solo l'invito, niente Admin né area riservata su questi indirizzi
      if (/^\/(admin|risposte)(\/|$)/.test(url.pathname)) return Response.redirect(`https://${env.INVITE_DOMAIN}${url.pathname}`, 302);
      return noindex(await invitePage(req, env, url, sub));   // l'app legge lo slug dal nome host
    }
    if (!url.pathname.startsWith("/api/")) {
      const slug = /^\/i\/([a-z0-9-]{1,60})\/?$/i.exec(url.pathname)?.[1];
      return noindex(slug ? await invitePage(req, env, url, slug.toLowerCase()) : await env.ASSETS.fetch(req));
    }

    const cors = PUBLIC_API.test(url.pathname) ? PUBLIC_CORS : corsHeaders(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await route(req, env, url);
    } catch (e) {
      console.error(e);
      // database non aggiornato (manca una migrazione): lo diciamo chiaramente invece di un errore generico
      const migrate = /no such (column|table)/i.test(String(e?.message || e?.cause?.message || ""));
      res = json({ error: migrate ? "db_migration_needed" : "server_error" }, 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  },
};

/**
 * Pagina di un invito: le app di messaggistica leggono l'anteprima del link dall'HTML senza eseguire JavaScript,
 * quindi titolo, descrizione e immagine degli sposi vanno scritti qui.
 * Bozze ed eventi inesistenti: niente nomi. Se qualcosa va storto l'invito si apre lo stesso.
 */
async function invitePage(req, env, url, slug) {
  if (req.method !== "GET" && req.method !== "HEAD") return env.ASSETS.fetch(req);
  // l'HTML dipende dall'evento: niente risposte 304 basate solo sul file
  const headers = new Headers(req.headers);
  headers.delete("if-none-match"); headers.delete("if-modified-since");
  const res = await env.ASSETS.fetch(new Request(req.url, { method: req.method, headers }));
  if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return res;
  let ev = null;
  try { ev = await findEvent(env, slug); } catch (e) { console.error(e); }

  const online = !!ev?.published;
  const m = online ? shareMeta(safeJson(ev.config), ev.title) : { lang: "it", title: "Invito", description: "Un invito The Sisi Lab", image: "", icon: "", generated: false };
  if (online && ev.kind === CARD_KIND) m.description = ADDRESS_TEXTS[m.lang].intro;
  const site = env.INVITE_DOMAIN ? `https://${env.INVITE_DOMAIN}` : url.origin;
  const image = m.image ? url.origin + m.image : `${site}/og-image.jpg`;
  const sized = m.generated || !m.image;
  const page = online && ev.hosting === "external" && ev.external_domain ? `https://${ev.external_domain}/` : url.origin + url.pathname;
  const tags = [
    ["name", "description", m.description],
    ["property", "og:type", "website"], ["property", "og:locale", m.lang === "en" ? "en_GB" : "it_IT"],
    ["property", "og:url", page], ["property", "og:title", m.title], ["property", "og:description", m.description],
    ["property", "og:image", image],
    ...(sized ? [["property", "og:image:width", "1200"], ["property", "og:image:height", "630"]] : []),
    ["property", "og:image:alt", m.title],
    ["name", "twitter:card", "summary_large_image"],
  ].map(([k, n, v]) => `<meta ${k}="${n}" content="${escHtml(v)}" />`).join("\n  ");

  // favicon con il logo degli sposi al posto della nostra
  const icon = m.icon ? `\n  <link rel="icon" type="image/png" href="${escHtml(m.icon)}" />` : "";

  const drop = { element: (e) => { e.remove(); } };
  const rw = new HTMLRewriter();
  if (icon) rw.on('link[rel="icon"]', drop);
  const out = rw
    .on("html", { element: (e) => { e.setAttribute("lang", m.lang); } })
    .on("title", { element: (e) => { e.setInnerContent(m.title); } })
    .on('meta[name="description"]', drop).on('meta[name="robots"]', drop)
    .on('meta[property^="og:"]', drop).on('meta[name^="twitter:"]', drop)
    .on('link[rel="canonical"]', drop).on('script[type="application/ld+json"]', drop)
    .on("head", { element: (e) => { e.append(`<meta name="robots" content="noindex, nofollow" />\n  ${tags}${icon}\n`, { html: true }); } })
    .transform(res);
  const page2 = new Response(out.body, out);
  page2.headers.delete("etag"); page2.headers.delete("last-modified");
  page2.headers.set("cache-control", "no-cache");
  return page2;
}

const escHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// API pubbliche, aperte a qualunque origine: servono agli inviti caricati su un dominio esterno
const PUBLIC_API = /^\/api\/(events|rsvp|assets)\/[^/]+\/?$/;
const PUBLIC_CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

/**
 * Tutto ciò che passa dal Worker (inviti, area riservata, Admin, copia su workers.dev) resta fuori da Google:
 * gli inviti contengono nomi, date e luoghi privati. Il sito pubblico è su GitHub Pages e non passa di qui.
 */
function noindex(res) {
  const out = new Response(res.body, res);
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}

/**
 * Sottodominio di un invito (<slug>.thesisilab.com)?
 *   "" = no (dominio principale, workers.dev, locale)   "origin" = sottodominio riservato (www…)   altrimenti lo slug
 */
function inviteSubdomain(url, env) {
  const domain = String(env.INVITE_DOMAIN || "").toLowerCase();
  const host = url.hostname.toLowerCase();
  if (!domain || !host.endsWith("." + domain)) return "";
  const sub = host.slice(0, -(domain.length + 1));
  if (!SLUG_RE.test(sub) || RESERVED_SUBDOMAINS.has(sub)) return "origin";
  return sub;
}

async function route(req, env, url) {
  const p = url.pathname.replace(/\/+$/, "").split("/").slice(2); // dopo "/api"
  const m = req.method;

  if (p[0] === "events" && p.length === 2 && m === "GET") return getEvent(env, p[1]);
  if (p[0] === "rsvp" && p.length === 2 && m === "POST") return submitRsvp(req, env, p[1]);
  if (p[0] === "assets" && p.length === 2 && m === "GET") return getAsset(env, p[1]);

  if (p[0] === "admin") {
    // 1. Cloudflare Access (in produzione): senza un JWT valido non si passa, password o no
    const access = accessConfigured(env);
    let accessEmail = null;
    if (access) {
      accessEmail = await verifyAccess(req, env);
      if (!accessEmail) return json({ error: "access_required" }, 403);
    }
    if (p[1] === "session" && m === "GET") {
      if (!access) return json({ access: false });
      return json(await issueSession("*", env, { email: accessEmail }));
    }
    if (p[1] === "login" && m === "POST") return access ? json({ error: "use_access" }, 403) : masterLogin(req, env);
    // 2. token di sessione con scope "*" (i token dell'area riservata qui non valgono)
    if ((await auth(req, env)) !== "*") return json({ error: "unauthorized" }, 401);
    if (p[1] === "issues" && p.length === 2 && m === "POST") return createIssue(req, env, accessEmail);
    if (p[1] === "map" && p.length === 2 && m === "GET") return staticMap(env, url);
    if (p[1] === "geocode" && p.length === 2 && m === "GET") return geocode(env, url);
    if (p[1] === "route" && p.length === 2 && m === "GET") return directions(env, url);
    if (p[1] === "events" && p.length === 2 && m === "GET") return listEvents(env, "*");
    if (p[1] === "events" && p.length === 2 && m === "POST") return createEvent(req, env);
    if (p[1] === "events" && p[2]) {
      const slug = p[2];
      if (p.length === 3 && m === "GET") return getEventAdmin(env, slug);
      if (p.length === 3 && m === "PUT") return updateEvent(req, env, slug);
      if (p.length === 3 && m === "DELETE") return deleteEvent(env, slug);
      if (p[3] === "password" && m === "POST") return resetPassword(env, slug);
      if (p[3] === "assets" && m === "POST") return uploadAsset(req, env, slug);
      const r = await responsesRoutes(req, env, url, p, slug);
      if (r) return r;
    }
  }

  if (p[0] === "risposte") {
    if (p[1] === "login" && m === "POST") return plannerLogin(req, env);
    const scope = await auth(req, env);
    if (!scope || scope === "*") return json({ error: "unauthorized" }, 401);
    if (p[1] === "events" && p[2]) {
      const slug = p[2];
      if (scope !== slug) return json({ error: "forbidden" }, 403);
      if (p.length === 3 && m === "GET") return getEventPlanner(env, slug);
      const r = await responsesRoutes(req, env, url, p, slug);
      if (r) return r;
    }
  }
  return json({ error: "not_found" }, 404);
}

/* ---------------- pubblico ---------------- */

async function findEvent(env, slug) {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  // SELECT *: funziona anche prima della migrazione 0003 (hosting/external_domain restano undefined)
  return env.DB.prepare("SELECT * FROM events WHERE slug = ?").bind(slug).first();
}
const isClosed = (ev) => !!ev.deadline && Date.now() > Date.parse(ev.deadline);

async function getEvent(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  if (!ev.published) return json({ slug: ev.slug, published: false });
  const out = { slug: ev.slug, title: ev.title, deadline: ev.deadline, open: !isClosed(ev), published: true };
  if (ev.template) {
    const { private: _riservato, ...config } = safeJson(ev.config); // dati della wedding planner: mai in pubblico
    Object.assign(out, { template: ev.template, kind: ev.kind, config });
  }
  if (ev.kind === CARD_KIND) Object.assign(out, { kind: ev.kind, config: safeJson(ev.config) });
  return json(out);
}

async function getAsset(env, id) {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return json({ error: "not_found" }, 404);
  const a = await env.DB.prepare("SELECT mime, bytes FROM assets WHERE id = ?").bind(id).first();
  if (!a) return json({ error: "not_found" }, 404);
  return new Response(new Uint8Array(a.bytes), {
    headers: { "content-type": a.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}

async function submitRsvp(req, env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  if (!ev.published) return json({ error: "not_published" }, 409);
  if (isClosed(ev)) return json({ error: "closed" }, 409);

  const len = Number(req.headers.get("content-length") || 0);
  if (len > 40000) return json({ error: "too_large" }, 413);
  let body;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_json" }, 400);

  // honeypot: i bot compilano il campo nascosto "website". Rispondiamo ok senza salvare.
  if (body.website) return json({ ok: true });

  if (ev.kind === CARD_KIND) return submitAddress(env, slug, body);

  const errors = {};
  const name = str(body.name, 120);
  const email = str(body.email, 200).toLowerCase();
  const attending = body.attending === "yes" || body.attending === true ? 1 : body.attending === "no" || body.attending === false ? 0 : null;
  let guests = attending ? parseInt(body.guests ?? 1, 10) : 0;
  if (!name) errors.name = "required";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = "invalid";
  if (attending === null) errors.attending = "required";
  if (attending && !(guests >= 1 && guests <= 20)) errors.guests = "invalid";
  // una scheda per persona. Le pagine già aperte e i pacchetti .zip vecchi non la mandano: restano valide
  const people = attending && Array.isArray(body.people) ? body.people.slice(0, 20).map(cleanPerson) : null;
  if (people) {
    if (people[0] && name) people[0].name = name;
    if (guests >= 1 && (people.length !== guests || people.some((p) => !p.name))) errors.people = "required";
  }
  if (Object.keys(errors).length) return json({ error: "validation", fields: errors }, 422);

  // campi extra liberi (dieta, messaggio, consenso, campi personalizzati...)
  const data = people ? { people } : {};
  for (const [k, v] of Object.entries(body)) {
    if (RESERVED.has(k) || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(k)) continue;
    if (Object.keys(data).length >= 30) break;
    if (typeof v === "boolean" || typeof v === "number") data[k] = v;
    else if (typeof v === "string") data[k] = v.trim().slice(0, 2000);
    else if (Array.isArray(v)) data[k] = v.filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 200));
  }

  return saveResponse(env, slug, { email, name, attending, guests, data });
}

/** Bigliettino fisico: l'indirizzo a cui spedirlo. attending e guests restano 0: non è una conferma di presenza. */
async function submitAddress(env, slug, body) {
  const errors = {};
  const name = str(body.name, 120);
  const email = str(body.email, 200).toLowerCase();
  const data = Object.fromEntries(ADDRESS_KEYS.map((k) => [k, str(body[k], 200)]));
  if (!name) errors.name = "required";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = "invalid";
  for (const k of ADDRESS_REQUIRED) if (!data[k]) errors[k] = "required";
  if (body.privacy !== true) errors.privacy = "required";
  if (Object.keys(errors).length) return json({ error: "validation", fields: errors }, 422);
  return saveResponse(env, slug, { email, name, attending: 0, guests: 0, data: { ...data, privacy: true } });
}

async function saveResponse(env, slug, { email, name, attending, guests, data }) {
  const row = await env.DB.prepare(
    `INSERT INTO rsvps (event, email, name, attending, guests, data) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (event, email) DO UPDATE SET
       name = excluded.name, attending = excluded.attending, guests = excluded.guests,
       data = excluded.data, updated_at = datetime('now')
     RETURNING (created_at <> updated_at) AS updated`
  ).bind(slug, email, name, attending, guests, JSON.stringify(data)).first();

  return json({ ok: true, updated: !!row?.updated }, 201);
}

/* ---------------- accesso ---------------- */

// risposte di un evento: comuni ad Admin e area riservata
async function responsesRoutes(req, env, url, p, slug) {
  const m = req.method;
  if (p[3] === "responses" && p.length === 4 && m === "GET") return listResponses(env, slug);
  if (p[3] === "seating" && p.length === 4 && m === "GET") return getSeating(env, slug);
  if (p[3] === "seating" && p.length === 4 && m === "PUT") return saveSeating(req, env, slug);
  if (p[3] === "export.csv" && m === "GET") return exportCsv(env, slug, url.searchParams.get("sep"), url.searchParams.get("view") === "people");
  if (p[3] === "responses" && p[4] && m === "DELETE") return deleteResponse(env, slug, p[4]);
  return null;
}

async function issueSession(scope, env, extra = {}) {
  const exp = Date.now() + SESSION_HOURS * 3600e3;
  return { token: await signToken({ s: scope, exp }, env.SESSION_SECRET), scope, exp, ...extra };
}

const slowDown = () => new Promise((r) => setTimeout(r, 600)); // rallenta i tentativi a raffica

// solo sviluppo locale / senza Cloudflare Access: password master
async function masterLogin(req, env) {
  if (!env.SESSION_SECRET) return json({ error: "not_configured" }, 500);
  const body = await readJson(req, 4096);
  const password = String(body?.password || "");
  if (!password || !env.ADMIN_PASSWORD || !(await safeEqual(password, env.ADMIN_PASSWORD))) {
    await slowDown();
    return json({ error: "unauthorized" }, 401);
  }
  return json(await issueSession("*", env));
}

async function plannerLogin(req, env) {
  if (!env.SESSION_SECRET) return json({ error: "not_configured" }, 500);
  const body = await readJson(req, 4096);
  const password = String(body?.password || "");
  const slug = String(body?.event || "").trim().toLowerCase();
  const ev = password && slug ? await findEvent(env, slug) : null;
  if (!ev?.admin_hash || !(await verifyPassword(password, ev.admin_hash))) {
    await slowDown();
    return json({ error: "unauthorized" }, 401);
  }
  return json(await issueSession(ev.slug, env));
}

async function getEventPlanner(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  const c = safeJson(ev.config);
  // all'area riservata basta titolo, scadenza e testo delle domande
  return json({ event: { slug: ev.slug, title: ev.title, deadline: ev.deadline, template: ev.template, kind: ev.kind, config: { rsvp: { questions: c.rsvp?.questions || [] } } } });
}

/* ---------------- Cloudflare Access ---------------- */

const accessConfigured = (env) => !!(env.ACCESS_AUD && env.ACCESS_TEAM_DOMAIN);
const teamOrigin = (env) => {
  const d = String(env.ACCESS_TEAM_DOMAIN).trim().replace(/\/+$/, "");
  return /^https?:\/\//.test(d) ? d : `https://${d}`;
};

let jwksCache = { at: 0, origin: "", keys: [] };
async function accessKeys(env, force = false) {
  const origin = teamOrigin(env);
  if (!force && jwksCache.origin === origin && Date.now() - jwksCache.at < 10 * 60e3) return jwksCache.keys;
  const res = await fetch(`${origin}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const { keys = [] } = await res.json();
  jwksCache = { at: Date.now(), origin, keys };
  return keys;
}

/** Verifica il JWT che Cloudflare Access aggiunge alla richiesta. Restituisce l'email o null. */
async function verifyAccess(req, env) {
  const token = req.headers.get("cf-access-jwt-assertion");
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(fromB64(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(fromB64(parts[1])));
  } catch { return null; }
  if (header.alg !== "RS256" || !header.kid) return null;

  let keys;
  try { keys = await accessKeys(env); } catch (e) { console.error("Access certs", e); return null; }
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) { // chiavi ruotate: ricarica una volta
    try { keys = await accessKeys(env, true); } catch { return null; }
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return null;

  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;

  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (payload.iss !== teamOrigin(env)) return null;
  if (!payload.exp || payload.exp < now - 30) return null;
  if (payload.nbf && payload.nbf > now + 30) return null;

  const email = String(payload.email || "").toLowerCase();
  const allowed = String(env.ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(email)) return null;
  return email || "access";
}

/* ---------------- admin ---------------- */

async function auth(req, env) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token || !env.SESSION_SECRET) return null;
  const payload = await verifyToken(token, env.SESSION_SECRET);
  return payload && payload.exp > Date.now() ? payload.s : null;
}

async function listEvents(env, scope, hostingCols = true) {
  const q = `SELECT e.slug, e.title, e.deadline, e.template, e.kind, e.published,${hostingCols ? " e.hosting, e.external_domain," : ""}
      COUNT(r.id) AS responses,
      COALESCE(SUM(r.attending), 0) AS yes,
      COALESCE(SUM(CASE WHEN r.attending = 0 THEN 1 ELSE 0 END), 0) AS no,
      COALESCE(SUM(r.guests), 0) AS guests
    FROM events e LEFT JOIN rsvps r ON r.event = e.slug
    ${scope === "*" ? "" : "WHERE e.slug = ?"}
    GROUP BY e.slug ORDER BY e.created_at DESC`;
  const st = env.DB.prepare(q);
  try {
    const { results } = await (scope === "*" ? st : st.bind(scope)).all();
    return json({ scope, events: results });
  } catch (e) {
    // database senza la migrazione 0003: la lista funziona lo stesso (tutti su thesisilab.com)
    if (hostingCols && /no such column/i.test(String(e?.message || e?.cause?.message || ""))) return listEvents(env, scope, false);
    throw e;
  }
}

/* ---------------- admin: inviti da template ---------------- */

const eventOut = (ev) => ({
  slug: ev.slug, title: ev.title, deadline: ev.deadline, template: ev.template, kind: ev.kind,
  published: !!ev.published, config: safeJson(ev.config), created_at: ev.created_at, updated_at: ev.updated_at,
  hosting: ev.hosting === "external" ? "external" : "thesisilab", external_domain: ev.external_domain || "",
});

/**
 * Dominio esterno scritto nell'Admin -> "sofiaegiulio.it" oppure "sito.it/matrimonio" (se l'invito sta in una cartella).
 * Restituisce "" se non è un indirizzo valido. Tenere allineato con normalizeDomain in src/lib/inviteUrl.js.
 */
function normalizeDomain(v, env) {
  const raw = str(v, 200).toLowerCase();
  if (!raw) return "";
  let u;
  try { u = new URL(/^[a-z]+:\/\//.test(raw) ? raw : `https://${raw}`); } catch { return ""; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  const host = u.hostname.replace(/\.$/, "");
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(host)) return "";
  const own = String(env.INVITE_DOMAIN || "").toLowerCase();
  if (own && (host === own || host.endsWith("." + own))) return "";   // è già il nostro dominio: niente pacchetto
  const path = u.pathname.replace(/\/+$/, "");
  return host + (/^[a-z0-9/_.~-]*$/.test(path) ? path : "");
}

/** { hosting, external_domain } validati dal corpo di una richiesta, o { error } */
function readHosting(body, env, current = {}) {
  const hosting = "hosting" in body ? (HOSTINGS.has(body.hosting) ? body.hosting : null) : current.hosting || "thesisilab";
  if (!hosting) return { error: { hosting: "invalid" } };
  if (hosting === "thesisilab") return { hosting, external_domain: null };
  const raw = "external_domain" in body ? body.external_domain : current.external_domain;
  const domain = normalizeDomain(raw, env);
  if (!domain) return { error: { external_domain: raw ? "invalid" : "required" } };
  return { hosting, external_domain: domain };
}

async function readJson(req, max = MAX_CONFIG + 4096) {
  if (Number(req.headers.get("content-length") || 0) > max) return null;
  try { const b = await req.json(); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch { return null; }
}

async function createEvent(req, env) {
  const body = await readJson(req);
  if (!body) return json({ error: "invalid_json" }, 400);
  const slug = str(body.slug, 60).toLowerCase();
  const title = str(body.title, 120);
  const kind = KINDS.has(body.kind) ? body.kind : "rsvp";
  const card = kind === CARD_KIND;   // bigliettino fisico: nessun modello, nessun editor, link attivo da subito
  const template = card ? null : TEMPLATES.has(body.template) ? body.template : "classic";
  const host = card ? { hosting: "thesisilab" } : readHosting(body, env);
  const errors = { ...host.error };
  if (!SLUG_RE.test(slug)) errors.slug = "invalid";
  else if (RESERVED_SUBDOMAINS.has(slug)) errors.slug = "reserved";
  if (!title) errors.title = "required";
  if (Object.keys(errors).length) return json({ error: "validation", fields: errors }, 422);
  if (await findEvent(env, slug)) return json({ error: "exists", fields: { slug: "exists" } }, 409);

  const config = body.config && typeof body.config === "object" ? JSON.stringify(body.config) : "{}";
  if (config.length > MAX_CONFIG) return json({ error: "too_large" }, 413);
  const password = randomPassword();
  const hash = await hashPassword(password);
  // su thesisilab.com (il caso di sempre) l'insert non tocca le colonne nuove: funziona anche prima della migrazione 0003
  await (host.hosting === "external"
    ? env.DB.prepare(
      "INSERT INTO events (slug, title, admin_hash, template, kind, config, published, updated_at, hosting, external_domain) VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'), 'external', ?)"
    ).bind(slug, title, hash, template, kind, config, host.external_domain)
    : env.DB.prepare(
      "INSERT INTO events (slug, title, admin_hash, template, kind, config, published, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))"
    ).bind(slug, title, hash, template, kind, config, card ? 1 : 0)).run();
  return json({ event: eventOut(await findEvent(env, slug)), password }, 201);
}

async function getEventAdmin(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM rsvps WHERE event = ?").bind(slug).first();
  return json({ event: { ...eventOut(ev), responses: n?.n || 0 } });
}

async function updateEvent(req, env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  const body = await readJson(req);
  if (!body) return json({ error: "invalid_json" }, 400);

  const sets = [], vals = [];
  if ("title" in body) {
    const t = str(body.title, 120);
    if (!t) return json({ error: "validation", fields: { title: "required" } }, 422);
    sets.push("title = ?"); vals.push(t);
  }
  if ("deadline" in body) {
    // "AAAA-MM-GG" = fino alle 23:59 di quel giorno, ora italiana. Vuoto = RSVP sempre aperti
    const d = str(body.deadline, 40);
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return json({ error: "validation", fields: { deadline: "invalid" } }, 422);
    sets.push("deadline = ?"); vals.push(d ? romeISO(`${d}T23:59:59`) : null);
  }
  if ("config" in body) {
    if (!body.config || typeof body.config !== "object" || Array.isArray(body.config)) return json({ error: "validation", fields: { config: "invalid" } }, 422);
    const c = JSON.stringify(body.config);
    if (c.length > MAX_CONFIG) return json({ error: "too_large" }, 413);
    sets.push("config = ?"); vals.push(c);
  }
  if ("published" in body) { sets.push("published = ?"); vals.push(body.published ? 1 : 0); }
  if ("hosting" in body || "external_domain" in body) {
    const host = readHosting(body, env, ev);
    if (host.error) return json({ error: "validation", fields: host.error }, 422);
    sets.push("hosting = ?", "external_domain = ?"); vals.push(host.hosting, host.external_domain);
  }
  if (!sets.length) return json({ event: eventOut(ev) });
  sets.push("updated_at = datetime('now')");
  await env.DB.prepare(`UPDATE events SET ${sets.join(", ")} WHERE slug = ?`).bind(...vals, slug).run();
  return json({ event: eventOut(await findEvent(env, slug)) });
}

async function deleteEvent(env, slug) {
  await ensureSeating(env);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM rsvps WHERE event = ?").bind(slug),
    env.DB.prepare("DELETE FROM assets WHERE event = ?").bind(slug),
    env.DB.prepare("DELETE FROM seating WHERE event = ?").bind(slug),
    env.DB.prepare("DELETE FROM events WHERE slug = ?").bind(slug),
  ]);
  return json({ ok: true });
}

async function resetPassword(env, slug) {
  if (!(await findEvent(env, slug))) return json({ error: "not_found" }, 404);
  const password = randomPassword();
  await env.DB.prepare("UPDATE events SET admin_hash = ? WHERE slug = ?").bind(await hashPassword(password), slug).run();
  return json({ password });
}

async function uploadAsset(req, env, slug) {
  if (!(await findEvent(env, slug))) return json({ error: "not_found" }, 404);
  const mime = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(mime)) return json({ error: "unsupported_type" }, 415);
  if (Number(req.headers.get("content-length") || 0) > MAX_ASSET) return json({ error: "too_large" }, 413);
  const bytes = await req.arrayBuffer();
  if (!bytes.byteLength) return json({ error: "empty" }, 400);
  if (bytes.byteLength > MAX_ASSET) return json({ error: "too_large" }, 413);
  const id = b64u(crypto.getRandomValues(new Uint8Array(15)));
  await env.DB.prepare("INSERT INTO assets (id, event, mime, bytes) VALUES (?, ?, ?, ?)").bind(id, slug, mime, bytes).run();
  return json({ id, url: `/api/assets/${id}` }, 201);
}

/* ---------------- richieste di modifica → issue su GitHub ---------------- */
// Il token resta qui (secret GITHUB_TOKEN): chi usa l'Admin non ha bisogno di un account GitHub.

const ISSUE_TYPES = {
  feature: { prefix: "Nuova funzione", label: "enhancement" },
  change: { prefix: "Modifica", label: "modifica" },
  bug: { prefix: "Problema", label: "bug" },
};
const GITHUB_REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

async function createIssue(req, env, accessEmail) {
  const repo = GITHUB_REPO_RE.test(env.GITHUB_REPO || "") ? env.GITHUB_REPO : "";
  if (!env.GITHUB_TOKEN || !repo) return json({ error: "github_not_configured" }, 501);
  const body = await readJson(req, 16 * 1024);
  if (!body) return json({ error: "invalid_json" }, 400);
  const type = ISSUE_TYPES[body.type] ? body.type : "change";
  const title = str(body.title, 120);
  const description = str(body.description, 8000);
  const page = str(body.page, 300);
  const errors = {};
  if (!title) errors.title = "required";
  if (!description) errors.description = "required";
  if (Object.keys(errors).length) return json({ error: "validation", fields: errors }, 422);

  const t = ISSUE_TYPES[type];
  const who = accessEmail && accessEmail !== "access" ? accessEmail : "Admin (password master)";
  const text = [
    description,
    "",
    "---",
    `**Tipo:** ${t.prefix}`,
    `**Inviata da:** ${who}`,
    page ? `**Pagina:** \`${page.replace(/`/g, "")}\`` : "",
    `**Data:** ${new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" })}`,
    "",
    "_Aperta dal pulsante «Suggerisci una modifica» dell'Admin._",
  ].filter((x) => x !== "").join("\n");

  const send = (labels) => fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
      "user-agent": "thesisilab-admin",
    },
    body: JSON.stringify({ title: `[${t.prefix}] ${title}`, body: text, ...(labels ? { labels } : {}) }),
  });
  let res = await send(["admin", t.label]);
  // etichette non create o token senza permesso di crearle: riprova senza
  if (res.status === 422 || res.status === 403) res = await send(null);
  if (!res.ok) {
    console.error("GitHub issue", res.status, await res.text().catch(() => ""));
    return json({ error: "github_error" }, 502);
  }
  const issue = await res.json();
  return json({ number: issue.number, url: issue.html_url }, 201);
}

/* ---------------- mappe dei luoghi (Mapbox) ---------------- */
// Il token resta qui: il browser dell'Admin riceve solo l'immagine, la ricomprime e la salva come le altre (/assets).

const MAPBOX_STYLE_RE = /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}$/;

async function staticMap(env, url) {
  if (!env.MAPBOX_TOKEN) return json({ error: "map_not_configured" }, 501);
  const c = (url.searchParams.get("center") || "").split(",").map(Number);
  const zoom = Number(url.searchParams.get("zoom"));
  const w = Number(url.searchParams.get("w")), h = Number(url.searchParams.get("h"));
  const ok = c.length === 2 && c.every(Number.isFinite) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 85
    && Number.isFinite(zoom) && zoom >= 0 && zoom <= 20 && [w, h].every((n) => Number.isInteger(n) && n >= 100 && n <= 1280);
  if (!ok) return json({ error: "validation" }, 422);
  const style = MAPBOX_STYLE_RE.test(env.MAPBOX_STYLE || "") ? env.MAPBOX_STYLE : "mapbox/streets-v12";
  // attribution testuale: la scrive l'invito sotto la mappa; il logo Mapbox resta nell'immagine
  const api = `https://api.mapbox.com/styles/v1/${style}/static/${c[0]},${c[1]},${zoom},0/${w}x${h}@2x`
    + `?attribution=false&logo=true&access_token=${encodeURIComponent(env.MAPBOX_TOKEN)}`;
  const r = await fetch(api);
  if (!r.ok) return json({ error: "map_failed", status: r.status }, 502);
  return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") || "image/png", "cache-control": "no-store" } });
}

async function geocode(env, url) {
  if (!env.MAPBOX_TOKEN) return json({ error: "map_not_configured" }, 501);
  const q = str(url.searchParams.get("q"), 200);
  if (!q) return json({ error: "validation" }, 422);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "it";
  const r = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(q)}&limit=1&language=${lang}&access_token=${encodeURIComponent(env.MAPBOX_TOKEN)}`);
  if (!r.ok) return json({ error: "geocode_failed", status: r.status }, 502);
  const f = (await r.json().catch(() => ({}))).features?.[0];
  const [lng, lat] = f?.geometry?.coordinates || [];
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return json({ error: "not_found" }, 404);
  return json({ lat, lng, label: f.properties?.full_address || f.properties?.name || "" });
}

async function directions(env, url) {
  if (!env.MAPBOX_TOKEN) return json({ error: "map_not_configured" }, 501);
  const pts = (url.searchParams.get("points") || "").split(";").map((x) => x.split(",").map(Number));
  const ok = pts.length >= 2 && pts.length <= 10 && pts.every((c) => c.length === 2 && c.every(Number.isFinite) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 85);
  if (!ok) return json({ error: "validation" }, 422);
  const r = await fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${pts.map((c) => c.join(",")).join(";")}`
    + `?geometries=geojson&overview=full&access_token=${encodeURIComponent(env.MAPBOX_TOKEN)}`);
  if (!r.ok) return json({ error: "route_failed", status: r.status }, 502);
  const route = (await r.json().catch(() => ({}))).routes?.[0];
  const full = route?.geometry?.coordinates;
  if (!Array.isArray(full) || full.length < 2) return json({ error: "not_found" }, 404);
  // al massimo ~300 punti (il percorso finisce nel config dell'invito), 5 decimali = circa 1 metro
  const step = Math.max(1, Math.ceil(full.length / 300));
  const coords = full.filter((_, i) => i % step === 0 || i === full.length - 1).map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5]);
  const legs = (route.legs || []).map((l) => ({ distance: Math.round(l.distance || 0), duration: Math.round(l.duration || 0) }));
  return json({ coords, legs });
}

/* ---------------- tavoli ---------------- */
// Lo modificano sia The Sisi Lab sia la wedding planner dell'evento (lo scope è già controllato dalle rotte).

// La tabella nasce al primo uso: il deploy automatico non lancia le migrazioni (stessa definizione in migrations/0004_seating.sql)
let seatingReady = false;
async function ensureSeating(env) {
  if (seatingReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS seating (event TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
  seatingReady = true;
}

async function getSeating(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  await ensureSeating(env);
  const row = await env.DB.prepare("SELECT data, version FROM seating WHERE event = ?").bind(slug).first();
  const c = safeJson(ev.config).couple || {};
  let couple = [c.name1, c.name2].map((n) => str(n, 120)).filter(Boolean);
  if (!couple.length) couple = String(ev.title || "").split(/\s+(?:&|e|and)\s+/i).map((n) => n.trim()).filter(Boolean).slice(0, 2);   // inviti su misura
  return json({ plan: row ? cleanPlan(safeJson(row.data)) : null, version: row?.version || 0, couple });
}

/** version = quella letta dal client: se nel frattempo ha salvato qualcun altro risponde 409 invece di sovrascrivere. */
async function saveSeating(req, env, slug) {
  if (!(await findEvent(env, slug))) return json({ error: "not_found" }, 404);
  const text = await req.text();
  if (text.length > 400000) return json({ error: "too_large" }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body?.plan || typeof body.plan !== "object" || !Array.isArray(body.plan.tables)) return json({ error: "validation" }, 422);
  await ensureSeating(env);
  const data = JSON.stringify(cleanPlan(body.plan)), version = Number(body.version) || 0;
  const row = version
    ? await env.DB.prepare("UPDATE seating SET data = ?, version = version + 1, updated_at = datetime('now') WHERE event = ? AND version = ? RETURNING version").bind(data, slug, version).first()
    : await env.DB.prepare("INSERT INTO seating (event, data) VALUES (?, ?) ON CONFLICT (event) DO NOTHING RETURNING version").bind(slug, data).first();
  return row ? json({ version: row.version }) : json({ error: "conflict" }, 409);
}

async function loadResponses(env, slug) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, email, attending, guests, data, created_at, updated_at FROM rsvps WHERE event = ? ORDER BY updated_at DESC"
  ).bind(slug).all();
  return results.map((r) => ({ ...r, attending: !!r.attending, data: safeJson(r.data) }));
}

async function listResponses(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  return json({ event: { slug: ev.slug, title: ev.title, deadline: ev.deadline, kind: ev.kind }, responses: await loadResponses(env, slug) });
}

async function deleteResponse(env, slug, id) {
  const r = await env.DB.prepare("DELETE FROM rsvps WHERE event = ? AND id = ?").bind(slug, Number(id)).run();
  return json({ ok: r.meta.changes > 0 });
}

/** CSV degli indirizzi. Per Excel CAP e telefono vanno come ="00184": altrimenti li legge come numeri e toglie lo zero iniziale. */
function addressCsv(rows, sep) {
  const cell = (c, i) => (sep === ";" && (i === 3 || i === 7) && /^\+?\d[\d ./-]*$/.test(c || "") ? `"=""${c}"""` : csvCell(c, sep));
  return [
    [...ADDRESS_HEADER, "Inviato il", "Aggiornato il"].map((c) => csvCell(c, sep)).join(sep),
    ...rows.map((r) => [...addressRow(r).map(cell), r.created_at, r.updated_at].join(sep)),
  ];
}

async function exportCsv(env, slug, sepParam, perPerson = false) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  const rows = await loadResponses(env, slug);
  const sep = sepParam === "," ? "," : ";"; // ";" = Excel con impostazioni italiane

  const card = ev.kind === CARD_KIND;

  const extra = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
  // inviti da template: le domande personalizzate hanno un id (q_xxxx), nel CSV va il testo della domanda
  const qLabels = Object.fromEntries((safeJson(ev.config).rsvp?.questions || []).map((q) => [q.id, String(q.label || q.id)]));
  const header = ["Nome", "Email", "Partecipa", "Ospiti", ...extra.map((k) => qLabels[k] || CSV_LABELS[k] || k), "Inviato il", "Aggiornato il"];
  const table = perPerson ? peopleTable(rows) : [header, ...rows.map((r) => [
    r.name, r.email, r.attending ? "Sì" : "No", r.guests,
    ...extra.map((k) => (k === "people" ? peopleText(r.data[k]) : fmt(r.data[k]))),
    r.created_at, r.updated_at,
  ])];
  const lines = card ? addressCsv(rows, sep) : table.map((cols) => cols.map((c) => csvCell(c, sep)).join(sep));

  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${card ? "indirizzi" : perPerson ? "catering" : "rsvp"}-${slug}-${date}.csv"`,
      "cache-control": "no-store",
    },
  });
}

/* ---------------- utilità ---------------- */

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function corsHeaders(req, env) {
  const origin = req.headers.get("origin");
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, cf-access-jwt-assertion",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const safeJson = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };
const fmt = (v) => (v === true ? "Sì" : v === false ? "No" : Array.isArray(v) ? v.join(", ") : v ?? "");

function csvCell(v, sep) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita che Excel interpreti il testo come formula
  return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}
async function signToken(payload, secret) {
  const body = b64u(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(secret, body)}`;
}
async function verifyToken(token, secret) {
  const [body, sig] = token.split(".");
  if (!body || !sig || !(await safeEqual(sig, await hmac(secret, body)))) return null;
  try { return JSON.parse(new TextDecoder().decode(fromB64(body))); } catch { return null; }
}

// confronto a tempo costante (su digest SHA-256, così le lunghezze coincidono sempre)
async function safeEqual(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

const randomPassword = () => b64u(crypto.getRandomValues(new Uint8Array(9)));

// stesso formato di scripts/new-invitation.mjs
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64u(salt)}$${b64u(bits)}`;
}

// "2027-05-01T23:59:59" (ora italiana) -> ISO con l'offset giusto (ora legale/solare)
function romeISO(local) {
  const d = new Date(local + "Z");
  const off = new Intl.DateTimeFormat("en", { timeZone: "Europe/Rome", timeZoneName: "longOffset" })
    .formatToParts(d).find((x) => x.type === "timeZoneName").value.replace("GMT", "") || "+00:00";
  return `${local}${off}`;
}

// formato: pbkdf2$<iterazioni>$<salt base64>$<hash base64> (generato da scripts/new-invitation.mjs)
async function verifyPassword(password, stored) {
  const [alg, it, salt, hash] = String(stored).split("$");
  if (alg !== "pbkdf2") return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromB64(salt), iterations: Number(it) || PBKDF2_ITERATIONS }, key, 256
  );
  return safeEqual(b64u(bits), hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
}
