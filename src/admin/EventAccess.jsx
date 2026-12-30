import { useState } from "react";
import { api, ApiError } from "../lib/api.js";
import { publicUrl } from "../lib/inviteUrl.js";
import { CARD_KIND } from "../rsvp/address.js";
import CopyLink from "./CopyLink.jsx";
import PlannerEmail from "./PlannerEmail.jsx";

export const responsesUrl = (slug) => `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/risposte/${slug}`;

/** Link invito, link risposte e nuova password: uguale per ogni tipo di invito. Solo The Sisi Lab. */
export default function EventAccess({ event, token, onAuthError }) {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const { slug, title, published } = event;
  const planner = event.config?.private || {};
  const url = publicUrl(event);
  const reset = async () => {
    if (!confirm("Generare una nuova password per l'area risposte? Quella attuale smetterà di funzionare.")) return;
    setErr(""); setBusy(true);
    try { setPassword((await api(`/api/admin/events/${slug}/password`, { method: "POST", token })).password); }
    catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setErr("Non è stato possibile generare la password.");
    } finally { setBusy(false); }
  };
  return (
    <section className="adm-card" aria-label="Link e password">
      <CopyLink label={published ? "Link invito" : "Link invito · in bozza, gli invitati non lo vedono ancora"} url={url} />
      <CopyLink label="Link risposte" url={responsesUrl(slug)} />
      {password
        ? <PlannerEmail card={event.kind === CARD_KIND} title={title} slug={slug} password={password} published={published}
            plannerName={planner.planner_name} plannerEmail={planner.planner_email} invite={url} />
        : <button type="button" className="adm-ghost ed-start" onClick={reset} disabled={busy}>Genera una nuova password per le risposte</button>}
      {err && <p className="adm-error" role="alert">{err}</p>}
    </section>
  );
}
