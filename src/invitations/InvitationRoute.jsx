import { lazy, Suspense, useMemo } from "react";

// Ogni cartella in src/invitations/<slug>/ con un Invitation.jsx diventa la pagina /i/<slug>
const modules = import.meta.glob(["./*/Invitation.jsx", "!./_template/**"]);

export default function InvitationRoute({ slug }) {
  const loader = modules[`./${slug}/Invitation.jsx`];
  const Page = useMemo(() => (loader ? lazy(loader) : null), [loader]);
  if (!Page) {
    return (
      <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center", fontFamily: "Georgia, serif" }}>
        <p>Invito non trovato.</p>
      </main>
    );
  }
  return <Suspense fallback={null}><Page /></Suspense>;
}
