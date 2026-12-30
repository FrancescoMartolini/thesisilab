import { lazy, Suspense, useEffect, useState } from "react";
import { getEvent, ApiError } from "../lib/api.js";
import { componentFor } from "../templates/index.js";
import { CARD_KIND } from "../rsvp/address.js";

const CardInvitation = lazy(() => import("./CardInvitation.jsx"));

/**
 * Invito creato nell'Admin a partire da un template: legge contenuti e stato (bozza/online) dal database.
 * Usato da /i/<slug>, da <slug>.thesisilab.com e dal pacchetto per un dominio esterno (src/export/main.jsx).
 */
export default function TemplateInvitation({ slug }) {
  const [state, setState] = useState({ status: "loading" });
  useEffect(() => {
    let alive = true;
    getEvent(slug)
      .then((ev) => alive && setState({ status: ev.published === false ? "draft" : ev.kind === CARD_KIND ? "card" : ev.template ? "ok" : "missing", ev }))
      .catch((e) => alive && setState({ status: e instanceof ApiError && e.status === 404 ? "missing" : "error" }));
    return () => { alive = false; };
  }, [slug]);

  if (state.status === "loading") return null;
  if (state.status === "card") return <Suspense fallback={null}><CardInvitation event={state.ev} /></Suspense>;
  const C = state.ev && componentFor(state.ev.template, state.ev.kind);
  if (state.status === "ok" && C) {
    return <Suspense fallback={null}><C slug={slug} config={state.ev.config} info={state.ev} /></Suspense>;
  }
  const en = navigator.language?.startsWith("en");
  const msg = {
    draft: en ? "This invitation is not available yet." : "Questo invito non è ancora disponibile.",
    error: en ? "Something went wrong. Please try again shortly." : "Qualcosa non ha funzionato. Riprova tra poco.",
  }[state.status] || (en ? "Invitation not found." : "Invito non trovato.");
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center", fontFamily: "Georgia, serif", fontStyle: "italic" }}>
      <p>{msg}</p>
    </main>
  );
}
