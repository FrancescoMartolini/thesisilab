import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../lib/api.js";
import NewEvent from "./NewEvent.jsx";
import { MESSAGES } from "../rsvp/messages.js";
import "./admin.css";

const EventEditor = lazy(() => import("./EventEditor.jsx"));

const KEY = "sisilab-admin";
const LABELS = { ...MESSAGES.it.labels, message: "Messaggio", privacy: "Consenso privacy", diet: "Esigenze alimentari" };
const baseLabel = (k) => LABELS[k] || k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const fmtVal = (v) => (v === true ? "Sì" : v === false ? "No" : Array.isArray(v) ? v.join(", ") : v ?? "");
const fmtDate = (s) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "");

function loadSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY));
    return s && s.exp > Date.now() ? s : null;
  } catch { return null; }
}

export default function AdminApp({ initialEvent = "", initialView = "responses" }) {
  const [session, setSession] = useState(loadSession);
  const [slug, setSlug] = useState(initialEvent);
  const [view, setView] = useState(initialView);
  useEffect(() => { document.title = "Risposte RSVP — The Sisi Lab"; }, []);

  const logout = useCallback(() => { sessionStorage.removeItem(KEY); setSession(null); }, []);
  const go = useCallback((s, v = "responses") => {
    setSlug(s); setView(v);
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    history.replaceState(null, "", `${base}/admin${s ? "/" + s : ""}${s && v === "edit" ? "/edit" : ""}`);
    scrollTo(0, 0);
  }, []);

  if (!session) return <Login initialEvent={slug} onLogin={(s) => { sessionStorage.setItem(KEY, JSON.stringify(s)); setSession(s); if (s.scope !== "*") go(s.scope); }} />;
  const active = session.scope === "*" ? slug : session.scope;
  const master = session.scope === "*";
  let body;
  if (active && master && view === "edit") {
    body = <Suspense fallback={null}><EventEditor key={active} slug={active} token={session.token} onBack={() => go("")} onResponses={() => go(active)} onAuthError={logout} /></Suspense>;
  } else if (active) {
    body = <EventView key={active} slug={active} token={session.token} onBack={master ? () => go("") : null} onEdit={master ? () => go(active, "edit") : null} onAuthError={logout} />;
  } else if (view === "new") {
    body = <NewEvent token={session.token} onCancel={() => go("")} onCreated={(s) => go(s, "edit")} onAuthError={logout} />;
  } else {
    body = <EventList token={session.token} master={master} onPick={go} onNew={() => setView("new")} onAuthError={logout} />;
  }
  return (
    <div className="adm">
      <header className="adm-bar">
        <span className="adm-brand">The Sisi Lab · <em>RSVP</em></span>
        <button className="adm-ghost" onClick={logout}>Esci</button>
      </header>
      {body}
    </div>
  );
}

function Login({ initialEvent, onLogin }) {
  const [event, setEvent] = useState(initialEvent);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      onLogin(await api("/api/admin/login", { method: "POST", body: { password, event: event.trim() } }));
    } catch (x) {
      setErr(x instanceof ApiError && x.status === 401 ? "Password o codice evento non corretti." : "Impossibile contattare il server. Riprova.");
    } finally { setBusy(false); }
  };
  return (
    <div className="adm adm--center">
      <form className="adm-login" onSubmit={submit}>
        <h1>Risposte degli invitati</h1>
        <p className="adm-muted">Accedi per vedere le conferme e scaricare il file CSV.</p>
        <label>Codice evento
          <input value={event} onChange={(e) => setEvent(e.target.value)} placeholder="es. sofia-giulio" autoCapitalize="none" autoCorrect="off" spellCheck="false" />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button className="adm-primary" disabled={busy}>{busy ? "Accesso…" : "Accedi"}</button>
        <p className="adm-error" role="alert">{err}</p>
        <p className="adm-muted adm-small">The Sisi Lab: lascia vuoto il codice evento e usa la password master per vedere tutti gli eventi.</p>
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

function EventList({ token, master, onPick, onNew, onAuthError }) {
  const [{ loading, data, error }] = useLoad(() => api("/api/admin/events", { token }), [token], onAuthError);
  return (
    <main className="adm-main">
      <div className="adm-head">
        <h1>Eventi</h1>
        {master && <button className="adm-primary" onClick={onNew}>+ Nuovo invito</button>}
      </div>
      {loading && <p className="adm-muted">Caricamento…</p>}
      {error && <p className="adm-error">{error}</p>}
      {data && !data.events.length && <p className="adm-muted">Ancora nessun evento. Crea il primo invito con il pulsante qui sopra.</p>}
      <ul className="adm-events">
        {data?.events.map((e) => (
          <li key={e.slug} className="adm-event">
            <button onClick={() => onPick(e.slug)}>
              <strong>{e.title}</strong>
              <span className="adm-muted">{e.slug} · {e.template ? "da template" : "su misura"}</span>
              <span>{e.responses} risposte · {e.yes} sì · {e.guests} persone</span>
            </button>
            {e.template && <span className={`adm-pill ${e.published ? "yes" : "draft"}`}>{e.published ? "Online" : "Bozza"}</span>}
            {master && e.template && <button className="adm-secondary adm-edit" onClick={() => onPick(e.slug, "edit")}>Modifica invito</button>}
          </li>
        ))}
      </ul>
    </main>
  );
}

function EventView({ slug, token, onBack, onEdit, onAuthError }) {
  const [{ loading, data, error }, reload] = useLoad(() => api(`/api/admin/events/${slug}/responses`, { token }), [slug, token], onAuthError);
  const [{ data: evData }] = useLoad(() => api(`/api/admin/events/${slug}`, { token }), [slug, token], onAuthError);
  // domande personalizzate degli inviti da template: id -> testo della domanda
  const qLabels = useMemo(() => Object.fromEntries((evData?.event?.config?.rsvp?.questions || []).map((q) => [q.id, q.label])), [evData]);
  const label = (k) => qLabels[k] || baseLabel(k);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [dl, setDl] = useState("");

  const rows = data?.responses || [];
  const extra = useMemo(() => [...new Set(rows.flatMap((r) => Object.keys(r.data)))], [rows]);
  const stats = useMemo(() => ({
    total: rows.length,
    yes: rows.filter((r) => r.attending).length,
    no: rows.filter((r) => !r.attending).length,
    people: rows.reduce((n, r) => n + (r.attending ? r.guests : 0), 0),
  }), [rows]);
  const shown = rows.filter((r) =>
    (filter === "all" || (filter === "yes") === r.attending) &&
    (!q || `${r.name} ${r.email}`.toLowerCase().includes(q.toLowerCase()))
  );

  const download = async (sep) => {
    setDl("…");
    try {
      const res = await api(`/api/admin/events/${slug}/export.csv?sep=${encodeURIComponent(sep)}`, { token, raw: true });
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
    try { await api(`/api/admin/events/${slug}/responses/${r.id}`, { method: "DELETE", token }); reload(); }
    catch (x) { if (x instanceof ApiError && x.status === 401) onAuthError(); }
  };

  return (
    <main className="adm-main">
      <div className="adm-head">
        {onBack && <button className="adm-ghost adm-back" onClick={onBack}>‹ Tutti gli eventi</button>}
        {onEdit && evData?.event?.template && <button className="adm-secondary" onClick={onEdit}>Modifica invito</button>}
      </div>
      <h1>{data?.event.title || slug}</h1>
      {data?.event.deadline && <p className="adm-muted">Scadenza RSVP: {new Date(data.event.deadline).toLocaleDateString("it-IT", { dateStyle: "long" })}</p>}

      <section className="adm-stats" aria-label="Riepilogo">
        <div><b>{stats.total}</b><span>risposte</span></div>
        <div><b>{stats.yes}</b><span>ci saranno</span></div>
        <div><b>{stats.no}</b><span>non ci saranno</span></div>
        <div><b>{stats.people}</b><span>persone attese</span></div>
      </section>

      <section className="adm-actions">
        <button className="adm-primary" onClick={() => download(";")} disabled={!rows.length}>Scarica CSV per Excel</button>
        <button className="adm-secondary" onClick={() => download(",")} disabled={!rows.length}>CSV (virgola) per Google Sheets / Numbers</button>
        <button className="adm-ghost" onClick={reload}>Aggiorna</button>
        {dl && <span className="adm-muted">{dl}</span>}
      </section>

      <section className="adm-filters">
        <input type="search" placeholder="Cerca per nome o email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca" />
        <div className="adm-seg" role="group" aria-label="Filtra">
          {[["all", "Tutti"], ["yes", "Sì"], ["no", "No"]].map(([v, l]) => (
            <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>
          ))}
        </div>
      </section>

      {loading && !data && <p className="adm-muted">Caricamento…</p>}
      {error && <p className="adm-error">{error}</p>}
      {data && !rows.length && <p className="adm-muted">Ancora nessuna risposta.</p>}

      {shown.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr>
              <th>Nome</th><th>Email</th><th>Partecipa</th><th>Persone</th>
              {extra.map((k) => <th key={k}>{label(k)}</th>)}
              <th>Ultimo invio</th><th><span className="sr">Azioni</span></th>
            </tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td data-l="Nome"><strong>{r.name}</strong></td>
                  <td data-l="Email"><a href={`mailto:${r.email}`}>{r.email}</a></td>
                  <td data-l="Partecipa"><span className={`adm-pill ${r.attending ? "yes" : "no"}`}>{r.attending ? "Sì" : "No"}</span></td>
                  <td data-l="Persone">{r.attending ? r.guests : "—"}</td>
                  {extra.map((k) => <td key={k} data-l={label(k)}>{fmtVal(r.data[k])}</td>)}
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
