import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, uploadBlob, ApiError } from "../lib/api.js";
import { normalizeConfig, coupleTitle, assetUrl, newId } from "../templates/classic/defaults.js";
import { prepareImage } from "./image.js";

/**
 * Editor di un invito creato da template: un modulo diviso in sezioni + anteprima live (iframe /admin/preview).
 * Solo The Sisi Lab (password master) arriva qui.
 */
const ACCENTS = [["#8B001A", "Ciliegia"], ["#2E2E2E", "Antracite"], ["#6B7A4B", "Oliva"], ["#9A6B4F", "Terracotta"], ["#3D4F73", "Blu notte"]];
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function EventEditor({ slug, token, onBack, onResponses, onAuthError }) {
  const [ev, setEv] = useState(null);
  const [c, setC] = useState(null);
  const [deadline, setDeadline] = useState("");
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [password, setPassword] = useState("");

  const fail = useCallback((x, text) => {
    if (x instanceof ApiError && x.status === 401) return onAuthError();
    setMsg(text);
  }, [onAuthError]);

  useEffect(() => {
    api(`/api/admin/events/${slug}`, { token })
      .then(({ event }) => {
        setEv(event);
        setC(normalizeConfig(event.config));
        setDeadline(event.deadline ? event.deadline.slice(0, 10) : "");
      })
      .catch((x) => fail(x, x instanceof ApiError && x.status === 404 ? "Evento non trovato." : "Errore di caricamento."));
  }, [slug, token, fail]);

  // avviso se si chiude la pagina con modifiche non salvate
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    addEventListener("beforeunload", h);
    return () => removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = useCallback((path, value) => {
    setC((prev) => {
      const next = structuredClone(prev);
      const keys = path.split(".");
      let o = next;
      for (const k of keys.slice(0, -1)) o = o[k];
      o[keys.at(-1)] = value;
      return next;
    });
    setDirty(true); setMsg("");
  }, []);

  const save = async (extra = {}) => {
    setBusy(true); setMsg("");
    try {
      const title = coupleTitle(c) || ev.title;
      const { event } = await api(`/api/admin/events/${slug}`, { method: "PUT", token, body: { title, deadline, config: c, ...extra } });
      setEv(event); setDirty(false);
      setMsg(extra.published === true ? "Invito pubblicato." : extra.published === false ? "Invito tornato in bozza." : "Modifiche salvate.");
    } catch (x) { fail(x, x instanceof ApiError && x.status === 413 ? "Troppi contenuti: accorcia qualche testo." : "Salvataggio non riuscito. Riprova."); }
    finally { setBusy(false); }
  };

  const upload = async (path, file) => {
    setMsg("Caricamento immagine…");
    try {
      const blob = await prepareImage(file);
      const { url } = await uploadBlob(`/api/admin/events/${slug}/assets`, blob, token);
      set(path, url); setMsg("");
    } catch (x) { fail(x, x.message && !(x instanceof ApiError) ? x.message : "Caricamento non riuscito."); }
  };

  const resetPassword = async () => {
    if (!confirm("Generare una nuova password per gli sposi? Quella attuale smetterà di funzionare.")) return;
    try { setPassword((await api(`/api/admin/events/${slug}/password`, { method: "POST", token })).password); }
    catch (x) { fail(x, "Non è stato possibile generare la password."); }
  };

  const remove = async () => {
    const typed = prompt(`Eliminare l'invito, tutte le risposte e le immagini? Scrivi "${slug}" per confermare.`);
    if (typed !== slug) return;
    try { await api(`/api/admin/events/${slug}`, { method: "DELETE", token }); setDirty(false); onBack(); }
    catch (x) { fail(x, "Eliminazione non riuscita."); }
  };

  if (!c) return <main className="adm-main">{msg ? <p className="adm-error">{msg}</p> : <p className="adm-muted">Caricamento…</p>}</main>;

  const publicUrl = `${location.origin}${base}/i/${slug}`;
  const ctx = { c, set, upload };

  return (
    <div className="ed">
      <main className="ed-form">
        <button className="adm-ghost adm-back" onClick={() => (!dirty || confirm("Ci sono modifiche non salvate. Uscire comunque?")) && onBack()}>‹ Tutti gli eventi</button>
        <header className="ed-head">
          <h1>{coupleTitle(c) || ev.title}</h1>
          <p className="adm-muted">
            <span className={`adm-pill ${ev.published ? "yes" : "draft"}`}>{ev.published ? "Online" : "Bozza"}</span>{" "}
            <a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl.replace(/^https?:\/\//, "")}</a>
          </p>
          <div className="ed-row">
            <button className="adm-secondary" onClick={onResponses}>Vedi le risposte</button>
            <button className="adm-secondary ed-preview-btn" onClick={() => setShowPreview(true)}>Anteprima</button>
          </div>
        </header>

        <Section title="Sposi e data" open>
          <div className="ed-2">
            <Text label="Nome 1" value={c.couple.name1} onChange={(v) => set("couple.name1", v)} />
            <Text label="Nome 2" value={c.couple.name2} onChange={(v) => set("couple.name2", v)} />
          </div>
          <div className="ed-2">
            <Text label="Data e ora" type="datetime-local" value={c.date} onChange={(v) => set("date", v)} />
            <Text label="Iniziali sul sigillo" value={c.couple.initials} placeholder="automatiche" maxLength={4} onChange={(v) => set("couple.initials", v)} />
          </div>
          <Text label="Luogo (scritto sul biglietto)" value={c.venue_short} placeholder="es. Borgo Stomennano" onChange={(v) => set("venue_short", v)} />
          <div className="ed-2">
            <Select label="Lingua dell'invito" value={c.lang} onChange={(v) => set("lang", v)} options={[["it", "Italiano"], ["en", "English"]]} />
            <fieldset className="ed-field">
              <legend>Colore</legend>
              <div className="ed-swatches">
                {ACCENTS.map(([hex, name]) => (
                  <button key={hex} type="button" title={name} aria-label={name} aria-pressed={c.accent === hex} style={{ background: hex }} onClick={() => set("accent", hex)} />
                ))}
                <input type="color" aria-label="Altro colore" value={c.accent} onChange={(e) => set("accent", e.target.value)} />
              </div>
            </fieldset>
          </div>
        </Section>

        <Section title="Copertina e apertura">
          <Text label="Frase sotto i nomi" value={c.cover.invite_line} placeholder={c.lang === "en" ? "are glad to invite you to celebrate their love" : "sono felici di invitarvi a celebrare il loro amore"} onChange={(v) => set("cover.invite_line", v)} />
          <ImageField label="Biglietto illustrato (facoltativo)" hint="Se lo carichi, sostituisce il biglietto in rilievo con i testi." path="cover.image" {...ctx} />
          <Toggle label="Busta con sigillo all'apertura" checked={c.intro.enabled} onChange={(v) => set("intro.enabled", v)} />
          <Toggle label="Musica di sottofondo (parte al tocco del sigillo)" checked={c.intro.music} onChange={(v) => set("intro.music", v)} disabled={!c.intro.enabled} />
          <Toggle label="Conto alla rovescia" checked={c.countdown.enabled} onChange={(v) => set("countdown.enabled", v)} />
        </Section>

        <Section title="Programma" enabled={c.schedule.enabled} onToggle={(v) => set("schedule.enabled", v)}>
          <Text label="Titolo" value={c.schedule.title} placeholder={c.lang === "en" ? "The programme" : "Il programma"} onChange={(v) => set("schedule.title", v)} />
          <List items={c.schedule.items} onChange={(v) => set("schedule.items", v)} empty={{ time: "", title: "" }} addLabel="Aggiungi momento"
            render={(it, up) => (<div className="ed-2 ed-2--narrow">
              <Text label="Ora" value={it.time} placeholder="17:00" onChange={(v) => up({ time: v })} />
              <Text label="Momento" value={it.title} placeholder="Cerimonia" onChange={(v) => up({ title: v })} />
            </div>)} />
        </Section>

        <Section title="Luoghi e indicazioni" enabled={c.places.enabled} onToggle={(v) => set("places.enabled", v)}>
          <List items={c.places.items} onChange={(v) => set("places.items", v)} empty={{ label: "", name: "", address: "", time: "", maps_url: "" }} addLabel="Aggiungi luogo"
            render={(it, up) => (<>
              <div className="ed-2">
                <Text label="Che cosa" value={it.label} placeholder="Cerimonia / Ricevimento" onChange={(v) => up({ label: v })} />
                <Text label="Ora" value={it.time} placeholder="17:00" onChange={(v) => up({ time: v })} />
              </div>
              <Text label="Nome del luogo" value={it.name} onChange={(v) => up({ name: v })} />
              <Text label="Indirizzo" value={it.address} onChange={(v) => up({ address: v })} />
              <Text label="Link Google Maps (facoltativo)" hint="Se vuoto, il pulsante Indicazioni cerca nome e indirizzo." value={it.maps_url} onChange={(v) => up({ maps_url: v })} />
            </>)} />
          <Toggle label="Mostra la mappa del primo luogo" checked={c.places.map} onChange={(v) => set("places.map", v)} />
        </Section>

        <Section title="Immagine del luogo" enabled={c.venue_image.enabled} onToggle={(v) => set("venue_image.enabled", v)}>
          <ImageField label="Illustrazione o foto" path="venue_image.image" {...ctx} />
          <Text label="Descrizione per chi non vede l'immagine" value={c.venue_image.alt} onChange={(v) => set("venue_image.alt", v)} />
        </Section>

        <Section title="Dress code" enabled={c.dress.enabled} onToggle={(v) => set("dress.enabled", v)}>
          <Area label="Indicazioni" value={c.dress.text} onChange={(v) => set("dress.text", v)} />
          <ImageField label="Illustrazione (facoltativa)" path="dress.image" {...ctx} />
        </Section>

        <Section title="Informazioni utili" hint="Hotel, navetta, lista nozze, IBAN…" enabled={c.info.enabled} onToggle={(v) => set("info.enabled", v)}>
          <List items={c.info.items} onChange={(v) => set("info.items", v)} empty={{ title: "", text: "" }} addLabel="Aggiungi informazione"
            render={(it, up) => (<>
              <Text label="Titolo" value={it.title} onChange={(v) => up({ title: v })} />
              <Area label="Testo" value={it.text} onChange={(v) => up({ text: v })} />
            </>)} />
        </Section>

        <Section title="Modulo RSVP" open>
          <div className="ed-2">
            <Text label="Rispondere entro" type="date" hint="Vuoto = sempre aperto" value={deadline} onChange={(v) => { setDeadline(v); setDirty(true); }} />
            <Text label="Persone max per risposta" type="number" min={1} max={20} value={c.rsvp.guests_max} onChange={(v) => set("rsvp.guests_max", Number(v) || 1)} />
          </div>
          <Toggle label="Chiedi allergie o esigenze alimentari" checked={c.rsvp.diet} onChange={(v) => set("rsvp.diet", v)} />
          <Toggle label="Spazio per un messaggio agli sposi" checked={c.rsvp.message} onChange={(v) => set("rsvp.message", v)} />
          <Text label="Link all'informativa privacy" value={c.rsvp.privacy_url} placeholder="https://…" onChange={(v) => set("rsvp.privacy_url", v)} />
          <h3 className="ed-sub">Domande in più</h3>
          <List items={c.rsvp.questions} onChange={(v) => set("rsvp.questions", v)} empty={() => ({ id: newId(), label: "", type: "yesno", options: [], only_if_attending: true, required: false })} addLabel="Aggiungi domanda"
            render={(it, up) => (<>
              <Text label="Domanda" value={it.label} placeholder="es. Userai la navetta?" onChange={(v) => up({ label: v })} />
              <Select label="Tipo di risposta" value={it.type} onChange={(v) => up({ type: v })}
                options={[["yesno", "Sì / No"], ["choice", "Scelta tra opzioni"], ["text", "Testo libero"]]} />
              {it.type === "choice" && (
                <Text label="Opzioni (separate da virgola)" value={(it.options || []).join(", ")} onChange={(v) => up({ options: v.split(",").map((s) => s.trim()).filter(Boolean) })} />
              )}
              <Toggle label="Solo per chi partecipa" checked={it.only_if_attending} onChange={(v) => up({ only_if_attending: v })} />
              <Toggle label="Obbligatoria" checked={it.required} onChange={(v) => up({ required: v })} />
            </>)} />
        </Section>

        <Section title="Messaggio finale">
          <Area label="Testo" value={c.closing.text} placeholder={c.lang === "en" ? "We can't wait to celebrate with you." : "Non vediamo l'ora di festeggiare con voi."} onChange={(v) => set("closing.text", v)} />
        </Section>

        <Section title="Accesso degli sposi">
          <p className="adm-muted">Gli sposi vedono le risposte su <strong>{location.host}{base}/admin/{slug}</strong> con codice evento <strong>{slug}</strong> e la loro password.</p>
          {password
            ? <p className="ed-password">Nuova password: <code>{password}</code> <button type="button" className="adm-ghost" onClick={() => navigator.clipboard?.writeText(password)}>Copia</button></p>
            : <button type="button" className="adm-secondary" onClick={resetPassword}>Genera una nuova password</button>}
          <hr />
          <button type="button" className="adm-del" onClick={remove}>Elimina questo invito</button>
        </Section>

        <div className="ed-bar">
          <span className="ed-status" role="status">{msg || (dirty ? "Modifiche non salvate" : "")}</span>
          <button className="adm-primary" onClick={() => save()} disabled={busy || !dirty}>{busy ? "Salvataggio…" : "Salva"}</button>
          {ev.published
            ? <button className="adm-secondary" onClick={() => save({ published: false })} disabled={busy}>Rimetti in bozza</button>
            : <button className="adm-secondary" onClick={() => save({ published: true })} disabled={busy}>Salva e pubblica</button>}
          {ev.published && <button className="adm-ghost" onClick={() => { navigator.clipboard?.writeText(publicUrl); setMsg("Link copiato."); }}>Copia link</button>}
        </div>
      </main>

      <Preview config={c} template={ev.template} open={showPreview} onClose={() => setShowPreview(false)} />
    </div>
  );
}

/* ---------- anteprima in un "telefono" ---------- */

function Preview({ config, template, open, onClose }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    const h = (e) => { if (e.origin === location.origin && e.data?.type === "sisilab-preview-ready") setReady(true); };
    addEventListener("message", h);
    return () => removeEventListener("message", h);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => ref.current?.contentWindow?.postMessage({ type: "sisilab-preview", template, config, replay }, location.origin), 150);
    return () => clearTimeout(id);
  }, [ready, config, template, replay]);
  return (
    <aside className={`ed-preview ${open ? "open" : ""}`} aria-label="Anteprima">
      <div className="ed-preview-bar">
        <button type="button" className="adm-ghost" onClick={() => setReplay((n) => n + 1)} disabled={!config.intro.enabled}>Rivedi l'apertura</button>
        <button type="button" className="adm-ghost ed-preview-close" onClick={onClose}>Chiudi anteprima</button>
      </div>
      <div className="ed-phone"><iframe ref={ref} title="Anteprima dell'invito" src={`${base}/admin/preview`} /></div>
    </aside>
  );
}

/* ---------- campi del modulo ---------- */

function Section({ title, hint, open, enabled, onToggle, children }) {
  const toggled = onToggle !== undefined;
  return (
    <details className="ed-sec" open={open}>
      <summary>
        <span>{title}{hint && <small> · {hint}</small>}</span>
        {toggled && <span className={`adm-pill ${enabled ? "yes" : "off"}`}>{enabled ? "Visibile" : "Nascosta"}</span>}
      </summary>
      <div className="ed-sec-body">
        {toggled && <Toggle label="Mostra questa sezione" checked={enabled} onChange={onToggle} />}
        <div className={toggled && !enabled ? "ed-dim" : ""}>{children}</div>
      </div>
    </details>
  );
}

let uid = 0;
const useId = () => useMemo(() => `ed-${++uid}`, []);

function Text({ label, hint, value, onChange, type = "text", ...rest }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

function Area({ label, value, onChange, ...rest }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="ed-toggle">
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function ImageField({ label, hint, path, c, set, upload }) {
  const id = useId();
  const value = path.split(".").reduce((o, k) => o?.[k], c);
  const [busy, setBusy] = useState(false);
  return (
    <div className="ed-field ed-image">
      <label htmlFor={id}>{label}</label>
      {value && <img src={assetUrl(value)} alt="" />}
      <div className="ed-row">
        <input id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setBusy(true); await upload(path, f); setBusy(false); }} />
        {value && <button type="button" className="adm-ghost" onClick={() => set(path, "")}>Rimuovi</button>}
      </div>
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

function List({ items, onChange, render, empty, addLabel }) {
  const mk = () => (typeof empty === "function" ? empty() : { ...empty });
  const up = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i, d) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  return (
    <div className="ed-list">
      {items.map((it, i) => (
        <div className="ed-item" key={it.id || i}>
          {render(it, (p) => up(i, p))}
          <div className="ed-item-actions">
            <button type="button" className="adm-ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Sposta su">↑</button>
            <button type="button" className="adm-ghost" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Sposta giù">↓</button>
            <button type="button" className="adm-del" onClick={() => onChange(items.filter((_, j) => j !== i))}>Togli</button>
          </div>
        </div>
      ))}
      <button type="button" className="adm-secondary" onClick={() => onChange([...items, mk()])}>+ {addLabel}</button>
    </div>
  );
}
