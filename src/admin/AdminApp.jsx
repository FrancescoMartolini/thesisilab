import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "../lib/api.js";
import NewEvent from "./NewEvent.jsx";
import DeleteDialog from "./DeleteDialog.jsx";
import IssueDialog from "./IssueDialog.jsx";
import Catering from "./Catering.jsx";
import { peopleText } from "../rsvp/catering.js";
import { AddressTable } from "./CardResponses.jsx";
import EventAccess from "./EventAccess.jsx";
import { CARD_KIND } from "../rsvp/address.js";
import EventTabs from "./EventTabs.jsx";
import { loadState } from "../seating/plan.js";
import { MESSAGES } from "../rsvp/messages.js";
import "./admin.css";
import { SITE } from "../config/site.js";

const EventEditor = lazy(() => import("./EventEditor.jsx"));
const Seating = lazy(() => import("./Seating.jsx"));
const PATHS = { edit: "/edit", tables: "/tavoli" };

const LABELS = { ...MESSAGES.it.labels, message: "Messaggio", privacy: "Consenso privacy", people: "Dettaglio persone", allergens: "Allergeni", diet: "Esigenze alimentari" };
const baseLabel = (k) => LABELS[k] || k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const fmtVal = (v) => (v === true ? "Sì" : v === false ? "No" : Array.isArray(v) ? v.join(", ") : v ?? "");
const cell = (k, v) => (k === "people" ? peopleText(v).split(" | ").map((p, i) => <div key={i}>{p}</div>) : fmtVal(v));
const fmtDate = (s) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "");
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/**
 * Due aree con lo stesso codice:
 *   mode "studio"  thesisilab.com/admin           The Sisi Lab: dietro Cloudflare Access (login con codice via email)
 *   mode "planner" thesisilab.com/risposte/<codice>  wedding planner: presenti e CSV di quell'evento, con la password ricevuta via email
 */
const MODES = {
  studio: { key: "sisilab-admin", api: "/api/admin", path: "/admin" },
  planner: { key: "sisilab-risposte", api: "/api/risposte", path: "/risposte" },
};

function loadSession(key) {
  try {
    const s = JSON.parse(sessionStorage.getItem(key));
    return s && s.exp > Date.now() ? s : null;
  } catch { return null; }
}

export default function AdminApp({ mode = "studio", initialEvent = "", initialView = "responses" }) {
  const M = MODES[mode];
  const [session, setSession] = useState(() => loadSession(M.key));
  const [access, setAccess] = useState(null);       // studio: null = sto verificando, true = Cloudflare Access, false = password (sviluppo)
  const [denied, setDenied] = useState(false);
  const [slug, setSlug] = useState(initialEvent);
  const [view, setView] = useState(initialView);
  const [issueOpen, setIssueOpen] = useState(false);
  const [focusTable, setFocusTable] = useState("");
  useEffect(() => { document.title = mode === "studio" ? "Admin — The Sisi Lab" : "Risposte RSVP — The Sisi Lab"; }, [mode]);

  const save = useCallback((s) => { sessionStorage.setItem(M.key, JSON.stringify(s)); setSession(s); }, [M.key]);

  // studio: con Cloudflare Access la sessione arriva da sola, senza password
  const startSession = useCallback(async () => {
    if (mode !== "studio") return;
    try {
      const r = await api(`${M.api}/session`);
      if (r.access === false) { setAccess(false); return; }
      setAccess(true); save(r);
    } catch (x) {
      setAccess(true);
      if (x instanceof ApiError && (x.status === 403 || x.status === 401)) setDenied(true);
    }
  }, [mode, M.api, save]);
  useEffect(() => { if (mode === "studio") startSession(); }, [mode, startSession]);

  const logout = useCallback(() => {
    sessionStorage.removeItem(M.key); setSession(null);
    if (mode === "studio" && access) location.href = "/cdn-cgi/access/logout"; // esce anche da Cloudflare Access
  }, [M.key, mode, access]);
  // token scaduto: con Access ne chiediamo uno nuovo, altrimenti si torna al login
  const onAuthError = useCallback(() => {
    sessionStorage.removeItem(M.key); setSession(null);
    if (mode === "studio" && access) startSession();
  }, [M.key, mode, access, startSession]);

  const go = useCallback((s, v = "responses", table = "") => {
    setSlug(s); setView(v); setFocusTable(table);
    history.replaceState(null, "", `${BASE}${M.path}${s ? "/" + s : ""}${(s && PATHS[v]) || ""}`);
    scrollTo(0, 0);
  }, [M.path]);

  if (mode === "studio" && !session) {
    if (access === null) return <div className="adm adm--center"><Monogram /><p className="adm-muted">Verifica dell'accesso…</p></div>;
    if (denied) return <Denied />;
    if (access) return <div className="adm adm--center"><Monogram /><p className="adm-muted">Accesso in corso…</p></div>;
    return <MasterLogin api={M.api} onLogin={save} />;
  }
  if (mode === "planner" && !session) return <PlannerLogin api={M.api} initialEvent={slug} onLogin={(s) => { save(s); go(s.scope, view === "tables" ? "tables" : "responses"); }} />;

  const master = mode === "studio";
  const active = master ? slug : session.scope;
  const props = { token: session.token, apiBase: M.api, onAuthError };
  let body;
  if (active && master && view === "edit") {
    body = <Suspense fallback={null}><EventEditor key={active} slug={active} {...props} onBack={() => go("")} onTab={(v) => go(active, v)} /></Suspense>;
  } else if (active && view === "tables") {
    body = <Suspense fallback={null}><Seating key={active} slug={active} {...props} focusTable={focusTable} invite={master} onBack={master ? () => go("") : null} onTab={(v) => go(active, v)} /></Suspense>;
  } else if (active) {
    body = <EventView key={active} slug={active} {...props} onBack={master ? () => go("") : null} master={master} onTab={(v, t) => go(active, v, t)} />;
  } else if (view === "new") {
    body = <NewEvent {...props} onCancel={() => go("")} onCreated={go} />;
  } else {
    body = <EventList {...props} master onPick={go} onNew={() => setView("new")} />;
  }
  return (
    <div className="adm">
      <Monogram />
      <header className="adm-bar">
        <span className="adm-brand">The Sisi Lab · <em>{master ? "Admin" : "RSVP"}</em></span>
        <span className="adm-who">
          {session.email && <span className="adm-muted adm-small">{session.email}</span>}
          {master && (
            <button className="adm-ghost adm-suggest" onClick={() => setIssueOpen(true)} title="Suggerisci una modifica" aria-label="Suggerisci una modifica">
              <span aria-hidden="true">✎</span><span className="adm-suggest-text">Suggerisci una modifica</span>
            </button>
          )}
          <button className="adm-ghost" onClick={logout}>Esci</button>
        </span>
      </header>
      {body}
      {issueOpen && <IssueDialog {...props} githubRepo={SITE.githubRepo} onClose={() => setIssueOpen(false)} />}
    </div>
  );
}

/* ---------- monogramma di The Sisi Lab: sfondo a motivo e marchio nelle schermate di accesso ---------- */

const MONO = SITE.monogram ? `${BASE}/${SITE.monogram.replace(/^\//, "")}` : "";

function Monogram() {
  if (!MONO) return null;
  return (
    <svg className="adm-mono" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="adm-mono-p" width="190" height="190" patternUnits="userSpaceOnUse">
          <image href={MONO} x="18" y="18" width="59" height="59" />
          <image href={MONO} x="113" y="113" width="59" height="59" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#adm-mono-p)" />
    </svg>
  );
}

function LoginMark() {
  return MONO ? <img className="adm-login-mark" src={MONO} alt="The Sisi Lab" /> : null;
}

function Denied() {
  return (
    <div className="adm adm--center"><Monogram />
      <div className="adm-login">
        <LoginMark />
        <h1>Accesso non autorizzato</h1>
        <p>Questa area è riservata a The Sisi Lab. Entra con un indirizzo email abilitato in Cloudflare Access.</p>
        <a className="adm-primary adm-linkbtn" href="/cdn-cgi/access/logout">Entra con un'altra email</a>
      </div>
    </div>
  );
}

// solo sviluppo locale (Cloudflare Access non configurato): password master
function MasterLogin({ api: base, onLogin }) {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { onLogin(await api(`${base}/login`, { method: "POST", body: { password } })); }
    catch (x) { setErr(x instanceof ApiError && x.status === 401 ? "Password non corretta." : "Impossibile contattare il server. Riprova."); }
    finally { setBusy(false); }
  };
  return (
    <div className="adm adm--center"><Monogram />
      <form className="adm-login" onSubmit={submit}>
        <LoginMark />
        <h1>Admin The Sisi Lab</h1>
        <p className="adm-muted adm-small">Modalità sviluppo: Cloudflare Access non è configurato, si entra con la password master.</p>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button className="adm-primary" disabled={busy}>{busy ? "Accesso…" : "Accedi"}</button>
        <p className="adm-error" role="alert">{err}</p>
      </form>
    </div>
  );
}

function PlannerLogin({ api: base, initialEvent, onLogin }) {
  const [event, setEvent] = useState(initialEvent);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { onLogin(await api(`${base}/login`, { method: "POST", body: { password, event: event.trim() } })); }
    catch (x) { setErr(x instanceof ApiError && x.status === 401 ? "Password o codice evento non corretti." : "Impossibile contattare il server. Riprova."); }
    finally { setBusy(false); }
  };
  return (
    <div className="adm adm--center"><Monogram />
      <form className="adm-login" onSubmit={submit}>
        <LoginMark />
        <h1>Risposte degli invitati</h1>
        <p className="adm-muted">Area riservata dell'evento: inserisci il codice e la password ricevuti via email da The Sisi Lab.</p>
        <label>Codice evento
          <input value={event} onChange={(e) => setEvent(e.target.value)} placeholder="es. sofia-giulio" autoCapitalize="none" autoCorrect="off" spellCheck="false" required />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button className="adm-primary" disabled={busy}>{busy ? "Accesso…" : "Accedi"}</button>
        <p className="adm-error" role="alert">{err}</p>
      </form>
    </div>
  );
}

function useLoad(fn, deps, onAuthError) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try { setState({ loading: false, data: await fn(), error: "" }); }
    catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setState({ loading: false, data: null, error: x instanceof ApiError && x.status === 404 ? "Evento non trovato." : "Errore di caricamento." });
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return [state, load];
}

// ricerca senza maiuscole né accenti: "nicolo" trova "Nicolò"
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function EventList({ token, apiBase, master, onPick, onNew, onAuthError }) {
  const [{ loading, data, error }, reload] = useLoad(() => api(`${apiBase}/events`, { token }), [token], onAuthError);
  const [toDelete, setToDelete] = useState(null);
  const [notice, setNotice] = useState("");
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const searchBtn = useRef(null);
  const closeSearch = () => { setSearching(false); setQ(""); searchBtn.current?.focus(); };
  const events = data?.events || [];
  const words = plain(q).split(/\s+/).filter(Boolean);
  const shown = events.filter((e) => {
    const text = plain(`${e.title} ${e.slug} ${e.external_domain || ""}`);
    return words.every((w) => text.includes(w));
  });
  return (
    <main className="adm-main">
      {toDelete && <DeleteDialog event={toDelete} token={token} onAuthError={onAuthError} onClose={() => setToDelete(null)}
        onDeleted={() => { setNotice(`«${toDelete.title}» eliminato.`); setToDelete(null); reload(); }} />}
      <div className="adm-head">
        <h1>Eventi</h1>
        <div className="adm-head-actions">
          <button ref={searchBtn} className="adm-secondary" aria-expanded={searching} onClick={() => (searching ? closeSearch() : setSearching(true))}>
            {searching ? "Chiudi ricerca" : "Cerca inviti"}
          </button>
          {master && <button className="adm-primary" onClick={onNew}>+ Nuovo invito</button>}
        </div>
      </div>
      {searching && (
        <div className="adm-filters" role="search">
          <input type="search" autoFocus placeholder="Nomi degli sposi o indirizzo" aria-label="Cerca inviti" value={q}
            autoCorrect="off" spellCheck="false" enterKeyHint="search"
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") closeSearch(); }} />
          <span className={words.length ? "adm-muted" : "sr"} role="status">
            {data && words.length ? (shown.length ? `${shown.length} ${shown.length === 1 ? "invito trovato" : "inviti trovati"}` : "Nessun invito trovato") : ""}
          </span>
        </div>
      )}
      {loading && <p className="adm-muted">Caricamento…</p>}
      {error && <p className="adm-error">{error}</p>}
      {notice && <p className="adm-notice" role="status">{notice}</p>}
      {data && !data.events.length && <p className="adm-muted">Ancora nessun evento. Crea il primo invito con il pulsante qui sopra.</p>}
      <ul className="adm-events">
        {shown.map((e) => (
          <li key={e.slug} className="adm-event">
            <button className="adm-event-main" onClick={() => onPick(e.slug)}>
              <strong>{e.title}</strong>
              <span className="adm-muted">{e.slug} · {e.kind === CARD_KIND ? "bigliettino fisico" : e.kind === "site" ? "sito a più pagine" : e.template ? "da template" : "su misura"}{e.hosting === "external" && e.external_domain ? ` · ${e.external_domain}` : ""}</span>
              <span>{e.kind === CARD_KIND ? `${e.responses} ${e.responses === 1 ? "indirizzo" : "indirizzi"}` : `${e.responses} risposte · ${e.yes} sì · ${e.guests} persone`}</span>
            </button>
            {(e.template || e.kind === CARD_KIND) && <span className={`adm-pill ${e.published ? "yes" : "draft"}`}>{e.published ? "Online" : "Bozza"}</span>}
            {master && (
              <div className="adm-event-actions">
                {e.kind === CARD_KIND
                  ? <button className="adm-secondary" onClick={() => onPick(e.slug)}>Link e indirizzi</button>
                  : <button className="adm-secondary" onClick={() => onPick(e.slug, "tables")}>Tavoli</button>}
                {e.template && <button className="adm-secondary" onClick={() => onPick(e.slug, "edit")}>Modifica invito</button>}
                <button className="adm-del" onClick={() => { setNotice(""); setToDelete(e); }} aria-label={`Elimina ${e.title}`}>Elimina</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}

/** Tavolo del gruppo; se sono seduti in tavoli diversi, uno per persona. */
function SeatLinks({ seating, id, onOpen }) {
  const gs = seating.guests.filter((g) => g.r === id);
  const name = (t) => seating.tables.find((x) => x.id === t)?.name || "Senza tavolo";
  if (new Set(gs.map((g) => g.t)).size === 1) return <button className="adm-seat" onClick={() => onOpen(gs[0].t)}>{name(gs[0].t)}</button>;
  return gs.map((g) => <button key={g.key} className="adm-seat" onClick={() => onOpen(g.t)}>{g.alias || g.name}: {name(g.t)}</button>);
}

function EventView({ slug, token, apiBase, onBack, master, onTab, onAuthError }) {
  const [{ loading, data, error }, reload] = useLoad(() => api(`${apiBase}/events/${slug}/responses`, { token }), [slug, token], onAuthError);
  const [{ data: evData }] = useLoad(() => api(`${apiBase}/events/${slug}`, { token }), [slug, token], onAuthError);
  const [{ data: seat }] = useLoad(() => api(`${apiBase}/events/${slug}/seating`, { token }), [slug, token], onAuthError);
  // tavolo di ogni persona, dalle risposte di adesso (se i tavoli non si caricano, la pagina funziona lo stesso)
  const seating = useMemo(() => (seat && data ? loadState(seat.plan, data.responses, seat.couple) : null), [seat, data]);
  const seated = !!seating?.guests.some((g) => g.t && g.r !== "c");
  // domande personalizzate degli inviti da template: id -> testo della domanda
  const qLabels = useMemo(() => Object.fromEntries((evData?.event?.config?.rsvp?.questions || []).map((q) => [q.id, q.label])), [evData]);
  const label = (k) => qLabels[k] || baseLabel(k);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [dl, setDl] = useState("");

  const rows = data?.responses || [];
  const card = data?.event.kind === CARD_KIND;   // bigliettino fisico: solo indirizzi, niente presenze, catering e tavoli
  const extra = useMemo(() => [...new Set(rows.flatMap((r) => Object.keys(r.data)))], [rows]);
  const stats = useMemo(() => ({
    total: rows.length,
    yes: rows.filter((r) => r.attending).length,
    no: rows.filter((r) => !r.attending).length,
    people: rows.reduce((n, r) => n + (r.attending ? r.guests : 0), 0),
  }), [rows]);
  const shown = rows.filter((r) =>
    (filter === "all" || (filter === "yes") === r.attending) &&
    (!q || `${r.name} ${r.email}${card ? ` ${r.data.city} ${r.data.address}` : ""}`.toLowerCase().includes(q.toLowerCase()))
  );

  const download = async (sep, view = "") => {
    setDl("…");
    try {
      const res = await api(`${apiBase}/events/${slug}/export.csv?sep=${encodeURIComponent(sep)}${view ? `&view=${view}` : ""}`, { token, raw: true });
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || `rsvp-${slug}.csv`;
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setDl("");
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setDl("Download non riuscito.");
    }
  };

  const remove = async (r) => {
    if (!confirm(`Eliminare la risposta di ${r.name}?`)) return;
    try { await api(`${apiBase}/events/${slug}/responses/${r.id}`, { method: "DELETE", token }); reload(); }
    catch (x) { if (x instanceof ApiError && x.status === 401) onAuthError(); }
  };

  return (
    <main className="adm-main">
      <div className="adm-head">
        {onBack && <button className="adm-ghost adm-back" onClick={onBack}>‹ Tutti gli eventi</button>}
      </div>
      <h1>{data?.event.title || slug}</h1>
      {!card && data && <EventTabs active="responses" unseated={seating?.guests.filter((g) => !g.t).length} invite={master && !!evData?.event?.template} onTab={onTab} />}
      {master && evData && <EventAccess event={evData.event} token={token} onAuthError={onAuthError} />}
      {data?.event.deadline && <p className="adm-muted">Scadenza RSVP: {new Date(data.event.deadline).toLocaleDateString("it-IT", { dateStyle: "long" })}</p>}

      {card ? <h2 className="adm-count">{rows.length} {rows.length === 1 ? "indirizzo ricevuto" : "indirizzi ricevuti"}</h2> : <section className="adm-stats" aria-label="Riepilogo">
        <div><b>{stats.total}</b><span>risposte</span></div>
        <div><b>{stats.yes}</b><span>ci saranno</span></div>
        <div><b>{stats.no}</b><span>non ci saranno</span></div>
        <div><b>{stats.people}</b><span>persone attese</span></div>
      </section>}

      <section className="adm-actions">
        <button className="adm-primary" onClick={() => download(";")} disabled={!rows.length}>Scarica CSV per Excel</button>
        <button className="adm-secondary" onClick={() => download(",")} disabled={!rows.length}>CSV (virgola) per Google Sheets / Numbers</button>
        <button className="adm-ghost" onClick={reload}>Aggiorna</button>
        {dl && <span className="adm-muted">{dl}</span>}
      </section>

      {!card && <Catering rows={rows} title={data?.event.title || slug} onDownload={() => download(";", "people")} />}

      <section className="adm-filters">
        <input type="search" placeholder={card ? "Cerca per nome, email o città" : "Cerca per nome o email"} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca" />
        {!card && <div className="adm-seg" role="group" aria-label="Filtra">
          {[["all", "Tutti"], ["yes", "Sì"], ["no", "No"]].map(([v, l]) => (
            <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>
          ))}
        </div>}
      </section>

      {loading && !data && <p className="adm-muted">Caricamento…</p>}
      {error && <p className="adm-error">{error}</p>}
      {data && !rows.length && <p className="adm-muted">{card ? "Ancora nessun indirizzo." : "Ancora nessuna risposta."}</p>}

      {card && shown.length > 0 && <AddressTable rows={shown} fmtDate={fmtDate} onRemove={remove} />}
      {!card && shown.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr>
              <th>Nome</th><th>Email</th><th>Partecipa</th><th>Persone</th>
              {extra.map((k) => <th key={k}>{label(k)}</th>)}
              {seated && <th>Tavolo</th>}
              <th>Ultimo invio</th><th><span className="sr">Azioni</span></th>
            </tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td data-l="Nome"><strong>{r.name}</strong></td>
                  <td data-l="Email"><a href={`mailto:${r.email}`}>{r.email}</a></td>
                  <td data-l="Partecipa"><span className={`adm-pill ${r.attending ? "yes" : "no"}`}>{r.attending ? "Sì" : "No"}</span></td>
                  <td data-l="Persone">{r.attending ? r.guests : "—"}</td>
                  {extra.map((k) => <td key={k} data-l={label(k)}>{r.data[k] === undefined ? "" : cell(k, r.data[k])}</td>)}
                  {seated && <td data-l="Tavolo">{r.attending && <SeatLinks seating={seating} id={r.id} onOpen={(t) => onTab("tables", t)} />}</td>}
                  <td data-l="Ultimo invio">{fmtDate(r.updated_at)}</td>
                  <td><button className="adm-del" onClick={() => remove(r)} aria-label={`Elimina ${r.name}`}>Elimina</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
