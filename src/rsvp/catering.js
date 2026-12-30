/**
 * Persone e conteggi per il catering. Funzioni pure, usate sia dall'Admin sia dal Worker (CSV): i numeri coincidono sempre.
 *
 * Ogni risposta salva in data.people una scheda per persona: { name, meals: [], allergens: [], notes }.
 * Le risposte arrivate prima di questa versione hanno solo il numero di persone e allergeni/esigenze di tutto il gruppo:
 * non si possono attribuire a qualcuno, quindi NON entrano nei conteggi e finiscono in "Da verificare".
 */
// Il valore salvato è il nome italiano (come per gli allergeni), qualunque sia la lingua dell'invito.
export const MEALS = ["Vegetariano", "Vegano", "Menu bambino"];
export const STANDARD_MEAL = "Menu standard";

const txt = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const texts = (v, max) => (Array.isArray(v) ? [...new Set(v.map((x) => txt(x, 60)).filter(Boolean))].slice(0, max) : []);

/** Pulisce una scheda persona (dati in arrivo dal form: mai fidarsi). */
export function cleanPerson(p) {
  const x = p && typeof p === "object" ? p : {};
  let meals = MEALS.filter((m) => Array.isArray(x.meals) && x.meals.includes(m));
  if (meals.includes("Vegano")) meals = meals.filter((m) => m !== "Vegetariano");
  return { name: txt(x.name, 120), meals, allergens: texts(x.allergens, 20), notes: txt(x.notes, 300) };
}

const isPeople = (v) => Array.isArray(v) && v.length > 0 && v.every((p) => p && typeof p === "object");

/** Una voce per ogni persona attesa di una risposta. known = false: manca la scheda (risposta vecchia). */
export function peopleOf(r) {
  if (!r.attending) return [];
  const list = isPeople(r.data?.people) ? r.data.people.map(cleanPerson) : [];
  const count = Math.max(1, Number(r.guests) || 1);
  return Array.from({ length: count }, (_, i) => ({
    ...(list[i] || cleanPerson({})),
    name: list[i]?.name || (i === 0 ? r.name : `Accompagnatore ${i} di ${r.name}`),
    group: r.name, first: i === 0, known: !!list[i],
    groupNote: i === 0 && !list.length ? groupInfo(r) : "",   // risposta vecchia: vale per tutto il gruppo
  }));
}

const groupInfo = (r) => [texts(r.data?.allergens, 20).join(", "), txt(r.data?.diet, 2000)].filter(Boolean).join(" · ");

/** Menu di una persona in una parola: le combinazioni restano unite, così la somma dei menu è il totale delle persone. */
export const mealLabel = (p) => (p.meals.length ? p.meals.join(" + ") : STANDARD_MEAL);

export function cateringSummary(responses) {
  const people = responses.flatMap(peopleOf);
  const known = people.filter((p) => p.known);
  const meals = new Map(), allergens = new Map();
  for (const p of known) {
    meals.set(mealLabel(p), (meals.get(mealLabel(p)) || 0) + 1);
    for (const a of p.allergens) allergens.set(a, [...(allergens.get(a) || []), p.name]);
  }
  const byCount = (a, b) => b.count - a.count || a.label.localeCompare(b.label, "it");
  return {
    total: people.length,
    detailed: known.length,
    meals: [...meals].map(([label, count]) => ({ label, count })).sort((a, b) => (b.label === STANDARD_MEAL) - (a.label === STANDARD_MEAL) || byCount(a, b)),
    allergic: known.filter((p) => p.allergens.length).length,
    allergens: [...allergens].map(([label, names]) => ({ label, count: names.length, names })).sort(byCount),
    notes: known.filter((p) => p.notes).map((p) => ({ name: p.name, text: p.notes })),
    // risposte senza schede: da chiedere a mano
    toCheck: responses.filter((r) => r.attending && !isPeople(r.data?.people))
      .map((r) => ({ name: r.name, guests: Math.max(1, Number(r.guests) || 1), info: groupInfo(r) })),
  };
}

const persons = (n) => `${n} ${n === 1 ? "persona" : "persone"}`;

/** Riepilogo in testo semplice, da incollare in un messaggio o in un'email al catering. */
export function cateringText(s, title) {
  const out = [`${title} — riepilogo per il catering`, `Totale: ${persons(s.total)}`];
  if (s.meals.length) out.push("", "MENU", ...s.meals.map((m) => `- ${m.label}: ${m.count}`));
  if (s.detailed) out.push("", `ALLERGENI (${persons(s.allergic)})`, ...(s.allergens.length ? s.allergens.map((a) => `- ${a.label}: ${a.count} (${a.names.join(", ")})`) : ["- Nessuno segnalato"]));
  if (s.notes.length) out.push("", "ALTRE ESIGENZE", ...s.notes.map((n) => `- ${n.name}: ${n.text}`));
  if (s.toCheck.length) out.push("", "DA VERIFICARE (non compresi nei conteggi di menu e allergeni)", ...s.toCheck.map((r) => `- ${r.name}, ${persons(r.guests)}: ${r.info || "nessuna indicazione"}`));
  return out.join("\n");
}

/** Righe del CSV "una riga per persona": senza email, così si può girare al catering. */
export function peopleTable(responses) {
  const rows = responses.flatMap((r) => peopleOf(r).map((p) => [
    p.name, p.group, p.known ? mealLabel(p) : "Da verificare", p.allergens.join(", "),
    p.known ? p.notes : p.first && groupInfo(r) ? `Indicato per tutto il gruppo: ${groupInfo(r)}` : "",
  ]));
  return [["Persona", "Risposta inviata da", "Menu", "Allergeni", "Altre esigenze"], ...rows];
}

/** Schede persona in una sola cella (tabella e CSV delle risposte). */
export const peopleText = (list) => (isPeople(list) ? list.map(cleanPerson) : []).map((p) => {
  const d = [...p.meals, p.allergens.length ? `allergeni: ${p.allergens.join(", ")}` : "", p.notes].filter(Boolean).join("; ");
  return p.name + (d ? ` (${d})` : "");
}).join(" | ");
