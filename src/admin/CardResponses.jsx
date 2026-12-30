import { useState } from "react";
import { api, ApiError } from "../lib/api.js";
import { inviteUrl } from "../lib/inviteUrl.js";
import { addressLines } from "../rsvp/address.js";
import CopyLink from "./CopyLink.jsx";
import PlannerEmail from "./PlannerEmail.jsx";

export const responsesUrl = (slug) => `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/risposte/${slug}`;

/** Link e password di un evento "Bigliettino fisico" (che non ha l'editor). Solo The Sisi Lab. */
export function CardAccess({ slug, title, token, onAuthError }) {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const reset = async () => {
    if (!confirm("Generare una nuova password per l'area risposte? Quella attuale smetterà di funzionare.")) return;
    setErr("");
    try { setPassword((await api(`/api/admin/events/${slug}/password`, { method: "POST", token })).password); }
    catch (x) {
      if (x instanceof ApiError && x.status === 401) return onAuthError();
      setErr("Non è stato possibile generare la password.");
    }
  };
  return (
    <section className="adm-card" aria-label="Link">
      <CopyLink label="Link invito" url={inviteUrl(slug)} />
      <CopyLink label="Link risposte" url={responsesUrl(slug)} />
      {password
        ? <PlannerEmail card title={title} slug={slug} password={password} />
        : <button type="button" className="adm-ghost ed-start" onClick={reset}>Genera una nuova password per le risposte</button>}
      <p className="adm-error" role="alert">{err}</p>
    </section>
  );
}

/** Tabella degli indirizzi raccolti. */
export function AddressTable({ rows, fmtDate, onRemove }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead><tr><th>Nome</th><th>Indirizzo</th><th>Telefono</th><th>Email</th><th>Ultimo invio</th><th><span className="sr">Azioni</span></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td data-l="Nome"><strong>{r.name}</strong></td>
              <td data-l="Indirizzo">{addressLines(r.data).map((l, i) => <div key={i}>{l}</div>)}</td>
              <td data-l="Telefono">{r.data.phone ? <a href={`tel:${r.data.phone.replace(/[^\d+]/g, "")}`}>{r.data.phone}</a> : null}</td>
              <td data-l="Email"><a href={`mailto:${r.email}`}>{r.email}</a></td>
              <td data-l="Ultimo invio">{fmtDate(r.updated_at)}</td>
              <td><button className="adm-del" onClick={() => onRemove(r)} aria-label={`Elimina ${r.name}`}>Elimina</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
