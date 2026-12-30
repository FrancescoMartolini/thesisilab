import { useMemo } from "react";
import RsvpForm from "../rsvp/RsvpForm.jsx";
import { ADDRESS_FIELDS, ADDRESS_TEXTS } from "../rsvp/address.js";
import "../rsvp/rsvp.css";
import "./card.css";

/** Formato "Bigliettino fisico": nomi degli sposi e modulo per l'indirizzo a cui spedire l'invito di carta. */
export default function CardInvitation({ event }) {
  const { lang: l, couple = {} } = event.config || {};
  const lang = l === "en" ? "en" : "it";
  const t = ADDRESS_TEXTS[lang];
  const fields = useMemo(() => ADDRESS_FIELDS(lang), [lang]);
  return (
    <main className="rsvp-page card-page" lang={lang}>
      <div className="rsvp-panel">
        <h1 className="card-names">
          {couple.name1 && couple.name2 ? <><span>{couple.name1}</span> <span className="card-amp">&amp;</span> <span>{couple.name2}</span></> : event.title}
        </h1>
        {event.open === false
          ? <p className="rsvp-closed" role="status">{t.messages.closed}</p>
          : <>
            <p className="card-intro">{t.intro}</p>
            <RsvpForm event={event.slug} lang={lang} fields={fields} messages={t.messages} idPrefix="card" />
          </>}
      </div>
    </main>
  );
}
