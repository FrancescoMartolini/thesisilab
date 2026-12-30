import { peopleOf } from "../rsvp/catering.js";

/**
 * Disposizione dei tavoli. Funzioni pure, usate dall'Admin e dal Worker (che ripulisce i dati prima di salvarli).
 *
 * Salvato (tabella seating, una riga per evento):
 *   tables   [{ id, name, seats, shape: "tondo" | "lungo" }]   il tavolo "sposi" c'è sempre
 *   entries  [{ r, i, name, t, alias }]   chi è seduto: r = id della risposta ("c" = sposi), i = posizione nel gruppo,
 *                                         name = nome nella risposta, alias = nome corretto a mano nella pagina Tavoli
 *   extra    [{ id, name, t }]            persone aggiunte a mano, senza RSVP
 *
 * Gli ospiti NON sono copiati qui: si leggono ogni volta dalle risposte e si riabbinano (vedi loadState).
 */
export const COUPLE_TABLE = "sposi";
export const SEATS_MAX = 24;
const TABLES_MAX = 60;

const txt = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v, min, max, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object") : []);

export const emptyPlan = () => ({
  tables: [{ id: COUPLE_TABLE, name: "Sposi", seats: 2, shape: "lungo" }],
  entries: [{ r: "c", i: 0, name: "", t: COUPLE_TABLE, alias: "" }, { r: "c", i: 1, name: "", t: COUPLE_TABLE, alias: "" }],
  extra: [],
});

export function cleanPlan(p) {
  const x = p && typeof p === "object" ? p : {};
  const ids = new Set();
  const tables = arr(x.tables, TABLES_MAX).map((t) => ({
    id: txt(t.id, 20), name: txt(t.name, 60) || "Tavolo", seats: int(t.seats, 1, SEATS_MAX, 8), shape: t.shape === "lungo" ? "lungo" : "tondo",
  })).filter((t) => /^[a-z0-9]{2,20}$/.test(t.id) && !ids.has(t.id) && ids.add(t.id));
  if (!ids.has(COUPLE_TABLE)) { tables.unshift(emptyPlan().tables[0]); ids.add(COUPLE_TABLE); }
  const seat = (t) => (ids.has(t) ? t : "");
  return {
    tables,
    entries: arr(x.entries, 1500).map((e) => ({
      r: e.r === "c" ? "c" : int(e.r, 1, Number.MAX_SAFE_INTEGER, 0), i: int(e.i, 0, 19, 0), name: txt(e.name, 160), t: seat(e.t), alias: txt(e.alias, 120),
    })).filter((e) => e.r && (e.t || e.alias)),
    extra: arr(x.extra, 200).map((e) => ({ id: txt(e.id, 20), name: txt(e.name, 120), t: seat(e.t) })).filter((e) => /^x[a-z0-9]{3,19}$/.test(e.id) && e.name),
  };
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Unisce il piano salvato con le risposte di adesso.
 * Se un ospite cambia la risposta, chi resta mantiene il posto: si abbina prima per nome, poi per posizione nel gruppo.
 * lost = chi era seduto e non compare più tra i presenti (avviso "non viene più").
 */
export function loadState(plan, responses, couple) {
  const p = plan || emptyPlan();
  const groups = [
    { r: "c", label: "Sposi", people: couple.map((name) => ({ name, meals: [], allergens: [], notes: "", known: true })) },
    ...responses.filter((r) => r.attending).map((r) => ({ r: r.id, label: r.name, people: peopleOf(r) })),
  ];
  const lost = [], guests = [];
  const byGroup = new Map();
  for (const e of p.entries) byGroup.set(e.r, [...(byGroup.get(e.r) || []), e]);
  for (const g of groups) {
    const left = byGroup.get(g.r) || [];
    byGroup.delete(g.r);
    const take = (f) => { const k = left.findIndex(f); return k < 0 ? null : left.splice(k, 1)[0]; };
    const found = g.people.map((x, i) => take((e) => e.i === i && same(e.name, x.name)));
    g.people.forEach((x, i) => { found[i] ||= take((e) => e.name && same(e.name, x.name)); });
    g.people.forEach((x, i) => { found[i] ||= take((e) => e.i === i); });
    g.people.forEach((x, i) => {
      const e = found[i];
      guests.push({
        key: `${g.r}:${i}`, r: g.r, i, name: x.name, alias: e && same(e.name, x.name) ? e.alias : "", t: e?.t || "",
        group: String(g.r), groupLabel: g.people.length > 1 && g.r !== "c" ? `${g.label} + ${g.people.length - 1}` : g.label,
        meals: x.meals, allergens: x.allergens, notes: x.known ? x.notes : x.groupNote ? `per il gruppo: ${x.groupNote}` : "", known: x.known,
      });
    });
    lost.push(...left);
  }
  for (const rest of byGroup.values()) lost.push(...rest);
  for (const e of p.extra) guests.push({ key: e.id, r: "x", i: 0, name: e.name, alias: "", t: e.t, group: e.id, groupLabel: e.name, meals: [], allergens: [], notes: "", known: true });
  return { tables: p.tables, guests, lost: lost.filter((e) => e.t && e.r !== "c") };
}

/** Il contrario di loadState: solo ciò che serve salvare. Chi non viene più resta finché l'avviso non viene chiuso. */
export const toPlan = (s) => ({
  tables: s.tables,
  entries: [
    ...s.guests.filter((g) => g.r !== "x" && (g.t || g.alias)).map((g) => ({ r: g.r, i: g.i, name: g.name, t: g.t, alias: g.alias })),
    ...s.lost,
  ],
  extra: s.guests.filter((g) => g.r === "x").map((g) => ({ id: g.key, name: g.name, t: g.t })),
});

export const shown = (g) => g.alias || (isUnnamed({ ...g, alias: "" }) && !/ di /.test(g.name) && g.r !== "x" ? `${g.name} di ${g.groupLabel.replace(/ \+ \d+$/, "")}` : g.name);
export const isUnnamed = (g) => !g.alias && /^(accompagnator[ei]|accompagnatrice|plus one|\+ ?1)(\s|$)/i.test(g.name.trim());
export const needs = (g) => [
  ...g.meals, g.allergens.length ? `allergie: ${g.allergens.join(", ")}` : "", g.notes, g.known ? "" : "allergie da verificare",
].filter(Boolean).join(", ");
export const seatedAt = (s, id) => s.guests.filter((g) => g.t === id);
export const people = (n) => `${n} ${n === 1 ? "persona" : "persone"}`;
export const byGroup = (gs) => [...new Set(gs.map((g) => g.group))].map((k) => gs.filter((g) => g.group === k));

/** Sistema chi è senza tavolo: gruppi più grandi per primi, mai divisi, mai al tavolo degli sposi. */
export function autoSeat(s) {
  const guests = s.guests.map((g) => ({ ...g }));
  const free = (t) => t.seats - guests.filter((g) => g.t === t.id).length;
  for (const gs of byGroup(guests.filter((g) => !g.t)).sort((a, b) => b.length - a.length)) {
    const t = s.tables.filter((x) => x.id !== COUPLE_TABLE && free(x) >= gs.length).sort((a, b) => free(a) - free(b))[0];
    if (t) gs.forEach((g) => { g.t = t.id; });
  }
  return { ...s, guests };
}
