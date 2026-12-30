import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "../lib/api.js";
import EventTabs from "./EventTabs.jsx";
import { COUPLE_TABLE, SEATS_MAX, autoSeat, byGroup, isUnnamed, loadState, needs, people, seatedAt, shown, toPlan } from "../seating/plan.js";
import "./seating.css";

/**
 * Pagina Tavoli: la usano sia The Sisi Lab sia la wedding planner (stesse API, percorso diverso).
 * Si scelgono le persone, poi il tavolo. Ogni modifica si salva da sola; la versione evita che due persone si sovrascrivano.
 */
const rid = (p) => p + Math.random().toString(36).slice(2, 10).padEnd(6, "0");

export default function Seating({ slug, token, apiBase, onAuthError, onBack, onTab, invite, focusTable }) {
  const [s, setS] = useState(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [hist, setHist] = useState([]);
  const [sel, setSel] = useState([]);
  const [sub, setSub] = useState("sala");
  const [q, setQ] = useState("");
  const [dialog, setDialog] = useState(null);
  const url = `${apiBase}/events/${slug}`;

  const load = useCallback(async () => {
    try {
      const [seat, res] = await Promise.all([api(`${url}/seating`, { token }), api(`${url}/responses`, { token })]);
      sync.current.version = seat.version;
      sync.current.next = null;
      setTitle(res.event.title); setS(loadState(seat.plan, res.responses, seat.couple));
      setHist([]); setSel([]); setError("");
      return true;
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) onAuthError();
      else setError(x instanceof ApiError && x.status === 404 ? "Evento non trovato." : "Errore di caricamento. Riprova tra poco.");
      return false;
    }
  }, [url, token]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- salvataggio automatico ---------- */
  const sync = useRef({ version: 0, next: null, busy: false, timer: 0, alive: true });
  const flush = useCallback(async () => {
    const x = sync.current;
    clearTimeout(x.timer);
    if (x.busy || !x.next) return;
    const plan = x.next;
    x.next = null; x.busy = true;
    if (x.alive) setStatus("Salvataggio…");
    let again = true;
    try {
      x.version = (await api(`${url}/seating`, { method: "PUT", token, body: { plan, version: x.version } })).version;
      if (x.alive && !x.next) setStatus("Salvato");
    } catch (e) {
      again = false;
      if (e instanceof ApiError && e.status === 409) {
        x.next = null;
        if (x.alive) { await load(); setStatus("Un'altra persona ha modificato i tavoli: ecco la versione aggiornata. La tua ultima modifica non è stata salvata."); }
      } else {
        x.next ||= plan;   // resta da salvare: si riprova alla prossima modifica o con il pulsante
        if (e instanceof ApiError && e.status === 401) onAuthError();
        else if (x.alive) setStatus("error");
      }
    } finally { x.busy = false; }
    if (again && x.next) flush();
  }, [url, token, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const queue = (state) => {
    const x = sync.current;
    x.next = toPlan(state); setStatus("Salvataggio…");
    clearTimeout(x.timer); x.timer = setTimeout(flush, 500);
  };
  const act = (f) => {
    const next = f(s);
    setHist((h) => [...h.slice(-49), s]); setS(next); queue(next);
  };
  const undo = () => { const prev = hist.at(-1); setHist(hist.slice(0, -1)); setSel([]); setS(prev); queue(prev); };

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const x = sync.current;
    x.alive = true;
    const warn = (e) => { if (x.next || x.busy) { flush(); e.preventDefault(); e.returnValue = ""; } };
    addEventListener("beforeunload", warn);
    return () => { x.alive = false; removeEventListener("beforeunload", warn); flush(); };   // si cambia scheda: salva subito
  }, [flush]);
  const ready = !!s;
  useEffect(() => { if (ready && focusTable) document.getElementById(`tav-${focusTable}`)?.scrollIntoView({ block: "center" }); }, [ready, focusTable]);

  const free = useMemo(() => (s ? s.guests.filter((g) => !g.t) : []), [s]);
  if (!s) return <main className="adm-main">{error ? <><p className="adm-error">{error}</p><button className="adm-secondary adm-back" onClick={load}>Riprova</button></> : <p className="adm-muted">Caricamento…</p>}</main>;

  const first = s.tables.length === 1;
  const view = first ? "sala" : sub;
  const picked = s.guests.filter((g) => sel.includes(g.key));
  const over = s.tables.filter((t) => seatedAt(s, t.id).length > t.seats);
  const unnamed = s.guests.filter(isUnnamed);
  const term = q.trim().toLowerCase();
  const list = term ? s.guests.filter((g) => `${shown(g)} ${g.groupLabel}`.toLowerCase().includes(term)) : free;
  const lostText = (e) => `${e.alias || e.name || "Un ospite"} non viene più: si è liberato un posto al tavolo ${s.tables.find((t) => t.id === e.t)?.name || ""}.`;

  const toggle = (keys) => setSel((p) => (keys.every((k) => p.includes(k)) ? p.filter((k) => !keys.includes(k)) : [...new Set([...p, ...keys])]));
  const sit = (t) => { act((x) => ({ ...x, guests: x.guests.map((g) => (sel.includes(g.key) ? { ...g, t } : g)) })); setSel([]); };
  const chip = (g) => (
    <li key={g.key}><button type="button" className="st-chip" aria-pressed={sel.includes(g.key)} onClick={() => toggle([g.key])}>{shown(g)}{needs(g) && <small>{needs(g)}</small>}</button></li>
  );

  const saveDialog = (v) => {
    const d = dialog;
    setDialog(null);
    if (d.kind === "table") act((x) => ({ ...x, tables: d.item ? x.tables.map((t) => (t.id === d.item.id ? { ...t, ...v } : t)) : [...x.tables, { id: rid("t"), shape: "tondo", ...v }] }));
    else if (!d.item) act((x) => { const key = rid("x"); return { ...x, guests: [...x.guests, { key, r: "x", i: 0, name: v.name, alias: "", t: "", group: key, groupLabel: v.name, meals: [], allergens: [], notes: "", known: true }] }; });
    else act((x) => ({ ...x, guests: x.guests.map((g) => (g.key !== d.item.key ? g : g.r === "x" ? { ...g, name: v.name, groupLabel: v.name } : { ...g, alias: v.name === g.name ? "" : v.name })) }));
  };
  const removeTable = (id) => { setDialog(null); act((x) => ({ ...x, tables: x.tables.filter((t) => t.id !== id), guests: x.guests.map((g) => (g.t === id ? { ...g, t: "" } : g)), lost: x.lost.filter((e) => e.t !== id) })); };
  const removeExtra = (key) => { setSel([]); act((x) => ({ ...x, guests: x.guests.filter((g) => g.key !== key) })); };
  const runAuto = () => { setSel([]); act(autoSeat); };

  return (
    <main className={`adm-main st ${picked.length ? "has-sel" : ""}`}>
      {onBack && <div className="adm-head"><button className="adm-ghost adm-back" onClick={onBack}>‹ Tutti gli eventi</button></div>}
      <div>
        <h1>{title || slug}</h1>
        <p className="adm-muted">{people(s.guests.length)}, {s.guests.length - free.length} già a tavola, {s.tables.reduce((n, t) => n + t.seats, 0)} posti in {s.tables.length === 1 ? "1 tavolo" : `${s.tables.length} tavoli`}</p>
      </div>
      <EventTabs active="tables" unseated={free.length} invite={invite} onTab={onTab} />
      <p className="st-status" role="status">{status === "error"
        ? <>Modifiche non salvate: controlla la connessione. <button type="button" className="st-link" onClick={flush}>Riprova</button></> : status}</p>

      {!first && (
        <div className="adm-seg" role="group" aria-label="Vista">
          <button aria-pressed={view === "sala"} onClick={() => setSub("sala")}>Disponi gli ospiti</button>
          <button aria-pressed={view === "liste"} onClick={() => { setSel([]); setSub("liste"); }}>Elenchi</button>
        </div>
      )}

      {view === "liste" ? <Lists s={s} title={title} slug={slug} free={free} /> : <>
        {(s.lost.length > 0 || (!first && (over.length > 0 || unnamed.length > 0))) && (
          <ul className="st-note">
            {s.lost.length > 0 && <li>{s.lost.map((e, i) => <span key={i} className="st-lost">{lostText(e)}</span>)}<button type="button" className="st-link" onClick={() => act((x) => ({ ...x, lost: [] }))}>Ho capito</button></li>}
            {over.map((t) => <li key={t.id}>Il tavolo {t.name} ha {people(seatedAt(s, t.id).length - t.seats)} di troppo.</li>)}
            {unnamed.length > 0 && <li>Prima della stampa manca il nome di {people(unnamed.length)}: {unnamed.map((g) => <button key={g.key} type="button" className="st-link" onClick={() => setDialog({ kind: "guest", item: g })}>{shown(g)}</button>)}</li>}
          </ul>
        )}
        {first
          ? <p>Il tavolo degli sposi è pronto. Aggiungi il primo tavolo e potrai far sedere gli ospiti.</p>
          : <div className="adm-actions">
              <button className="adm-secondary" onClick={runAuto} disabled={!free.length}>Riempi da solo</button>
              <button className="adm-ghost" onClick={() => setDialog({ kind: "guest" })}>+ Ospite</button>
              <button className="adm-ghost" onClick={undo} disabled={!hist.length}>Annulla</button>
            </div>}

        <div className={`st-plan ${first ? "is-first" : ""}`}>
          {!first && (
            <section className="st-tray" aria-label="Ospiti">
              <h2>{free.length ? `Senza tavolo: ${free.length}` : "Tutti hanno un tavolo"}</h2>
              <input type="search" placeholder="Cerca un ospite" aria-label="Cerca un ospite" value={q} onChange={(e) => setQ(e.target.value)} />
              {byGroup(list).map((gs) => (
                <div key={gs[0].group} className="st-group">
                  {gs.length > 1 && <button type="button" aria-pressed={gs.every((g) => sel.includes(g.key))} onClick={() => toggle(gs.map((g) => g.key))}><span>{gs[0].groupLabel}</span><span>Tutti e {gs.length}</span></button>}
                  <ul>{gs.map(chip)}</ul>
                </div>
              ))}
              {term && !list.length && <p>Nessun ospite trovato.</p>}
            </section>
          )}
          <div className="st-tables">
            {s.tables.map((t) => {
              const gs = seatedAt(s, t.id), left = t.seats - gs.length;
              return (
                <article key={t.id} id={`tav-${t.id}`} className={`st-table ${left < 0 ? "is-over" : ""}`}>
                  <header><h3>{t.name}</h3><button type="button" className="st-link" aria-label={`Modifica il tavolo ${t.name}`} onClick={() => setDialog({ kind: "table", item: t })}>Modifica</button></header>
                  <TablePicture t={t} guests={gs} />
                  <p className={left < 0 ? "adm-error" : "adm-muted"}>{left < 0 ? `${people(-left)} di troppo` : !left ? "Completo" : left === 1 ? "1 posto libero" : `${left} posti liberi`}</p>
                  <ul>{gs.map(chip)}</ul>
                </article>
              );
            })}
            <button type="button" className="st-new" onClick={() => setDialog({ kind: "table" })}><span aria-hidden="true">+</span>Nuovo tavolo</button>
          </div>
        </div>
      </>}

      {picked.length > 0 && view === "sala" && (
        <div className="st-bar" role="region" aria-label="Persone scelte">
          <p role="status">{picked.length < 3 ? picked.map(shown).join(" e ") : people(picked.length)}: scegli il tavolo.</p>
          {picked.length === 1 && <button type="button" onClick={() => setDialog({ kind: "guest", item: picked[0] })}>Modifica nome</button>}
          {picked.length === 1 && picked[0].r === "x" && <button type="button" onClick={() => removeExtra(picked[0].key)}>Elimina</button>}
          {picked.some((g) => g.t) && <button type="button" onClick={() => sit("")}>Togli dal tavolo</button>}
          <button type="button" onClick={() => setSel([])}>Chiudi</button>
          <div className="st-quick">
            {s.tables.filter((t) => picked.some((g) => g.t !== t.id)).map((t) => {
              const left = t.seats - seatedAt(s, t.id).length;
              return <button key={t.id} type="button" onClick={() => sit(t.id)}>{t.name}<small>{left > 0 ? `${left} ${left === 1 ? "libero" : "liberi"}` : "pieno"}</small></button>;
            })}
          </div>
        </div>
      )}
      {dialog && <EditDialog {...dialog} onSave={saveDialog} onClose={() => setDialog(null)} onDelete={removeTable} />}
    </main>
  );
}

/* ---------- tavolo disegnato: un cerchio per posto, rosso pieno = allergie ---------- */

function TablePicture({ t, guests }) {
  const n = Math.max(t.seats, guests.length), long = t.shape === "lungo", top = Math.ceil(n / 2);
  const W = long ? Math.max(200, top * 38 + 20) : 200, r = !long && n > 14 ? 9 : 13;
  const pos = (i) => long
    ? (i < top ? [W / 2 + (i - (top - 1) / 2) * 38, 52] : [W / 2 + (i - top - (n - top - 1) / 2) * 38, 148])
    : [100 + 78 * Math.sin((2 * Math.PI * i) / n), 100 - 78 * Math.cos((2 * Math.PI * i) / n)];
  return (
    <svg viewBox={`0 0 ${W} 200`} role="img" aria-label={`${guests.length} posti occupati su ${t.seats}`}>
      {long ? <rect className="st-top" x="12" y="72" width={W - 24} height="56" rx="6" /> : <circle className="st-top" cx="100" cy="100" r="54" />}
      <text x={W / 2} y="100" className="st-count">{guests.length} / {t.seats}</text>
      {Array.from({ length: n }, (_, i) => {
        const [x, y] = pos(i), g = guests[i];
        return (
          <g key={i} className={g ? (g.allergens.length ? "st-seat is-allergic" : "st-seat") : "st-seat is-free"}>
            <circle cx={x} cy={y} r={r} />
            {g && r > 9 && <text x={x} y={y}>{shown(g).split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- finestra: tavolo (nome, quante persone) oppure ospite (nome) ---------- */

function EditDialog({ kind, item, onSave, onClose, onDelete }) {
  const ref = useRef(null);
  const table = kind === "table";
  const [name, setName] = useState(item ? (table ? item.name : isUnnamed(item) ? "" : shown(item)) : "");
  const [seats, setSeats] = useState(item && table ? item.seats : 8);
  const [shape, setShape] = useState(item && table ? item.shape : "tondo");
  useEffect(() => { ref.current?.showModal(); }, []);
  const submit = (e) => {
    e.preventDefault();
    if (name.trim()) onSave(table ? { name: name.trim(), seats: Number(seats), shape } : { name: name.trim() });
  };
  return (
    <dialog ref={ref} className="adm-dialog" aria-labelledby="st-dlg" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form onSubmit={submit}>
        <h2 id="st-dlg">{table ? (item ? "Modifica tavolo" : "Nuovo tavolo") : item ? "Nome dell'ospite" : "Aggiungi un ospite"}</h2>
        <label>{table ? "Nome del tavolo" : "Nome e cognome"}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={table ? 60 : 120} required autoFocus autoComplete="off" /></label>
        {table && <label>Quante persone<input type="number" inputMode="numeric" min="1" max={SEATS_MAX} step="1" value={seats} onChange={(e) => setSeats(e.target.value)} required /></label>}
        {table && item && <label>Forma<select value={shape} onChange={(e) => setShape(e.target.value)}><option value="tondo">Tondo</option><option value="lungo">Lungo</option></select></label>}
        {!table && !item && <p className="adm-muted adm-small">Per chi non passa dal modulo RSVP, come il fotografo. Non entra nei totali del catering.</p>}
        {!table && item && item.r !== "x" && <p className="adm-muted adm-small">Vale per tavoli ed elenchi: la risposta dell'ospite resta com'è.</p>}
        <div className="adm-actions adm-dialog-actions">
          {table && item && item.id !== COUPLE_TABLE && <button type="button" className="adm-del" onClick={() => onDelete(item.id)}>Elimina tavolo</button>}
          <button type="button" className="adm-ghost" onClick={onClose}>Annulla</button>
          <button className="adm-primary">Salva</button>
        </div>
      </form>
    </dialog>
  );
}

/* ---------- elenchi: per tavolo (catering), alfabetico (ingresso), tableau ---------- */

function Lists({ s, title, slug, free }) {
  const [kind, setKind] = useState("tavolo");
  const [msg, setMsg] = useState("");
  const tables = [...s.tables, ...(free.length && kind !== "tableau" ? [{ id: "", name: "Senza tavolo" }] : [])];
  const nameOf = (g) => s.tables.find((t) => t.id === g.t)?.name || "Senza tavolo";
  const alpha = [...s.guests].sort((a, b) => shown(a).localeCompare(shown(b), "it"));
  const full = kind === "tavolo";
  const text = () => (kind === "alfa"
    ? alpha.map((g) => `${shown(g)}: ${nameOf(g)}`).join("\n")
    : tables.map((t) => [t.name.toUpperCase() + (full ? ` (${seatedAt(s, t.id).length})` : ""), ...seatedAt(s, t.id).map((g) => shown(g) + (full && needs(g) ? ` (${needs(g)})` : ""))].join("\n")).join("\n\n"));
  const copy = async () => {
    try { await navigator.clipboard.writeText(text()); setMsg("Testo copiato."); } catch { setMsg("Copia non riuscita: scarica il CSV."); }
  };
  const csv = () => {
    const cell = (v) => { let x = String(v ?? ""); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[";\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
    const rows = [["Tavolo", "Persona", "Menu", "Allergeni", "Altre esigenze"],
      ...[...s.tables, { id: "", name: "Senza tavolo" }].flatMap((t) => seatedAt(s, t.id).map((g) => [t.name, shown(g), g.known ? g.meals.join(" + ") : "Da verificare", g.allergens.join(", ") || (g.known ? "" : "Da verificare"), g.notes]))];
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" })), download: `tavoli-${slug}.csv`,
    });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  return (
    <section className="st-lists">
      <div className="adm-actions">
        <div className="adm-seg" role="group" aria-label="Tipo di elenco">
          {[["tavolo", "Per tavolo"], ["alfa", "Alfabetico"], ["tableau", "Tableau"]].map(([v, l]) => <button key={v} aria-pressed={kind === v} onClick={() => { setKind(v); setMsg(""); }}>{l}</button>)}
        </div>
        <button className="adm-primary" onClick={copy}>Copia il testo</button>
        <button className="adm-secondary" onClick={csv}>CSV per tavolo</button>
        <span className="adm-muted" role="status">{msg}</span>
      </div>
      <div className="st-out">
        {kind === "alfa" && <ul className="st-cols">{alpha.map((g) => <li key={g.key}><span>{shown(g)}</span><span>{nameOf(g)}</span></li>)}</ul>}
        {kind === "tavolo" && <div className="st-cols">{tables.map((t) => <section key={t.id}><h3>{t.name}, {people(seatedAt(s, t.id).length)}</h3><ul>{seatedAt(s, t.id).map((g) => <li key={g.key}><span>{shown(g)}</span><span>{needs(g)}</span></li>)}</ul></section>)}</div>}
        {kind === "tableau" && <>
          <div className="st-tableau"><h2>{title}</h2><div>{tables.map((t) => <section key={t.id}><h3>{t.name}</h3>{seatedAt(s, t.id).map((g) => <p key={g.key}>{shown(g)}</p>)}</section>)}</div></div>
          {free.length > 0 && <p>{people(free.length)} senza tavolo: non {free.length === 1 ? "compare" : "compaiono"} nel tableau.</p>}
        </>}
      </div>
    </section>
  );
}
