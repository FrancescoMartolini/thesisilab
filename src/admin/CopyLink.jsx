import { useState } from "react";

/** Un link da mandare, con il pulsante per copiarlo. */
export default function CopyLink({ label, url }) {
  const [msg, setMsg] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg("Copiato"); }
    catch { setMsg("Seleziona il link a mano"); }
    setTimeout(() => setMsg(""), 2500);
  };
  return (
    <div className="adm-link">
      <div><span className="adm-muted">{label}</span><br /><a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, "")}</a></div>
      <button type="button" className="adm-secondary" onClick={copy} aria-label={`Copia: ${label}`}>{msg || "Copia"}</button>
      <span className="sr" role="status">{msg}</span>
    </div>
  );
}
