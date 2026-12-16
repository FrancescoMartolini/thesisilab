import { useState } from "react";
import { downloadPackage } from "./exportPackage.js";
import { INVITE_DOMAIN, normalizeDomain } from "../lib/inviteUrl.js";

const ownDomain = () => INVITE_DOMAIN || "thesisilab.com";

/**
 * Scelta di dove vive l'invito: dominio The Sisi Lab (link generato) o dominio esterno (pacchetto .zip da caricare).
 * Usato in "Nuovo invito" e nella sezione "Pubblicazione" dell'editor.
 */
export function HostingChoice({ hosting, domain, onHosting, onDomain, slug }) {
  const clean = normalizeDomain(domain);
  return (
    <fieldset className="adm-kind adm-hosting">
      <legend>Dove verrà pubblicato</legend>
      <label className="ed-toggle">
        <input type="radio" name="hosting" checked={hosting === "thesisilab"} onChange={() => onHosting("thesisilab")} />
        <span>Sul nostro dominio <small className="adm-muted">— {slug || "nomi"}.{ownDomain()}, link pronto da mandare</small></span>
      </label>
      <label className="ed-toggle">
        <input type="radio" name="hosting" checked={hosting === "external"} onChange={() => onHosting("external")} />
        <span>Su un dominio esterno <small className="adm-muted">— scarichi un pacchetto da caricare lì</small></span>
      </label>
      {hosting === "external" && (
        <label className="adm-domain">Dominio esterno
          <span className="adm-slug"><span className="adm-muted">https://</span>
            <input value={domain} onChange={(e) => onDomain(e.target.value)} placeholder="sofiaegiulio.it"
              inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck="false" />
          </span>
          <small className="adm-muted">
            {domain && !clean
              ? "Indirizzo non valido (es. sofiaegiulio.it, oppure sito.it/matrimonio se va in una cartella)."
              : "Risposte, contenuti e area riservata restano qui: le modifiche fatte nell'editor arrivano da sole anche lì."}
          </small>
        </label>
      )}
    </fieldset>
  );
}

/** Pulsante "Scarica il pacchetto" con avanzamento ed errori */
export function PackageButton({ ev, className = "adm-primary", label = "Scarica il pacchetto (.zip)" }) {
  const [progress, setProgress] = useState(null);
  const [err, setErr] = useState("");
  const run = async () => {
    setErr(""); setProgress(0);
    try { await downloadPackage(ev, setProgress); }
    catch (x) { setErr(x?.message || "Download non riuscito. Riprova."); }
    finally { setProgress(null); }
  };
  return (
    <span className="adm-package">
      <button type="button" className={className} onClick={run} disabled={progress !== null}>
        {progress !== null ? `Preparazione… ${Math.round(progress * 100)}%` : label}
      </button>
      {err && <span className="adm-error" role="alert">{err}</span>}
    </span>
  );
}
