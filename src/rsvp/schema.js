import { MEALS } from "./catering.js";

/**
 * Schema dei campi del form RSVP.
 * Ogni invito può usare DEFAULT_FIELDS così com'è, oppure toglierne, riordinarli o aggiungerne di nuovi.
 *
 * Tipi: people (una scheda per persona: allergens, meals = scelte da mostrare, notes = campo libero; vedi PeopleField.jsx) |
 *       text | email | tel | number | textarea | choice (bottoni) | multi (più bottoni, valore = array) | select | consent (checkbox) | checkbox
 * Proprietà:
 *   name        chiave del dato (finisce come colonna nel CSV)
 *   type        vedi sopra
 *   label       testo; se assente si usa messages.labels[name]
 *   required    obbligatorio
 *   options     per choice/multi/select: ["yes","no"] oppure [{ value, label }]
 *   min, max    per number
 *   default     valore iniziale
 *   showIf      { attending: "yes" } oppure (values) => boolean
 *   placeholder, autoComplete, hint
 *
 * I campi name, email, attending e guests sono "speciali": il backend li salva in colonne dedicate.
 * Tutti gli altri vengono salvati così come sono e compaiono nell'Admin e nel CSV.
 */
// I 14 allergeni da dichiarare per legge (Reg. UE 1169/2011, allegato II).
// Il valore salvato è il nome italiano, così Admin e CSV restano leggibili qualunque sia la lingua dell'invito.
export const ALLERGENS = [
  "Glutine", "Crostacei", "Uova", "Pesce", "Arachidi", "Soia", "Latte e lattosio",
  "Frutta a guscio", "Sedano", "Senape", "Sesamo", "Solfiti", "Lupini", "Molluschi",
];

export const DEFAULT_FIELDS = [
  { name: "name", type: "text", required: true, autoComplete: "name" },
  { name: "email", type: "email", required: true, autoComplete: "email" },
  { name: "attending", type: "choice", required: true, options: ["yes", "no"] },
  { name: "guests", type: "number", required: true, min: 1, max: 6, default: 1, showIf: { attending: "yes" } },
  { name: "people", type: "people", max: 6, allergens: ALLERGENS, meals: MEALS, notes: true, showIf: { attending: "yes" } },
  { name: "message", type: "textarea" },
  { name: "privacy", type: "consent", required: true },
];

export const EMPTY_PERSON = Object.freeze({ name: "", meals: [], allergens: [], notes: "" });

/** Quante schede mostrare: segue "guests" anche mentre l'invitato lo sta scrivendo. */
export const peopleCount = (values, field) => Math.min(field.max || 20, Math.max(1, parseInt(values.guests, 10) || 1));

/** Schede da inviare: solo quelle visibili, la prima col nome di chi risponde. */
export const peoplePayload = (values, field) =>
  Array.from({ length: peopleCount(values, field) }, (_, i) => {
    const p = values[field.name]?.[i] || EMPTY_PERSON;
    return { ...p, name: (i === 0 ? values.name || "" : p.name).trim(), notes: p.notes.trim() };
  });

export function isVisible(field, values) {
  const c = field.showIf;
  if (!c) return true;
  if (typeof c === "function") return !!c(values);
  return Object.entries(c).every(([k, v]) => (Array.isArray(v) ? v.includes(values[k]) : values[k] === v));
}

export function initialValues(fields) {
  const v = {};
  for (const f of fields) {
    if (f.default !== undefined) v[f.name] = f.default;
    else if (f.type === "multi" || f.type === "people") v[f.name] = [];
    else if (f.type === "consent" || f.type === "checkbox") v[f.name] = false;
    else v[f.name] = "";
  }
  return v;
}

export const optionsOf = (field, messages) =>
  (field.options || []).map((o) =>
    typeof o === "object" ? o : { value: o, label: messages.options?.[field.name]?.[o] ?? o }
  );

export function validate(fields, values, messages) {
  const E = messages.errors, errors = {};
  for (const f of fields) {
    const v = values[f.name];
    const empty = v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);
    if (f.type === "people") {
      const missing = peoplePayload(values, f).map((p, i) => [i, p.name]).filter(([i, n]) => i > 0 && !n);
      if (missing.length) errors[f.name] = Object.fromEntries(missing.map(([i]) => [i, E.required]));
    } else if (f.type === "consent") {
      if (f.required && !v) errors[f.name] = E.consent;
    } else if (f.required && empty) {
      errors[f.name] = f.type === "choice" || f.type === "multi" || f.type === "select" ? E.choice : E.required;
    } else if (!empty && f.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v).trim())) {
      errors[f.name] = E.email;
    } else if (!empty && f.type === "number") {
      const n = Number(v), min = f.min ?? -Infinity, max = f.max ?? Infinity;
      if (!Number.isInteger(n) || n < min || n > max) errors[f.name] = E.number.replace("{min}", f.min ?? "").replace("{max}", f.max ?? "");
    }
  }
  return errors;
}
