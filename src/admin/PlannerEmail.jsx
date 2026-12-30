import { useState } from "react";
import { inviteUrl } from "../lib/inviteUrl.js";

/**
 * Email pronta da mandare alla wedding planner: link dell'invito + link all'area riservata con codice e password.
 * La password si conosce solo appena generata (non viene salvata in chiaro), quindi l'email si prepara in quel momento.
 */
export default function PlannerEmail({ title, slug, password, plannerName = "", plannerEmail = "", published = true, card = false, invite: inviteLink }) {
  const [copied, setCopied] = useState("");
  const origin = location.origin + import.meta.env.BASE_URL.replace(/\/$/, "");
  const invite = inviteLink || inviteUrl(slug);   // su un dominio esterno: https://<dominio>
  const area = `${origin}/risposte/${slug}`;
  const subject = `${title} — ${card ? "indirizzi per i bigliettini" : "invito digitale e area riservata RSVP"}`;
  const body = [
    `Ciao${plannerName ? " " + plannerName.trim() : ""},`,
    "",
    `ecco i link per il matrimonio di ${title}.`,
    "",
    card ? "Modulo per l'indirizzo di spedizione del bigliettino, da condividere con gli invitati:" : "Invito digitale, da condividere con gli invitati:",
    invite,
    "",
    card ? "Area riservata per vedere gli indirizzi e scaricare il file CSV:" : "Area riservata per vedere i presenti e scaricare il file CSV:",
    area,
    `Codice evento: ${slug}`,
    `Password: ${password}`,
    "",
    "Vi chiediamo di non inoltrare questa parte dell'email: la password dà accesso ai dati degli invitati.",
    "",
    "Un caro saluto,",
    "The Sisi Lab",
  ].join("\n");
  const mailto = `mailto:${encodeURIComponent(plannerEmail.trim()).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 2500); }
    catch { setCopied("Copia non riuscita: seleziona il testo a mano."); }
  };

  return (
    <div className="pe">
      {!published && <p className="ed-warn">L'invito è ancora in bozza: pubblicalo prima di mandare il link agli invitati.</p>}
      <p className="pe-subject"><span className="adm-muted">Oggetto</span><br />{subject}</p>
      <textarea className="pe-body" readOnly value={body} rows={15} aria-label="Testo dell'email" onFocus={(e) => e.target.select()} />
      <div className="ed-row">
        <a className="adm-primary adm-linkbtn" href={mailto}>Apri nell'email</a>
        <button type="button" className="adm-secondary" onClick={() => copy(`${subject}\n\n${body}`, "Email copiata.")}>Copia email</button>
        <button type="button" className="adm-ghost" onClick={() => copy(password, "Password copiata.")}>Copia password</button>
        <span className="ed-status" role="status">{copied}</span>
      </div>
      <small className="adm-muted">La password non viene salvata in chiaro: annotala o manda l'email adesso. Se si perde, se ne genera una nuova qui.</small>
    </div>
  );
}
