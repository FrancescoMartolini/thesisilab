import { useState } from "react";
import { RsvpPage, DEFAULT_FIELDS } from "../../rsvp/index.js";
import config from "./config.js";
import "./style.css";

/**
 * Invito di {{couple_names}}.
 * La struttura (form, invio, validazione, collegamento all'Admin) è già pronta:
 * qui si lavora solo su grafica, illustrazioni e animazioni.
 */

// Campi del form: parti da quelli standard e aggiungi/togli quello che serve.
const fields = [
  ...DEFAULT_FIELDS.filter((f) => f.name !== "privacy"),
  // esempio di campo personalizzato (compare anche nell'Admin e nel CSV):
  // { name: "bus", type: "choice", label: "Userai la navetta?", options: [{ value: "si", label: "Sì" }, { value: "no", label: "No" }], showIf: { attending: "yes" } },
  DEFAULT_FIELDS.find((f) => f.name === "privacy"),
];

export default function Invitation() {
  const [sent, setSent] = useState(false);
  const c = config;

  return (
    <RsvpPage
      event={c.event}
      lang={c.lang}
      className={`inv ${sent ? "is-sent" : ""}`}
      hero={
        <header className="inv-hero">
          {/* qui: illustrazioni, busta animata, sigillo, foto... */}
          <p className="inv-kicker">Save the date</p>
          <h1 className="inv-names">{c.couple_names}</h1>
          <p className="inv-date">{c.wedding_date_label}</p>
          <a className="inv-cta" href="#rsvp">Conferma la tua presenza</a>
        </header>
      }
      before={
        <section className="inv-details" aria-label="Dettagli">
          {[["Cerimonia", c.ceremony_location], ["Ricevimento", c.reception_location]].map(([t, l]) => (
            <article key={t} className="inv-card">
              <h2>{t}</h2>
              <p className="inv-time">{l.time}</p>
              <p><strong>{l.name}</strong><br />{l.address}</p>
              {l.mapsUrl && <a className="inv-cta inv-cta--small" href={l.mapsUrl} target="_blank" rel="noreferrer">Indicazioni</a>}
            </article>
          ))}
        </section>
      }
      after={<footer className="inv-closing"><p>{c.closing_message}</p></footer>}
      formProps={{
        fields,
        onSubmitted: () => setSent(true),      // aggancio per animazioni post-invio
        // renderSuccess: ({ updated }) => <MiaAnimazioneGrazie />,
        // renderField: (field, ctx, renderDefault) => field.name === "attending" ? <MieiBottoni {...ctx} /> : renderDefault(),
      }}
    />
  );
}
