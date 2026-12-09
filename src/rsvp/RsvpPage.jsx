import { useEffect, useMemo, useState } from "react";
import RsvpForm from "./RsvpForm.jsx";
import { mergeMessages, fill } from "./messages.js";
import { getEvent } from "../lib/api.js";
import "./rsvp.css";

/**
 * Pagina RSVP generica: una struttura pronta con "slot" dove inserire grafica e animazioni.
 *
 *   <RsvpPage
 *     event="sofia-giulio"
 *     lang="it"
 *     hero={<MiaCopertina />}        // sopra: copertina, nomi, data, illustrazioni
 *     before={<Programma />}         // sezioni tra copertina e form (programma, luogo, dress code...)
 *     title={<h2 className="script">Rsvp</h2>}
 *     after={<Chiusura />}           // sotto il form: messaggio finale, footer
 *     formProps={{ fields, renderField, renderSuccess, onSubmitted }}
 *   />
 *
 * Classi: .rsvp-page, .rsvp-section, .rsvp-panel, .rsvp-deadline (tutte sovrascrivibili nel CSS dell'invito)
 */
export default function RsvpPage({
  event, lang = "it", messages, hero, before, after, title, deadlineLabel, className = "", formProps = {},
}) {
  const t = useMemo(() => mergeMessages(lang, messages), [lang, messages]);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (!event) return;
    let alive = true;
    getEvent(event).then((d) => alive && setInfo(d)).catch(() => alive && setInfo(null));
    return () => { alive = false; };
  }, [event]);

  const deadline = deadlineLabel ?? (info?.deadline
    ? fill(t.deadline, { date: new Date(info.deadline).toLocaleDateString(lang === "en" ? "en-GB" : "it-IT", { day: "numeric", month: "long", year: "numeric" }) })
    : null);

  return (
    <main className={`rsvp-page ${className}`}>
      {hero}
      {before}
      <section className="rsvp-section" id="rsvp" aria-labelledby="rsvp-title">
        <div className="rsvp-panel">
          <div id="rsvp-title">{title ?? <h2 className="rsvp-title">{t.title}</h2>}</div>
          {deadline && <p className="rsvp-deadline">{deadline}</p>}
          {info && !info.open
            ? <p className="rsvp-closed" role="status">{t.closed}</p>
            : <RsvpForm event={event} lang={lang} messages={messages} {...formProps} />}
        </div>
      </section>
      {after}
    </main>
  );
}
