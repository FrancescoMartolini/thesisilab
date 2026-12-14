/**
 * Backend RSVP + Admin (Cloudflare Worker + D1).
 *
 * Pubblico
 *   GET    /api/events/:slug                    info evento (titolo, scadenza, aperto/chiuso)
 *   POST   /api/rsvp/:slug                      invio/aggiornamento risposta di un invitato
 * Admin (header Authorization: Bearer <token>)
 *   POST   /api/admin/login                     { password, event? } -> { token, scope }
 *   GET    /api/admin/events                    eventi visibili + conteggi
 *   GET    /api/admin/events/:slug/responses    tutte le risposte
 *   GET    /api/admin/events/:slug/export.csv   CSV (?sep=; per Excel italiano, ?sep=, per gli altri)
 *   DELETE /api/admin/events/:slug/responses/:id
 * Admin — solo password master (inviti creati da template, senza codice)
 *   POST   /api/admin/events                    { slug, title, template?, kind? } -> crea una bozza + password sposi
 *   GET    /api/admin/events/:slug              evento completo (contenuti del template)
 *   PUT    /api/admin/events/:slug              { title?, deadline?, config?, published? }
 *   DELETE /api/admin/events/:slug              elimina evento, risposte e immagini
 *   POST   /api/admin/events/:slug/password     genera una nuova password per gli sposi
 *   POST   /api/admin/events/:slug/assets       corpo = immagine (image/webp|jpeg|png) -> { url }
 * Immagini
 *   GET    /api/assets/:id
 *
 * Tutto il resto viene servito dagli asset statici (sito React in /dist).
 *
 * Variabili / secret (wrangler secret put ...):
 *   ADMIN_PASSWORD   password master di The Sisi Lab: vede tutti gli eventi
 *   SESSION_SECRET   stringa casuale lunga per firmare i token di sessione
 *   ALLOWED_ORIGINS  (facoltativa) origini extra ammesse via CORS, separate da virgola
 */

const SESSION_HOURS = 12;
const PBKDF2_ITERATIONS = 100000;
const RESERVED = new Set(["name", "email", "attending", "guests", "website"]);
const TEMPLATES = new Set(["classic"]);          // template disponibili nell'Admin (src/templates/<nome>)
const KINDS = new Set(["rsvp", "site"]);
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_CONFIG = 64 * 1024;
const MAX_ASSET = 1.5 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);
// intestazioni leggibili nel CSV per i campi standard; i campi personalizzati usano il loro nome
const CSV_LABELS = { diet: "Esigenze alimentari", message: "Messaggio", privacy: "Consenso privacy" };
const enc = new TextEncoder();

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);

    const cors = corsHeaders(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await route(req, env, url);
    } catch (e) {
      console.error(e);
      res = json({ error: "server_error" }, 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};

async function route(req, env, url) {
  const p = url.pathname.replace(/\/+$/, "").split("/").slice(2); // dopo "/api"
  const m = req.method;

  if (p[0] === "events" && p.length === 2 && m === "GET") return getEvent(env, p[1]);
  if (p[0] === "rsvp" && p.length === 2 && m === "POST") return submitRsvp(req, env, p[1]);
  if (p[0] === "assets" && p.length === 2 && m === "GET") return getAsset(env, p[1]);

  if (p[0] === "admin") {
    if (p[1] === "login" && m === "POST") return login(req, env);
    const scope = await auth(req, env);
    if (!scope) return json({ error: "unauthorized" }, 401);
    if (p[1] === "events" && p.length === 2 && m === "GET") return listEvents(env, scope);
    if (p[1] === "events" && p.length === 2 && m === "POST") return scope === "*" ? createEvent(req, env) : json({ error: "forbidden" }, 403);
    if (p[1] === "events" && p[2]) {
      const slug = p[2];
      if (scope !== "*" && scope !== slug) return json({ error: "forbidden" }, 403);
      if (p.length === 3 && m === "GET") return getEventAdmin(env, slug);
      // da qui in poi: modifiche ai contenuti, riservate a The Sisi Lab
      const master = scope === "*";
      if (p.length === 3 && m === "PUT") return master ? updateEvent(req, env, slug) : json({ error: "forbidden" }, 403);
      if (p.length === 3 && m === "DELETE") return master ? deleteEvent(env, slug) : json({ error: "forbidden" }, 403);
      if (p[3] === "password" && m === "POST") return master ? resetPassword(env, slug) : json({ error: "forbidden" }, 403);
      if (p[3] === "assets" && m === "POST") return master ? uploadAsset(req, env, slug) : json({ error: "forbidden" }, 403);
      if (p[3] === "responses" && p.length === 4 && m === "GET") return listResponses(env, slug);
      if (p[3] === "export.csv" && m === "GET") return exportCsv(env, slug, url.searchParams.get("sep"));
      if (p[3] === "responses" && p[4] && m === "DELETE") return deleteResponse(env, slug, p[4]);
    }
  }
  return json({ error: "not_found" }, 404);
}

/* ---------------- pubblico ---------------- */

async function findEvent(env, slug) {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  return env.DB.prepare(
    "SELECT slug, title, deadline, admin_hash, template, kind, config, published, created_at, updated_at FROM events WHERE slug = ?"
  ).bind(slug).first();
}
const isClosed = (ev) => !!ev.deadline && Date.now() > Date.parse(ev.deadline);

async function getEvent(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  if (!ev.published) return json({ slug: ev.slug, published: false });
  const out = { slug: ev.slug, title: ev.title, deadline: ev.deadline, open: !isClosed(ev), published: true };
  if (ev.template) Object.assign(out, { template: ev.template, kind: ev.kind, config: safeJson(ev.config) });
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
  if (len > 20000) return json({ error: "too_large" }, 413);
  let body;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_json" }, 400);

  // honeypot: i bot compilano il campo nascosto "website". Rispondiamo ok senza salvare.
  if (body.website) return json({ ok: true });

  const errors = {};
  const name = str(body.name, 120);
  const email = str(body.email, 200).toLowerCase();
  const attending = body.attending === "yes" || body.attending === true ? 1 : body.attending === "no" || body.attending === false ? 0 : null;
  let guests = attending ? parseInt(body.guests ?? 1, 10) : 0;
  if (!name) errors.name = "required";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = "invalid";
  if (attending === null) errors.attending = "required";
  if (attending && !(guests >= 1 && guests <= 20)) errors.guests = "invalid";
  if (Object.keys(errors).length) return json({ error: "validation", fields: errors }, 422);

  // campi extra liberi (dieta, messaggio, consenso, campi personalizzati...)
  const data = {};
  for (const [k, v] of Object.entries(body)) {
    if (RESERVED.has(k) || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(k)) continue;
    if (Object.keys(data).length >= 30) break;
    if (typeof v === "boolean" || typeof v === "number") data[k] = v;
    else if (typeof v === "string") data[k] = v.trim().slice(0, 2000);
    else if (Array.isArray(v)) data[k] = v.filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 200));
  }

  const row = await env.DB.prepare(
    `INSERT INTO rsvps (event, email, name, attending, guests, data) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (event, email) DO UPDATE SET
       name = excluded.name, attending = excluded.attending, guests = excluded.guests,
       data = excluded.data, updated_at = datetime('now')
     RETURNING (created_at <> updated_at) AS updated`
  ).bind(slug, email, name, attending, guests, JSON.stringify(data)).first();

  return json({ ok: true, updated: !!row?.updated }, 201);
}

/* ---------------- admin ---------------- */

async function login(req, env) {
  if (!env.SESSION_SECRET) return json({ error: "not_configured" }, 500);
  let body;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const password = String(body?.password || "");
  const slug = String(body?.event || "").trim().toLowerCase();
  if (!password) return json({ error: "unauthorized" }, 401);

  let scope = null;
  if (env.ADMIN_PASSWORD && (await safeEqual(password, env.ADMIN_PASSWORD))) scope = "*";
  else if (slug) {
    const ev = await findEvent(env, slug);
    if (ev?.admin_hash && (await verifyPassword(password, ev.admin_hash))) scope = ev.slug;
  }
  if (!scope) {
    await new Promise((r) => setTimeout(r, 600)); // rallenta i tentativi a raffica
    return json({ error: "unauthorized" }, 401);
  }
  const exp = Date.now() + SESSION_HOURS * 3600e3;
  return json({ token: await signToken({ s: scope, exp }, env.SESSION_SECRET), scope, exp });
}

async function auth(req, env) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token || !env.SESSION_SECRET) return null;
  const payload = await verifyToken(token, env.SESSION_SECRET);
  return payload && payload.exp > Date.now() ? payload.s : null;
}

async function listEvents(env, scope) {
  const q = `SELECT e.slug, e.title, e.deadline, e.template, e.kind, e.published,
      COUNT(r.id) AS responses,
      COALESCE(SUM(r.attending), 0) AS yes,
      COALESCE(SUM(CASE WHEN r.attending = 0 THEN 1 ELSE 0 END), 0) AS no,
      COALESCE(SUM(r.guests), 0) AS guests
    FROM events e LEFT JOIN rsvps r ON r.event = e.slug
    ${scope === "*" ? "" : "WHERE e.slug = ?"}
    GROUP BY e.slug ORDER BY e.created_at DESC`;
  const st = env.DB.prepare(q);
  const { results } = await (scope === "*" ? st : st.bind(scope)).all();
  return json({ scope, events: results });
}

/* ---------------- admin: inviti da template ---------------- */

const eventOut = (ev) => ({
  slug: ev.slug, title: ev.title, deadline: ev.deadline, template: ev.template, kind: ev.kind,
  published: !!ev.published, config: safeJson(ev.config), created_at: ev.created_at, updated_at: ev.updated_at,
});

async function readJson(req, max = MAX_CONFIG + 4096) {
  if (Number(req.headers.get("content-length") || 0) > max) return null;
  try { const b = await req.json(); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch { return null; }
}

async function createEvent(req, env) {
  const body = await readJson(req);
  if (!body) return json({ error: "invalid_json" }, 400);
  const slug = str(body.slug, 60).toLowerCase();
  const title = str(body.title, 120);
  const template = TEMPLATES.has(body.template) ? body.template : "classic";
  const kind = KINDS.has(body.kind) ? body.kind : "rsvp";
  const errors = {};
  if (!SLUG_RE.test(slug)) errors.slug = "invalid";
  if (!title) errors.title = "required";
  if (Object.keys(errors).length) return json({ error: "validation", fields: errors }, 422);
  if (await findEvent(env, slug)) return json({ error: "exists", fields: { slug: "exists" } }, 409);

  const config = body.config && typeof body.config === "object" ? JSON.stringify(body.config) : "{}";
  if (config.length > MAX_CONFIG) return json({ error: "too_large" }, 413);
  const password = randomPassword();
  await env.DB.prepare(
    "INSERT INTO events (slug, title, admin_hash, template, kind, config, published, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))"
  ).bind(slug, title, await hashPassword(password), template, kind, config).run();
  return json({ event: eventOut(await findEvent(env, slug)), password }, 201);
}

async function getEventAdmin(env, slug) {
  const ev = await findEvent(env, slug);
  return ev ? json({ event: eventOut(ev) }) : json({ error: "not_found" }, 404);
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
  if (!sets.length) return json({ event: eventOut(ev) });
  sets.push("updated_at = datetime('now')");
  await env.DB.prepare(`UPDATE events SET ${sets.join(", ")} WHERE slug = ?`).bind(...vals, slug).run();
  return json({ event: eventOut(await findEvent(env, slug)) });
}

async function deleteEvent(env, slug) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM rsvps WHERE event = ?").bind(slug),
    env.DB.prepare("DELETE FROM assets WHERE event = ?").bind(slug),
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

async function loadResponses(env, slug) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, email, attending, guests, data, created_at, updated_at FROM rsvps WHERE event = ? ORDER BY updated_at DESC"
  ).bind(slug).all();
  return results.map((r) => ({ ...r, attending: !!r.attending, data: safeJson(r.data) }));
}

async function listResponses(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  return json({ event: { slug: ev.slug, title: ev.title, deadline: ev.deadline }, responses: await loadResponses(env, slug) });
}

async function deleteResponse(env, slug, id) {
  const r = await env.DB.prepare("DELETE FROM rsvps WHERE event = ? AND id = ?").bind(slug, Number(id)).run();
  return json({ ok: r.meta.changes > 0 });
}

async function exportCsv(env, slug, sepParam) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  const rows = await loadResponses(env, slug);
  const sep = sepParam === "," ? "," : ";"; // ";" = Excel con impostazioni italiane

  const extra = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
  // inviti da template: le domande personalizzate hanno un id (q_xxxx), nel CSV va il testo della domanda
  const qLabels = Object.fromEntries((safeJson(ev.config).rsvp?.questions || []).map((q) => [q.id, String(q.label || q.id)]));
  const header = ["Nome", "Email", "Partecipa", "Ospiti", ...extra.map((k) => qLabels[k] || CSV_LABELS[k] || k), "Inviato il", "Aggiornato il"];
  const lines = [header, ...rows.map((r) => [
    r.name, r.email, r.attending ? "Sì" : "No", r.guests,
    ...extra.map((k) => fmt(r.data[k])),
    r.created_at, r.updated_at,
  ])].map((cols) => cols.map((c) => csvCell(c, sep)).join(sep));

  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="rsvp-${slug}-${date}.csv"`,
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
    "access-control-allow-headers": "content-type, authorization",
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
