import { addressLines } from "../rsvp/address.js";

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
