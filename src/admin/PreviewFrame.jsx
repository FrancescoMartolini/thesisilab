import { Suspense, useEffect, useState } from "react";
import { componentFor } from "../templates/index.js";

/**
 * Pagina /admin/preview: viene caricata in un iframe dall'editor, che le manda i contenuti con postMessage.
 * Così l'anteprima ha la larghezza vera di un telefono (unità vw, media query...).
 */
export default function PreviewFrame() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== location.origin || e.data?.type !== "sisilab-preview") return;
      setMsg(e.data);
    };
    addEventListener("message", onMsg);
    parent.postMessage({ type: "sisilab-preview-ready" }, location.origin);
    return () => removeEventListener("message", onMsg);
  }, []);
  const C = msg && componentFor(msg.template, msg.kind);
  if (!C) return null;
  return (
    <Suspense fallback={null}>
      <C key={msg.replay || 0} config={msg.config} preview previewIntro={!!msg.replay} goto={msg.goto} />
    </Suspense>
  );
}
