import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../lib/api.js";

const TYPES = [
  { id: "feature", label: "Nuova funzione", hint: "Qualcosa che ancora non c'è" },
  { id: "change", label: "Modifica", hint: "Cambiare qualcosa che c'è già" },
  { id: "bug", label: "Problema", hint: "Qualcosa non funziona" },
];

/**
 * «Suggerisci una modifica»: la richiesta diventa una issue su GitHub (POST /api/admin/issues).
 * Se sul Worker manca il token GitHub, offre di aprire la issue direttamente su github.com con i campi già compilati.
 */
export default function IssueDialog({ token, apiBase, onClose, onAuthError, githubRepo }) {
  const ref = useRef(null);
  const [type, setType] = useState("change");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);       // { number, url }
  const [fallback, setFallback] = useState(""); // link a github.com/…/issues/new se il token non è configurato

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal?.();
    const close = () => onClose();
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);

  const page = location.pathname;
  const ok = title.trim() && description.trim();

  const submit = async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setErr(""); setFallback("");
    try {
      const r = await api(`${apiBase}/issues`, { method: "POST", token, body: { type, title, description, page } });
      setDone(r);
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      if (x instanceof ApiError && x.status === 501 && githubRepo) {
        const t = TYPES.find((o) => o.id === type)?.label || "";
        const q = new URLSearchParams({ title: `[${t}] ${title.trim()}`, body: `${description.trim()}\n\n---\n**Pagina:** \`${page}\`` });
        setFallback(`https://github.com/${githubRepo}/issues/new?${q}`);
        setErr("L'invio diretto non è ancora attivo. Puoi aprire la richiesta su GitHub (serve un account):");
      } else {
        setErr("Invio non riuscito. Riprova tra poco.");
      }
    }
    setBusy(false);
  };

  return (
    <dialog ref={ref} className="adm-dialog" aria-labelledby="iss-title">
      {done ? (
        <form method="dialog">
          <h2 id="iss-title">Richiesta inviata</h2>
          <p>Grazie! La richiesta è stata registrata con il numero <strong>#{done.number}</strong>.</p>
          <div className="ed-row adm-dialog-actions">
            {done.url && <a className="adm-ghost adm-linkbtn" href={done.url} target="_blank" rel="noopener noreferrer">Vedi su GitHub</a>}
            <button className="adm-primary">Chiudi</button>
          </div>
        </form>
      ) : (
        <form onSubmit={submit}>
          <h2 id="iss-title">Suggerisci una modifica</h2>
          <fieldset className="iss-types">
            <legend className="adm-muted">Che cosa ti serve?</legend>
            {TYPES.map((o) => (
              <label key={o.id} className={`iss-type${type === o.id ? " is-on" : ""}`}>
                <input type="radio" name="iss-type" value={o.id} checked={type === o.id} onChange={() => setType(o.id)} />
                <span><strong>{o.label}</strong><small>{o.hint}</small></span>
              </label>
            ))}
          </fieldset>
          <label>In breve
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Es. Aggiungere il campo «allergie» all'RSVP" required />
          </label>
          <label>Descrizione
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={6} maxLength={8000} required
              placeholder="Cosa vorresti, dove (quale invito o schermata), e se possibile un esempio." />
          </label>
          <p className="adm-error" role="alert">
            {err}
            {fallback && <> <a href={fallback} target="_blank" rel="noopener noreferrer">Apri su GitHub</a></>}
          </p>
          <div className="ed-row adm-dialog-actions">
            <button type="button" className="adm-secondary" onClick={() => ref.current?.close()} disabled={busy}>Annulla</button>
            <button className="adm-primary" disabled={!ok || busy}>{busy ? "Invio…" : "Invia richiesta"}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
