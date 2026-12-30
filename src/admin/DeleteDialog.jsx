import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../lib/api.js";

/**
 * Conferma di eliminazione di un invito: bisogna riscrivere il codice evento.
 * Elimina evento, risposte degli invitati e immagini caricate (non si può annullare).
 */
export default function DeleteDialog({ event, token, onClose, onDeleted, onAuthError }) {
  const ref = useRef(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal?.();
    const close = () => onClose();
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);

  const ok = typed.trim().toLowerCase() === event.slug;
  const submit = async (e) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true); setErr("");
    try {
      await api(`/api/admin/events/${event.slug}`, { method: "DELETE", token });
      ref.current?.close();
      onDeleted(event.slug);
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setErr("Eliminazione non riuscita. Riprova.");
      setBusy(false);
    }
  };

  const n = Number(event.responses || 0);
  return (
    <dialog ref={ref} className="adm-dialog" aria-labelledby="del-title">
      <form onSubmit={submit}>
        <h2 id="del-title">Eliminare «{event.title}»?</h2>
        <p>Verranno cancellati l'invito{n ? <>, <strong>{n} {n === 1 ? "risposta" : "risposte"} degli invitati</strong></> : ""} e le immagini caricate. Il link dell'invito e l'area riservata della wedding planner smetteranno di funzionare.</p>
        {!event.template && event.kind !== "card" && <p className="ed-warn">È un invito su misura: resta la sua cartella nel codice (src/invitations/{event.slug}/), da togliere a mano.</p>}
        <p><strong>Non si può annullare.</strong> {n > 0 && "Se servono, scarica prima il CSV delle risposte."}</p>
        <label>Per confermare scrivi <code>{event.slug}</code>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck="false" autoFocus />
        </label>
        <p className="adm-error" role="alert">{err}</p>
        <div className="ed-row adm-dialog-actions">
          <button type="button" className="adm-secondary" onClick={() => ref.current?.close()} disabled={busy}>Annulla</button>
          <button className="adm-danger" disabled={!ok || busy}>{busy ? "Eliminazione…" : "Elimina definitivamente"}</button>
        </div>
      </form>
    </dialog>
  );
}
