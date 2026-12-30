import { useMemo, useState } from "react";
import { cateringSummary, cateringText } from "../rsvp/catering.js";

/** Totali per il catering, calcolati dalle risposte. Li vedono sia The Sisi Lab sia la wedding planner. */
export default function Catering({ rows, title, onDownload }) {
  const s = useMemo(() => cateringSummary(rows), [rows]);
  const [copied, setCopied] = useState("");
  if (!s.total) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(cateringText(s, title)); setCopied("Riepilogo copiato."); }
    catch { setCopied("Copia non riuscita: usa il CSV."); }
  };
  return (
    <section className="adm-catering" aria-labelledby="adm-catering-t">
      <h2 id="adm-catering-t">Per il catering</h2>
      <div className="adm-catering-grid">
        <div>
          <h3>Menu <span>{s.detailed} {s.detailed === 1 ? "persona" : "persone"}</span></h3>
          {s.meals.length ? <ul>{s.meals.map((m) => <li key={m.label}><span>{m.label}</span><b>{m.count}</b></li>)}</ul> : <p className="adm-muted">Nessun dettaglio per persona.</p>}
        </div>
        <div>
          <h3>Allergeni <span>{s.allergic} {s.allergic === 1 ? "persona" : "persone"}</span></h3>
          {s.allergens.length
            ? <ul>{s.allergens.map((a) => <li key={a.label}><span>{a.label}<small>{a.names.join(", ")}</small></span><b>{a.count}</b></li>)}</ul>
            : <p className="adm-muted">Nessuno segnalato.</p>}
        </div>
        {s.notes.length > 0 && (
          <div>
            <h3>Altre esigenze</h3>
            <ul>{s.notes.map((n, i) => <li key={i}><span>{n.name}<small>{n.text}</small></span></li>)}</ul>
          </div>
        )}
        {s.toCheck.length > 0 && (
          <div className="is-check">
            <h3>Da verificare <span>{s.toCheck.reduce((n, r) => n + r.guests, 0)} persone</span></h3>
            <p>Risposte senza dettaglio per persona: non sono comprese nei conteggi di menu e allergeni.</p>
            <ul>{s.toCheck.map((r, i) => <li key={i}><span>{r.name}<small>{r.info || "nessuna indicazione"}</small></span><b>{r.guests}</b></li>)}</ul>
          </div>
        )}
      </div>
      <div className="adm-actions">
        <button className="adm-primary" onClick={copy}>Copia il riepilogo</button>
        <button className="adm-secondary" onClick={onDownload}>CSV per persona</button>
        <span className="adm-muted" role="status">{copied}</span>
      </div>
    </section>
  );
}
