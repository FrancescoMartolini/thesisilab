import { Fragment, useMemo } from "react";
import useRsvpForm from "./useRsvpForm.js";
import { DEFAULT_FIELDS, optionsOf } from "./schema.js";
import PeopleField from "./PeopleField.jsx";
import { mergeMessages } from "./messages.js";

/**
 * Form RSVP generico, già collegato al backend.
 *
 *   <RsvpForm event="sofia-giulio" />
 *
 * Props
 *   event          slug dell'evento (deve esistere nel database, vedi scripts/new-invitation.mjs)
 *   fields         schema dei campi (default: DEFAULT_FIELDS)
 *   lang           "it" | "en"
 *   messages       sovrascrive i testi (vedi messages.js)
 *   className      classe aggiuntiva sul <form>
 *   renderField    (field, ctx, renderDefault) => JSX   per disegnare a mano uno o più campi
 *   renderSuccess  ({ values, updated, reset, messages }) => JSX   schermata dopo l'invio
 *   onSubmitted    (payload, response) => void   es. per far partire un'animazione
 *   onStatusChange (status) => void
 *   children       contenuto extra prima del pulsante (decori, note...)
 *
 * Agganci per CSS/animazioni:
 *   form[data-status="idle|sending|sent|error|closed|not_configured"]
 *   .rsvp-field[data-field="<nome>"][data-invalid]
 *   .rsvp-field--<tipo>, .rsvp-choice, .rsvp-chips, .rsvp-chip, .rsvp-submit, .rsvp-status, .rsvp-success
 */
export default function RsvpForm({
  event, fields = DEFAULT_FIELDS, lang = "it", messages: overrides, className = "",
  renderField, renderSuccess, onSubmitted, onStatusChange, children, idPrefix = "rsvp",
}) {
  const messages = useMemo(() => mergeMessages(lang, overrides), [lang, overrides]);
  const form = useRsvpForm({ event, fields, messages, idPrefix, onSubmitted, onStatusChange });
  const { values, errors, status, updated, visible, setValue, submit, reset, honeypotProps } = form;

  if (status === "sent") {
    return renderSuccess ? renderSuccess({ values, updated, reset, messages }) : (
      <div className="rsvp-success" role="status">
        <p>{updated ? messages.updated : messages.sent}</p>
        <button type="button" className="rsvp-link" onClick={reset}>{messages.again}</button>
      </div>
    );
  }

  const statusText = {
    sending: messages.sending, error: messages.error, closed: messages.closed, not_configured: messages.notConfigured,
  }[status];

  const ctx = { values, errors, setValue, messages, idPrefix };
  return (
    <form className={`rsvp-form ${className}`} data-status={status} noValidate onSubmit={submit} aria-busy={status === "sending"}>
      {visible.map((f) => {
        const def = () => <Field key={f.name} field={f} {...ctx} />;
        return renderField ? <Fragment key={f.name}>{renderField(f, ctx, def)}</Fragment> : def();
      })}

      {/* campo trappola per i bot: invisibile alle persone */}
      <div className="rsvp-hp" aria-hidden="true">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" {...honeypotProps} /></label>
      </div>

      {children}

      <button type="submit" className="rsvp-submit" disabled={status === "sending" || status === "closed"}>
        {status === "sending" ? messages.sending : messages.submit}
      </button>
      <p className="rsvp-status" role="status" aria-live="polite">{statusText || ""}</p>
    </form>
  );
}

export function Field({ field: f, values, errors, setValue, messages, idPrefix }) {
  const id = `${idPrefix}-${f.name}`;
  const label = f.label ?? messages.labels[f.name] ?? f.name;
  const err = errors[f.name];
  const errId = `${id}-err`;
  const v = values[f.name];
  const common = {
    id, name: f.name, required: f.required, "aria-invalid": err ? true : undefined,
    "aria-describedby": err ? errId : undefined, placeholder: f.placeholder, autoComplete: f.autoComplete,
  };
  const wrap = (content, asFieldset) => {
    const props = { className: `rsvp-field rsvp-field--${f.type}`, "data-field": f.name, "data-invalid": err ? "" : undefined };
    const error = <span className="rsvp-error" id={errId}>{err || ""}</span>;
    const hintText = f.hint ?? messages.hints?.[f.name];
    const hint = hintText && <span className="rsvp-hint">{hintText}</span>;
    return asFieldset
      ? <fieldset {...props}><legend className="rsvp-label">{label}</legend>{hint}{content}{error}</fieldset>
      : <div {...props}>{content}{hint}{error}</div>;
  };

  switch (f.type) {
    case "people":
      return <PeopleField {...{ field: f, values, errors, setValue, messages, idPrefix }} />;
    case "choice":
      return wrap(
        <div className="rsvp-choice" role="radiogroup">
          {optionsOf(f, messages).map((o, i) => (
            <label key={o.value} className="rsvp-option">
              <input type="radio" {...common} id={i === 0 ? id : `${id}-${i}`} value={o.value}
                checked={v === o.value} onChange={() => setValue(f.name, o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
        </div>, true);
    case "multi": {
      const list = Array.isArray(v) ? v : [];
      const toggle = (val) => setValue(f.name, list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
      return wrap(
        <div className="rsvp-chips">
          {optionsOf(f, messages).map((o, i) => (
            <label key={o.value} className="rsvp-chip">
              <input type="checkbox" name={f.name} id={i === 0 ? id : `${id}-${i}`} value={o.value}
                aria-invalid={common["aria-invalid"]} aria-describedby={common["aria-describedby"]}
                checked={list.includes(o.value)} onChange={() => toggle(o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
        </div>, true);
    }
    case "select":
      return wrap(<>
        <label className="rsvp-label" htmlFor={id}>{label}</label>
        <select {...common} value={v} onChange={(e) => setValue(f.name, e.target.value)}>
          <option value="">—</option>
          {optionsOf(f, messages).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </>);
    case "consent":
    case "checkbox":
      return wrap(
        <label className="rsvp-check" htmlFor={id}>
          <input type="checkbox" {...common} checked={!!v} onChange={(e) => setValue(f.name, e.target.checked)} />
          <span>{label}{f.link && <> <a href={f.link.href} target="_blank" rel="noreferrer">{f.link.text}</a></>}</span>
        </label>);
    case "textarea":
      return wrap(<>
        <label className="rsvp-label" htmlFor={id}>{label}</label>
        <textarea {...common} rows={f.rows || 3} maxLength={2000} value={v} onChange={(e) => setValue(f.name, e.target.value)} />
      </>);
    default:
      return wrap(<>
        <label className="rsvp-label" htmlFor={id}>{label}</label>
        <input {...common} type={f.type === "number" ? "number" : f.type === "email" || f.type === "tel" ? f.type : "text"}
          inputMode={f.type === "number" ? "numeric" : undefined} min={f.min} max={f.max}
          maxLength={f.type === "number" ? undefined : 200}
          value={v} onChange={(e) => setValue(f.name, e.target.value)} />
      </>);
  }
}
