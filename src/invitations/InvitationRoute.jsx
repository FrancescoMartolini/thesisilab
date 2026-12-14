import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { getEvent, ApiError } from "../lib/api.js";
import { TEMPLATES } from "../templates/index.js";

// 1. Ogni cartella in src/invitations/<slug>/ con un Invitation.jsx diventa la pagina /i/<slug> (inviti su misura)
// 2. Altrimenti l'invito viene dal database: creato nell'Admin a partire da un template
const modules = import.meta.glob(["./*/Invitation.jsx", "!./_template/**"]);

export default function InvitationRoute({ slug }) {
  const loader = modules[`./${slug}/Invitation.jsx`];
  const Page = useMemo(() => (loader ? lazy(loader) : null), [loader]);
  if (Page) return <Suspense fallback={null}><Page /></Suspense>;
  return <TemplateInvitation slug={slug} />;
}

function TemplateInvitation({ slug }) {
  const [state, setState] = useState({ status: "loading" });
  useEffect(() => {
    let alive = true;
    getEvent(slug)
      .then((ev) => alive && setState({ status: ev.published === false ? "draft" : ev.template ? "ok" : "missing", ev }))
      .catch((e) => alive && setState({ status: e instanceof ApiError && e.status === 404 ? "missing" : "error" }));
    return () => { alive = false; };
  }, [slug]);

  if (state.status === "loading") return null;
  const tpl = state.ev && TEMPLATES[state.ev.template];
  if (state.status === "ok" && tpl) {
    const C = tpl.Component;
    return <Suspense fallback={null}><C slug={slug} config={state.ev.config} /></Suspense>;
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
