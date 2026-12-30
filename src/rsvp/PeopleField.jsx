import { optionsOf, peopleCount, EMPTY_PERSON } from "./schema.js";
import { fill } from "./messages.js";

/**
 * Campo "people": una scheda per ogni persona (nome, menu, allergeni, altre esigenze).
 * Il numero di schede segue il campo "guests"; la prima è di chi risponde e prende il nome dal campo "name".
 */
export default function PeopleField({ field: f, values, errors, setValue, messages, idPrefix }) {
  const P = messages.people;
  const id = `${idPrefix}-${f.name}`;
  const count = peopleCount(values, f);
  const list = Array.isArray(values[f.name]) ? values[f.name] : [];
  const errs = errors[f.name];
  const allergenOpts = optionsOf({ name: "allergens", options: f.allergens || [] }, messages);
  const mealOpts = optionsOf({ name: "meals", options: f.meals || [] }, messages);

  const patch = (i, change) => {
    const next = Array.from({ length: Math.max(count, list.length) }, (_, j) => list[j] || EMPTY_PERSON);
    next[i] = { ...next[i], ...change };
    setValue(f.name, next);
  };
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const toggleMeal = (arr, v) => {
    const next = toggle(arr, v);   // vegetariano e vegano si escludono
    return v === "Vegano" ? next.filter((x) => x !== "Vegetariano") : v === "Vegetariano" ? next.filter((x) => x !== "Vegano") : next;
  };
  const chips = (opts, sel, onToggle, name) => (
    <div className="rsvp-chips">
      {opts.map((o) => (
        <label key={o.value} className="rsvp-chip">
          <input type="checkbox" name={name} value={o.value} checked={sel.includes(o.value)} onChange={() => onToggle(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );

  return (
    <div className="rsvp-field rsvp-people" data-field={f.name} data-invalid={errs ? "" : undefined}>
      {Array.from({ length: count }, (_, i) => {
        const p = list[i] || EMPTY_PERSON;
        const err = typeof errs === "object" ? errs?.[i] : "";
        const first = i === 0;
        // la prima scheda serve solo se c'è qualcosa da chiedere (il nome c'è già)
        if (first && !allergenOpts.length && !f.notes && !mealOpts.length) return null;
        const chosen = allergenOpts.filter((o) => p.allergens.includes(o.value)).map((o) => o.label);
        return (
          <fieldset key={i} className="rsvp-person">
            <legend>{first ? (values.name || "").trim() || P.you : fill(P.guest, { n: i + 1 })}</legend>
            {!first && (
              <div data-invalid={err ? "" : undefined} className="rsvp-person-name">
                <label className="rsvp-label" htmlFor={`${id}-${i}`}>{P.name}</label>
                <input type="text" id={`${id}-${i}`} value={p.name} maxLength={120} required autoComplete="off"
                  aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-${i}-err` : undefined}
                  onChange={(e) => patch(i, { name: e.target.value })} />
                {i === 1 && <span className="rsvp-hint">{P.nameHint}</span>}
                <span className="rsvp-error" id={`${id}-${i}-err`}>{err || ""}</span>
              </div>
            )}
            {mealOpts.length > 0 && (
              <div role="group" aria-label={P.meals}>
                <span className="rsvp-label">{P.meals}</span>
                {chips(mealOpts, p.meals, (v) => patch(i, { meals: toggleMeal(p.meals, v) }), `${id}-${i}-meals`)}
              </div>
            )}
            {allergenOpts.length > 0 && (
              <details className="rsvp-allergens">
                <summary>
                  <span className="rsvp-label">{messages.labels.allergens}</span>
                  <span className={chosen.length ? "rsvp-chosen" : "rsvp-hint"}>{chosen.length ? chosen.join(", ") : P.allergensClosed}</span>
                </summary>
                {chips(allergenOpts, p.allergens, (v) => patch(i, { allergens: toggle(p.allergens, v) }), `${id}-${i}-allergens`)}
              </details>
            )}
            {f.notes && (
              <div>
                <label className="rsvp-label" htmlFor={`${id}-${i}-notes`}>{P.notes}</label>
                <input type="text" id={`${id}-${i}-notes`} value={p.notes} maxLength={300} autoComplete="off"
                  onChange={(e) => patch(i, { notes: e.target.value })} />
              </div>
            )}
          </fieldset>
        );
      })}
      {typeof errs === "string" && <span className="rsvp-error">{errs}</span>}
    </div>
  );
}
