import { useState } from "react";
import { api, ApiError } from "../lib/api.js";
import { TEMPLATES } from "../templates/index.js";
import PlannerEmail from "./PlannerEmail.jsx";
import { inviteHostLabel, RESERVED_SUBDOMAINS, normalizeDomain, publicUrl } from "../lib/inviteUrl.js";
import CopyLink from "./CopyLink.jsx";
import { responsesUrl } from "./CardResponses.jsx";
import { CARD_KIND } from "../rsvp/address.js";
import { SITE_KIND, starterSite } from "../templates/site/model.js";
import { HostingChoice, PackageButton } from "./Hosting.jsx";

// "Sofia & Giulio" -> "sofia-giulio"
const slugify = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/**
 * Primo passo: nomi, indirizzo e template. Crea una bozza e restituisce la password dell'area riservata.
 * Formato "Bigliettino fisico": bastano nomi e lingua, e i link (modulo indirizzi + risposte) sono attivi da subito.
 */
export default function NewEvent({ token, onCancel, onCreated, onAuthError }) {
  const [kind, setKind] = useState("rsvp");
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

  const card = kind === CARD_KIND;
  const site = kind === SITE_KIND;

  /** L'indirizzo non si sceglie: se quello con i nomi è già preso (es. dall'invito digitale) si prova il successivo. */
  const createCard = async () => {
    const base = (autoSlug || "invito").slice(0, 45).replace(/-+$/, "");
    const slugs = [base, `${base}-bigliettino`, ...Array.from({ length: 8 }, (_, i) => `${base}-bigliettino-${i + 2}`)]
      .filter((s) => !RESERVED_SUBDOMAINS.includes(s));
    for (const [i, s] of slugs.entries()) {
      try {
        return await api("/api/admin/events", {
          method: "POST", token,
          body: { slug: s, title: `${name1.trim()} & ${name2.trim()}`, kind, config: { lang, couple: { name1: name1.trim(), name2: name2.trim() } } },
        });
      } catch (x) {
        if (!(x instanceof ApiError && x.code === "exists") || i === slugs.length - 1) throw x;
      }
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!name1.trim() || !name2.trim()) return setErr("Inserisci i nomi di entrambi gli sposi.");
    if (card) {
      setBusy(true); setErr("");
      try { setCreated(await createCard()); }
      catch (x) {
        if (x instanceof ApiError && x.status === 401) return onAuthError();
        setErr("Non è stato possibile generare il link. Riprova.");
      } finally { setBusy(false); }
      return;
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(finalSlug)) return setErr("L'indirizzo può contenere solo lettere minuscole, numeri e trattini.");
    if (RESERVED_SUBDOMAINS.includes(finalSlug)) return setErr(`«${finalSlug}» è riservato: scegli un altro ${external ? "codice" : "indirizzo"}.`);
    const extDomain = external ? normalizeDomain(domain) : "";
    if (external && !extDomain) return setErr("Scrivi il dominio esterno dove verrà caricato l'invito (es. sofiaegiulio.it).");
    setBusy(true); setErr("");
    const tpl = TEMPLATES[template];
    const config = { ...structuredClone(tpl.defaults), lang, couple: { name1: name1.trim(), name2: name2.trim(), initials: "" }, ...(site ? { site: starterSite(lang) } : {}) };
    try {
      const res = await api("/api/admin/events", {
        method: "POST", token,
        body: {
          slug: finalSlug, title: `${name1.trim()} & ${name2.trim()}`, template, kind, config,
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
    if (created.event.kind === CARD_KIND) return (
      <main className="adm-main adm-narrow">
        <h1>Link pronti</h1>
        <p>Il link invito è già attivo: apre il modulo in cui gli invitati scrivono dove spedire il bigliettino.</p>
        <div className="adm-card">
          <CopyLink label="Link invito" url={publicUrl(created.event)} />
          <CopyLink label="Link risposte" url={responsesUrl(s)} />
          <p><span className="adm-muted">Codice evento</span><br /><strong>{s}</strong></p>
          <p><span className="adm-muted">Password dell'area risposte</span><br /><code className="adm-big">{created.password}</code></p>
          <small className="adm-muted">Codice e password servono alla wedding planner. Se gestite voi la spedizione, trovate gli indirizzi anche qui nell'Admin.</small>
        </div>
        <details className="adm-card">
          <summary>Email pronta per la wedding planner</summary>
          <PlannerEmail card title={created.event.title} slug={s} password={created.password} invite={publicUrl(created.event)} />
        </details>
        <button className="adm-primary" onClick={() => onCreated(s, "responses")}>Vai alle risposte</button>
      </main>
    );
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
        <button className="adm-primary" onClick={() => onCreated(s, "edit")}>{created.event.kind === SITE_KIND ? "Continua: componi il sito" : "Continua: compila l'invito"}</button>
      </main>
    );
  }

  return (
    <main className="adm-main adm-narrow">
      <button className="adm-ghost adm-back" onClick={onCancel}>‹ Annulla</button>
      <h1>Nuovo invito</h1>
      <form className="adm-card adm-form" onSubmit={submit} noValidate>
        <fieldset className="adm-kind">
          <legend>Formato</legend>
          <label className="ed-toggle"><input type="radio" name="kind" checked={kind === "rsvp"} onChange={() => { setKind("rsvp"); setErr(""); }} /> <span>RSVP — pagina unica</span></label>
          <label className="ed-toggle"><input type="radio" name="kind" checked={card} onChange={() => { setKind(CARD_KIND); setErr(""); }} /> <span>Bigliettino fisico <small className="adm-muted">— raccoglie gli indirizzi per la spedizione</small></span></label>
          <label className="ed-toggle"><input type="radio" name="kind" checked={site} onChange={() => { setKind(SITE_KIND); setErr(""); }} /> <span>Sito a più pagine <small className="adm-muted">— menu, pagine da comporre e RSVP</small></span></label>
        </fieldset>
        <div className="ed-2">
          <label>Nome 1<input value={name1} onChange={(e) => setName1(e.target.value)} autoComplete="off" required /></label>
          <label>Nome 2<input value={name2} onChange={(e) => setName2(e.target.value)} autoComplete="off" required /></label>
        </div>
        {!card && <>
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
        </>}
        <label>Lingua
          <select value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="it">Italiano</option><option value="en">English</option>
          </select>
        </label>
        <button className="adm-primary" disabled={busy}>{card ? (busy ? "Generazione…" : "Genera link") : busy ? "Creazione…" : "Crea la bozza"}</button>
        <p className="adm-error" role="alert">{err}</p>
      </form>
    </main>
  );
}
