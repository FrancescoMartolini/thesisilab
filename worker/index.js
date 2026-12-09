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

  if (p[0] === "admin") {
    if (p[1] === "login" && m === "POST") return login(req, env);
    const scope = await auth(req, env);
    if (!scope) return json({ error: "unauthorized" }, 401);
    if (p[1] === "events" && p.length === 2 && m === "GET") return listEvents(env, scope);
    if (p[1] === "events" && p[2]) {
      const slug = p[2];
      if (scope !== "*" && scope !== slug) return json({ error: "forbidden" }, 403);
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
  return env.DB.prepare("SELECT slug, title, deadline, admin_hash FROM events WHERE slug = ?").bind(slug).first();
}
const isClosed = (ev) => !!ev.deadline && Date.now() > Date.parse(ev.deadline);

async function getEvent(env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
  return json({ slug: ev.slug, title: ev.title, deadline: ev.deadline, open: !isClosed(ev) });
}

async function submitRsvp(req, env, slug) {
  const ev = await findEvent(env, slug);
  if (!ev) return json({ error: "not_found" }, 404);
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
  const q = `SELECT e.slug, e.title, e.deadline,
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
  const header = ["Nome", "Email", "Partecipa", "Ospiti", ...extra.map((k) => CSV_LABELS[k] || k), "Inviato il", "Aggiornato il"];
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
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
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
