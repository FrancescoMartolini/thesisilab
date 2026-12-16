import { lazy, Suspense, useMemo } from "react";
import TemplateInvitation from "./TemplateInvitation.jsx";

// 1. Ogni cartella in src/invitations/<slug>/ con un Invitation.jsx diventa la pagina /i/<slug> (inviti su misura)
// 2. Altrimenti l'invito viene dal database: creato nell'Admin a partire da un template
const modules = import.meta.glob(["./*/Invitation.jsx", "!./_template/**"]);

export default function InvitationRoute({ slug }) {
  const loader = modules[`./${slug}/Invitation.jsx`];
  const Page = useMemo(() => (loader ? lazy(loader) : null), [loader]);
  if (Page) return <Suspense fallback={null}><Page /></Suspense>;
  return <TemplateInvitation slug={slug} />;
}
