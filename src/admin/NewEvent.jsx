import { useState } from "react";
import { api, ApiError } from "../lib/api.js";
import { TEMPLATES } from "../templates/index.js";
import PlannerEmail from "./PlannerEmail.jsx";
import { inviteHostLabel, RESERVED_SUBDOMAINS, normalizeDomain, publicUrl } from "../lib/inviteUrl.js";
import { HostingChoice, PackageButton } from "./Hosting.jsx";

// "Sofia & Giulio" -> "sofia-giulio"
const slugify = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Primo passo: nomi, indirizzo e template. Crea una bozza e restituisce la password dell'area riservata. */
export default function NewEvent({ token, onCancel, onCreated, onAuthError }) {
  const [name1, setName1] = useState("");
  const [name2, setName2] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [template, setTemplate] = useState("classic");
  const [lang, setLang] = useState("it");
  const [hosting, setHosting] = useState("thesisilab");   // "thesisilab" = link su <slug>.thesisilab.com, "external" = pacchetto .zip
  const [domain, setDomain] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  const autoSlug = slugify([name1, name2].filter(Boolean).join(" "));
  const finalSlug = slugTouched ? slug : autoSlug;
  const external = hosting === "external";

  const submit = async (e) => {
    e.preventDefault();
    if (!name1.trim() || !name2.trim()) return setErr("Inserisci i nomi di entrambi gli sposi.");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(finalSlug)) return setErr("L'indirizzo può contenere solo lettere minuscole, numeri e trattini.");
    if (RESERVED_SUBDOMAINS.includes(finalSlug)) return setErr(`«${finalSlug}» è riservato: scegli un altro ${external ? "codice" : "indirizzo"}.`);
    const extDomain = external ? normalizeDomain(domain) : "";
    if (external && !extDomain) return setErr("Scrivi il dominio esterno dove verrà caricato l'invito (es. sofiaegiulio.it).");
    setBusy(true); setErr("");
    const tpl = TEMPLATES[template];
    const config = { ...structuredClone(tpl.defaults), lang, couple: { name1: name1.trim(), name2: name2.trim(), initials: "" } };
    try {
      const res = await api("/api/admin/events", {
        method: "POST", token,
        body: {
          slug: finalSlug, title: `${name1.trim()} & ${name2.trim()}`, template, kind: "rsvp", config,
          hosting, ...(external ? { external_domain: extDomain } : {}),
        },
      });
      setCreated(res);
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setErr(x instanceof ApiError && x.code === "exists" ? "Esiste già un invito con questo indirizzo: scegline un altro."
        : x instanceof ApiError && x.body?.fields?.slug === "reserved" ? "Questo indirizzo è riservato: scegline un altro."
        : x instanceof ApiError && x.body?.fields?.external_domain ? "Il dominio esterno non è valido (es. sofiaegiulio.it)."
        : x instanceof ApiError && x.code === "db_migration_needed" ? "Il database online va aggiornato: lancia una volta «npm run db:migrate:remote» e riprova."
        : "Creazione non riuscita. Riprova.");
    } finally { setBusy(false); }
  };

  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (created) {
    const s = created.event.slug;
    const ext = created.event.hosting === "external";
    return (
      <main className="adm-main adm-narrow">
        <h1>Invito creato</h1>
        <p>È una <strong>bozza</strong>: gli invitati la vedranno solo dopo che l'avrai pubblicata.</p>
        <div className="adm-card">
          {ext
            ? <p><span className="adm-muted">Dominio esterno</span><br /><strong>{created.event.external_domain}</strong><br />
                <small className="adm-muted">Nessun link da generare: scarica il pacchetto e caricalo su quel dominio (istruzioni nel file LEGGIMI.txt). Lo trovi anche più tardi nell'editor, sezione "Pubblicazione".</small></p>
            : <p><span className="adm-muted">Link dell'invito</span><br /><strong>{publicUrl(created.event).replace(/^https?:\/\//, "")}</strong></p>}
          <p><span className="adm-muted">Area riservata della wedding planner</span><br /><strong>{location.host}{base}/risposte/{s}</strong></p>
          <p><span className="adm-muted">Codice evento</span><br /><strong>{s}</strong></p>
          <p><span className="adm-muted">Password dell'area riservata</span><br /><code className="adm-big">{created.password}</code></p>
        </div>
        <details className="adm-card">
          <summary>Email pronta per la wedding planner</summary>
          <PlannerEmail title={created.event.title} slug={s} password={created.password} published={false} invite={publicUrl(created.event)} />
        </details>
        {ext && <p><PackageButton ev={created.event} className="adm-secondary" /></p>}
        <p className="adm-small adm-muted">Puoi preparare l'email anche più tardi, dall'editor (sezione "Wedding planner e area riservata"), con il nome e l'email della planner.</p>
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
        <HostingChoice hosting={hosting} domain={domain} onHosting={setHosting} onDomain={setDomain} slug={finalSlug} />
        <label>{external ? "Codice evento" : "Indirizzo dell'invito"}
          {external
            ? <input value={finalSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} autoCapitalize="none" autoCorrect="off" spellCheck="false" />
            : inviteHostLabel()
            ? <span className="adm-slug"><span className="adm-muted">https://</span>
                <input value={finalSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} autoCapitalize="none" autoCorrect="off" spellCheck="false" />
                <span className="adm-muted">{inviteHostLabel()}</span></span>
            : <span className="adm-slug"><span className="adm-muted">{location.host}{base}/i/</span>
                <input value={finalSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} autoCapitalize="none" autoCorrect="off" spellCheck="false" />
              </span>}
          <small className="adm-muted">{external
            ? "Collega il pacchetto alle risposte ed è il codice con cui la wedding planner entra nell'area riservata."
            : "È anche il codice evento con cui la wedding planner entra nell'area riservata."}</small>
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
