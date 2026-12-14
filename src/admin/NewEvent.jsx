import { useState } from "react";
import { api, ApiError } from "../lib/api.js";
import { TEMPLATES } from "../templates/index.js";

// "Sofia & Giulio" -> "sofia-giulio"
const slugify = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Primo passo: nomi, indirizzo e template. Crea una bozza e restituisce la password degli sposi. */
export default function NewEvent({ token, onCancel, onCreated, onAuthError }) {
  const [name1, setName1] = useState("");
  const [name2, setName2] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [template, setTemplate] = useState("classic");
  const [lang, setLang] = useState("it");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  const autoSlug = slugify([name1, name2].filter(Boolean).join(" "));
  const finalSlug = slugTouched ? slug : autoSlug;

  const submit = async (e) => {
    e.preventDefault();
    if (!name1.trim() || !name2.trim()) return setErr("Inserisci i nomi di entrambi gli sposi.");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(finalSlug)) return setErr("L'indirizzo può contenere solo lettere minuscole, numeri e trattini.");
    setBusy(true); setErr("");
    const tpl = TEMPLATES[template];
    const config = { ...structuredClone(tpl.defaults), lang, couple: { name1: name1.trim(), name2: name2.trim(), initials: "" } };
    try {
      const res = await api("/api/admin/events", {
        method: "POST", token,
        body: { slug: finalSlug, title: `${name1.trim()} & ${name2.trim()}`, template, kind: "rsvp", config },
      });
      setCreated(res);
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setErr(x instanceof ApiError && x.code === "exists" ? "Esiste già un invito con questo indirizzo: scegline un altro." : "Creazione non riuscita. Riprova.");
    } finally { setBusy(false); }
  };

  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (created) {
    const s = created.event.slug;
    return (
      <main className="adm-main adm-narrow">
        <h1>Invito creato</h1>
        <p>È una <strong>bozza</strong>: gli invitati la vedranno solo dopo che l'avrai pubblicata.</p>
        <div className="adm-card">
          <p><span className="adm-muted">Link per gli invitati</span><br /><strong>{location.host}{base}/i/{s}</strong></p>
          <p><span className="adm-muted">Area risposte degli sposi</span><br /><strong>{location.host}{base}/sposi/{s}</strong></p>
          <p><span className="adm-muted">Codice evento</span><br /><strong>{s}</strong></p>
          <p><span className="adm-muted">Password degli sposi</span><br /><code className="adm-big">{created.password}</code>{" "}
            <button type="button" className="adm-ghost" onClick={() => navigator.clipboard?.writeText(created.password)}>Copia</button></p>
          <p className="adm-small adm-muted">Annotala adesso: non viene salvata in chiaro. Se si perde, se ne genera una nuova dall'editor.</p>
        </div>
        <button className="adm-primary" onClick={() => onCreated(s)}>Continua: compila l'invito</button>
      </main>
    );
  }

  return (
    <main className="adm-main adm-narrow">
      <button className="adm-ghost adm-back" onClick={onCancel}>‹ Annulla</button>
      <h1>Nuovo invito</h1>
      <form className="adm-card adm-form" onSubmit={submit} noValidate>
        <div className="ed-2">
          <label>Nome 1<input value={name1} onChange={(e) => setName1(e.target.value)} autoComplete="off" required /></label>
          <label>Nome 2<input value={name2} onChange={(e) => setName2(e.target.value)} autoComplete="off" required /></label>
        </div>
        <label>Indirizzo dell'invito
          <span className="adm-slug"><span className="adm-muted">{location.host}{base}/i/</span>
            <input value={finalSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} autoCapitalize="none" autoCorrect="off" spellCheck="false" />
          </span>
          <small className="adm-muted">È anche il codice evento con cui gli sposi accedono alle risposte.</small>
        </label>
        <label>Modello
          <select value={template} onChange={(e) => setTemplate(e.target.value)}>
            {Object.entries(TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
          </select>
        </label>
        <label>Lingua
          <select value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="it">Italiano</option><option value="en">English</option>
          </select>
        </label>
        <fieldset className="adm-kind">
          <legend>Formato</legend>
          <label className="ed-toggle"><input type="radio" checked readOnly /> <span>RSVP — pagina unica</span></label>
          <label className="ed-toggle adm-muted"><input type="radio" disabled /> <span>Sito a più pagine (in arrivo)</span></label>
        </fieldset>
        <button className="adm-primary" disabled={busy}>{busy ? "Creazione…" : "Crea la bozza"}</button>
        <p className="adm-error" role="alert">{err}</p>
      </form>
    </main>
  );
}
