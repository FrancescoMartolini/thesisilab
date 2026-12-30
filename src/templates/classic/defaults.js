import { API_BASE } from "../../lib/api.js";
import { garlandId } from "./garlands.js";
import { FONTS } from "./fonts.js";
import { ALLERGENS } from "../../rsvp/schema.js";
import { MEALS } from "../../rsvp/catering.js";

/**
 * Busta su misura (design.custom). Ogni immagine è un /api/assets/<id> caricato dall'Admin.
 *   structure: "flaps" (4 lembi) | "doors" (2 lembi) | "single" (1 lembo: busta orizzontale classica, il bigliettino esce ruotando)
 *   order (solo 4 lembi): "sides" = i laterali stanno sopra e si aprono per primi | "top" = il lembo in alto sta sopra e si apre per primo
 *   seal: true = la nostra ceralacca sopra la busta | false = niente ceralacca, si tocca la busta (se il sigillo è già nel disegno)
 *   flaps / doors: un'immagine per lembo, tutte sulla stessa tavola della busta (sfondo trasparente)
 *   envelope: l'interno della busta, che si vede mentre i lembi si aprono
 *   card: vecchio posto del bigliettino su misura (ora design.card = "custom" + design.card_image; normalizeConfig lo sposta)
 */
export const CUSTOM_DEFAULT = Object.freeze({
  enabled: false, structure: "flaps", order: "sides", seal: true,
  flaps: { top: "", bot: "", l: "", r: "" }, doors: { l: "", r: "" }, single: { flap: "", pocket: "", flap_in: "" }, envelope: "", card: "",
});
export const CUSTOM_STRUCTURES = [["flaps", "Quattro lembi"], ["doors", "Due lembi"], ["single", "Un lembo"]];
export const CUSTOM_ORDERS = [["sides", "Prima i laterali (stanno sopra)"], ["top", "Prima il lembo in alto (sta sopra)"]];
export const CUSTOM_PARTS = {
  flaps: [["top", "Lembo in alto"], ["bot", "Lembo in basso"], ["l", "Lembo sinistro"], ["r", "Lembo destro"]],
  doors: [["l", "Lembo sinistro"], ["r", "Lembo destro"]],
  single: [["flap", "Lembo"], ["pocket", "Tasca (la busta davanti al bigliettino)"]],   // flap_in (interno del lembo) è facoltativo
};

/** Completa i dati della busta su misura (inviti vecchi o salvati a metà). */
export function normalizeCustom(v) {
  const x = v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const str = (s) => (typeof s === "string" ? s : "");
  const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, str(o?.[k])]));
  return {
    enabled: !!x.enabled,
    structure: ["doors", "single"].includes(x.structure) ? x.structure : "flaps",
    order: x.order === "top" ? "top" : "sides",
    seal: x.seal !== false,
    flaps: pick(x.flaps, ["top", "bot", "l", "r"]),
    doors: pick(x.doors, ["l", "r"]),
    single: pick(x.single, ["flap", "pocket", "flap_in"]),
    envelope: str(x.envelope),
    card: str(x.card),
  };
}

/**
 * Stato della busta su misura: attiva solo se il flag è acceso e TUTTI i lembi della struttura sono caricati
 * (altrimenti l'invito usa l'apertura del template, così non esce mai una busta a metà).
 */
export function customOpening(c) {
  const k = normalizeCustom(c?.design?.custom);
  const parts = CUSTOM_PARTS[k.structure];
  const layers = k[k.structure];
  const missing = parts.filter(([id]) => !layers[id]).map(([, label]) => label);
  return { ...k, parts, layers, missing, active: k.enabled && missing.length === 0 };
}
/**
 * Contenuti del template "classic" (l'RSVP standard The Sisi Lab).
 * È lo stesso oggetto che l'Admin salva nel database (events.config) e che l'invito legge.
 * Quando arriverà il sito a più pagine, userà questi stessi dati: ogni sezione diventa una pagina.
 */
export const DEFAULT_CONFIG = {
  lang: "it",
  couple: { name1: "", name2: "", initials: "" },
  date: "",                 // "AAAA-MM-GGTHH:MM", ora italiana
  venue_short: "",          // nome breve del luogo stampato sul biglietto
  accent: "#8B001A",
  favicon: "",              // logo degli sposi nella scheda del browser: PNG quadrato (/api/assets/<id>); "" = icona The Sisi Lab
  intro: { enabled: true, music: true, track: "" },   // track: vedi music.js ("" = il primo brano)
  // stile del biglietto: forme e colori (colore "" = automatico: segue il colore della pagina)
  design: {
    seal: "round", seal_color: "",              // ceralacca: round | oval | pearl | square | custom (immagine caricata)
    seal_image: "",                             // ceralacca su misura (/api/assets/<id>), usata con seal "custom"
    seal_custom_initials: false,                // ceralacca su misura: scrivere le iniziali sopra?
    seal_text_color: "",                        // colore delle iniziali sulla ceralacca su misura ("" = avorio)
    seal_size: 100,                             // dimensione della ceralacca, in % di quella originale (50-100)
    seal_font: "garamond",                      // iniziali sulla ceralacca: vedi fonts.js
    seal_text_size: 100,                        // dimensione delle iniziali, in % (60-140)
    names_font: "", names_size: 100,            // nomi degli sposi: font ("" = quello del modello) e dimensione in %
    titles_font: "", titles_size: 100,          // titoli delle sezioni: come sopra
    music_icon: "note",                         // icona della musica: note (com'era) | bars | vinyl | wave | rings
    opening: "flaps", envelope_color: "",       // apertura: flaps (4 lembi) | doors (2 ante) | lace (busta avorio con pizzo) | coast (busta azzurra Costiera)
    card: "oval", card_color: "",               // bigliettino: oval | square | floral | lace | lace-arch | none | custom (immagine caricata)
    card_image: "",                             // bigliettino su misura (/api/assets/<id>), usato con card "custom"
    garland: "none", garland_color: "",         // decorazione sul bigliettino: vedi garlands.js | custom (immagine caricata)
    garland_image: "",                          // ghirlanda su misura (/api/assets/<id>), usata con garland "custom"
    garland_recolor: false,                     // ghirlanda su misura: colorarla col colore della ghirlanda (true) o lasciarla com'è
    background_color: "",                       // sfondo: la texture della carta resta
    // flag "Su misura": acceso = busta (custom.*), ceralacca (seal "custom") e bigliettino (card "custom") caricati da The Sisi Lab.
    // Spento = solo le scelte pronte: le immagini caricate restano salvate ma non si usano.
    custom: CUSTOM_DEFAULT,
  },
  cover: { image: "", invite_line: "" },   // image vuota = biglietto in rilievo con i testi qui sotto
  countdown: { enabled: true },
  schedule: { enabled: true, title: "", items: [
    { time: "17:00", title: "Cerimonia" },
    { time: "18:00", title: "Aperitivo" },
    { time: "19:30", title: "Cena" },
    { time: "22:30", title: "Festa" },
  ] },
  // map_mode: "combined" (una mappa con tutti i luoghi) | "separate" (una per luogo) | "none"; "" = come il vecchio places.map
  // map_image / items[].map_image: { url, key, center: [lng, lat], zoom, w, h } generate dall'Admin (vedi maps.js)
  // route: percorso in auto sulla mappa unica (false = nascosto); route_data lo salva l'Admin: { key, coords, legs }
  places: { enabled: true, title: "", map: true, map_mode: "", map_image: null, route: true, route_data: null, items: [
    { label: "Cerimonia", name: "", address: "", time: "", maps_url: "", coords: "" },
  ] },
  venue_image: { enabled: false, image: "", alt: "" },
  dress: { enabled: false, title: "", text: "", colors: [], image: "" },   // colors: max 8 codici "#rrggbb"
  info: { enabled: false, title: "", items: [] },   // [{ title, text }] es. hotel, navetta, lista nozze
  rsvp: { guests_max: 6, allergens: true, diet: true, message: true, privacy_url: "", questions: [] },
  // questions: [{ id: "q_ab12", label: "Userai la navetta?", type: "yesno" | "choice" | "text", options: ["..."], only_if_attending: true }]
  closing: { text: "" },
  // anteprima del link (WhatsApp & co.): JPEG 1200 × 630 creato dall'Admin al salvataggio, vedi admin/shareImage.js
  share: { image: "", key: "" },
  site: null,               // solo formato "Sito a più pagine": pagine e blocchi, vedi templates/site/model.js
  // dati riservati: visibili solo nell'Admin di The Sisi Lab, mai nella pagina pubblica (il Worker li toglie)
  private: { planner_name: "", planner_email: "" },
};

export const TEXTS = {
  it: {
    invite_line: "sono felici di invitarvi a celebrare il loro amore",
    cta: "Conferma la tua presenza",
    open: "Tocca il sigillo per aprire",
    open_tap: "Tocca la busta per aprire",
    open_aria: "Apri l'invito",
    skip: "Salta l'introduzione",
    countdown: ["giorni", "ore", "minuti", "secondi"],
    countdown_aria: "Tempo che manca al grande giorno",
    schedule: "Il programma",
    places: "Dove",
    directions: "Indicazioni",
    directions_to: "Indicazioni per",
    route_leg: (from, to, km, min) => `${from} → ${to} · ${km} · circa ${min} min in auto`,
    map_title: "Mappa",
    dress: "Dress code",
    info: "Da sapere",
    closing: "Non vediamo l'ora di festeggiare con voi.",
    calendar: "Aggiungi al calendario",
    yes: "Sì", no: "No",
    music_on: "Attiva la musica", music_off: "Disattiva la musica",
    not_found: "Invito non trovato.",
    not_published: "Questo invito non è ancora disponibile.",
    privacy_link: "Informativa privacy",
    and: "&",
  },
  en: {
    invite_line: "are glad to invite you to celebrate their love",
    cta: "Confirm your attendance",
    open: "Tap the seal to open",
    open_tap: "Tap the envelope to open",
    open_aria: "Open the invitation",
    skip: "Skip intro",
    countdown: ["days", "hours", "minutes", "seconds"],
    countdown_aria: "Time left until the big day",
    schedule: "The programme",
    places: "Where",
    directions: "Directions",
    directions_to: "Directions to",
    route_leg: (from, to, km, min) => `${from} → ${to} · ${km} · about ${min} min by car`,
    map_title: "Map",
    dress: "Dress code",
    info: "Good to know",
    closing: "We can't wait to celebrate with you.",
    calendar: "Add to calendar",
    yes: "Yes", no: "No",
    music_on: "Turn music on", music_off: "Turn music off",
    not_found: "Invitation not found.",
    not_published: "This invitation is not available yet.",
    privacy_link: "Privacy policy",
    and: "&",
  },
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Unisce i dati salvati con i valori predefiniti (così un invito vecchio non si rompe se aggiungiamo campi). */
export function normalizeConfig(c = {}) {
  const out = {};
  for (const [k, def] of Object.entries(DEFAULT_CONFIG)) {
    const v = c[k];
    out[k] = isObj(def) ? { ...def, ...(isObj(v) ? v : {}) } : v ?? def;
  }
  out.design.custom = normalizeCustom(out.design.custom);
  // il bigliettino su misura stava dentro la busta (custom.card): ora è una forma del bigliettino
  const old = isObj(out.design.custom) && isObj(c.design) && isObj(c.design.custom) ? c.design.custom.card : "";
  if (old && !out.design.card_image) out.design = { ...out.design, card: "custom", card_image: old };
  out.design.custom.card = "";
  return out;
}

export const coupleTitle = (c) =>
  [c.couple?.name1, c.couple?.name2].filter(Boolean).join(` ${TEXTS[c.lang]?.and || "&"} `);

export const initialsOf = (c) =>
  c.couple?.initials || [c.couple?.name1, c.couple?.name2].map((n) => (n || "").trim()[0] || "").join("");

// "2027-06-11T17:00" (ora italiana) -> Date
export function romeDate(local) {
  if (!local || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local)) return null;
  const guess = new Date(local.slice(0, 16) + ":00Z");
  const off = new Intl.DateTimeFormat("en", { timeZone: "Europe/Rome", timeZoneName: "longOffset" })
    .formatToParts(guess).find((p) => p.type === "timeZoneName").value.replace("GMT", "") || "+00:00";
  return new Date(local.slice(0, 16) + ":00" + off);
}

export function formatDate(local, lang, opts) {
  const d = romeDate(local);
  return d ? d.toLocaleString(lang === "en" ? "en-GB" : "it-IT", { timeZone: "Europe/Rome", ...opts }) : "";
}

// Domande personalizzate del form -> campi del componente RSVP
export function rsvpFields(c, t) {
  const r = c.rsvp;
  const f = [
    { name: "name", type: "text", required: true, autoComplete: "name" },
    { name: "email", type: "email", required: true, autoComplete: "email" },
    { name: "attending", type: "choice", required: true, options: ["yes", "no"] },
    { name: "guests", type: "number", required: true, min: 1, max: Math.max(1, Math.min(20, Number(r.guests_max) || 1)), default: 1, showIf: { attending: "yes" } },
  ];
  if (Number(r.guests_max) <= 1) f[3] = { ...f[3], showIf: () => false };
  // una scheda per persona: nomi sempre (se si può venire in più di uno), allergeni e menu secondo le scelte dell'Admin
  const max = f[3].max;
  if (max > 1 || r.allergens || r.diet) {
    f.push({ name: "people", type: "people", max, allergens: r.allergens ? ALLERGENS : [], meals: r.diet ? MEALS : [], notes: !!r.diet, showIf: { attending: "yes" } });
  }
  for (const q of r.questions || []) {
    if (!q?.id || !q.label) continue;
    const base = { name: q.id, label: q.label, required: !!q.required, showIf: q.only_if_attending ? { attending: "yes" } : undefined };
    if (q.type === "yesno") f.push({ ...base, type: "choice", options: [{ value: t.yes, label: t.yes }, { value: t.no, label: t.no }] });
    else if (q.type === "choice") f.push({ ...base, type: "choice", options: (q.options || []).filter(Boolean).map((o) => ({ value: o, label: o })) });
    else f.push({ ...base, type: "text" });
  }
  if (r.message) f.push({ name: "message", type: "textarea" });
  const href = safeUrl(r.privacy_url);
  f.push({ name: "privacy", type: "consent", required: true, link: href ? { href, text: t.privacy_link } : undefined });
  return f;
}

/** Solo link http(s): niente javascript: o altro dentro i contenuti scritti nell'Admin. */
export function safeUrl(u) {
  if (!u || typeof u !== "string") return "";
  try { const x = new URL(u.trim()); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch { return ""; }
}

/** Immagini caricate dall'Admin (/api/assets/<id>) */
export function assetUrl(u) {
  if (!u || typeof u !== "string") return "";
  if (/^\/api\/assets\/[A-Za-z0-9_-]+$/.test(u)) return API_BASE + u;   // su un dominio esterno: https://thesisilab.com/api/assets/…
  return safeUrl(u);
}

export const mapsLink = (p) =>
  safeUrl(p.maps_url) || (p.name || p.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, p.address].filter(Boolean).join(", "))}`
    : "");

export const newId = () => "q_" + Math.random().toString(36).slice(2, 8);

/* ---------- colori ---------- */

export const DEFAULT_ACCENT = "#8B001A";

// toni pronti per il colore della pagina
export const ACCENT_PRESETS = [
  ["#8B001A", "Ciliegia"], ["#6E1F3A", "Bordeaux"], ["#5E3A6E", "Prugna"], ["#3D4F73", "Blu notte"],
  ["#1F5C63", "Ottanio"], ["#2F5233", "Verde bosco"], ["#6B7A4B", "Oliva"], ["#9A6B4F", "Terracotta"],
  ["#8B5E3C", "Cognac"], ["#4A5560", "Ardesia"], ["#2E2E2E", "Antracite"],
];

// toni pronti per il dress code
export const DRESS_PRESETS = [
  ["#7d8160", "Verde oliva"], ["#a3b18a", "Salvia"], ["#c89c98", "Rosa antico"], ["#e8c7c8", "Cipria"],
  ["#d9c7ae", "Beige"], ["#f3ead8", "Avorio"], ["#b5a3c8", "Lavanda"], ["#9cb4cc", "Azzurro polvere"],
  ["#3d4f73", "Blu notte"], ["#8b5e3c", "Cognac"], ["#c9a227", "Oro"], ["#2e2e2e", "Nero"],
];
export const MAX_DRESS_COLORS = 8;

export const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** "a3b18a", "#A3B18A" -> "#a3b18a"; altrimenti "" */
export function parseHex(v) {
  let x = String(v || "").trim();
  if (/^[0-9a-f]{6}$/i.test(x)) x = "#" + x;
  return isHex(x) ? x.toLowerCase() : "";
}

const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrastOnIvory = (h) => (lum("#f7f1e8") + 0.05) / (lum(h) + 0.05);

/**
 * Il colore della pagina colora testi e pulsanti: deve leggersi sul fondo avorio (contrasto >= 4.5).
 * Se è troppo chiaro lo scuriamo mantenendo la tinta. Restituisce { color, changed }.
 */
export function readableAccent(hex) {
  let c = parseHex(hex) || DEFAULT_ACCENT.toLowerCase();
  const start = c;
  for (let n = 0; n < 40 && contrastOnIvory(c) < 4.5; n++) {
    c = "#" + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.94).toString(16).padStart(2, "0")).join("");
  }
  return { color: c, changed: c !== start };
}

/* ---------- link Google Maps ---------- */

/** Stato del link incollato nell'Admin: "" | "invalid" | "google" | "other" */
export function mapsLinkStatus(u) {
  if (!u || !u.trim()) return "";
  let x;
  try { x = new URL(u.trim()); } catch { return "invalid"; }
  if (x.protocol !== "https:" && x.protocol !== "http:") return "invalid";
  return /(^|\.)google\.[a-z.]+$/.test(x.hostname) || /^(maps\.app\.goo\.gl|goo\.gl)$/.test(x.hostname) ? "google" : "other";
}

/* ---------- stile del biglietto ---------- */

export const SEAL_SIZE_MIN = 50, SEAL_SIZE_MAX = 100;
export const sealScale = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(SEAL_SIZE_MAX, Math.max(SEAL_SIZE_MIN, n)) / 100 : 1; };
export const SEAL_FONTS = FONTS.map((f) => [f.id, f.label]);
export const MUSIC_ICONS = [["note", "Nota (com'è ora)"], ["bars", "Barre"], ["vinyl", "Vinile"], ["wave", "Onda"], ["rings", "Nota con cerchi"]];
export const SEALS = [["round", "Tonda"], ["oval", "Ovale"], ["pearl", "Perla"], ["square", "Quadrata"], ["custom", "Su misura"]];
export const OPENINGS = [["flaps", "Quattro lembi"], ["doors", "Due ante"], ["lace", "Busta con pizzo"], ["coast", "Busta Costiera"], ["coast-doors", "Costiera ad ante"], ["lace-doors", "Pizzo ad ante"], ["single", "Un lembo"]];
export const CARDS = [["oval", "Ovale"], ["square", "Quadrato"], ["floral", "Rilievo floreale"], ["lace", "Pizzo"], ["lace-arch", "Pizzo sagomato"], ["none", "Senza bigliettino"], ["custom", "Su misura"]];

/** Il flag "Su misura" è acceso? Solo allora valgono busta, ceralacca e bigliettino caricati. */
export const customOn = (c) => !!c?.design?.custom?.enabled;
/** "Senza bigliettino" con una ghirlanda: sotto va un cartoncino rettangolare liscio. */
export const blankCard = (c) => effectiveCard(c) === "none" && effectiveGarland(c) !== "none";
/** Forma davvero usata: "custom" solo col flag acceso e l'immagine caricata, altrimenti la forma pronta di riserva. */
export const effectiveSeal = (c) => (c.design.seal === "custom" && !(customOn(c) && c.design.seal_image) ? "round" : c.design.seal);
/** Ghirlanda davvero usata: solo con "Senza bigliettino"; "custom" solo col flag acceso e l'immagine caricata. */
export const effectiveGarland = (c) => (effectiveCard(c) !== "none" || (c.design.garland === "custom" && !(customOn(c) && c.design.garland_image)) ? "none" : garlandId(c.design.garland));
export const effectiveCard = (c) => (c.design.card === "custom" && !(customOn(c) && c.design.card_image) ? "oval" : c.design.card);

// toni pronti per busta, bigliettino e sfondo (chiari: la carta resta leggibile)
export const PAPER_PRESETS = [
  ["#e6cecd", "Rosa cipria"], ["#efe3d3", "Avorio"], ["#e8e1d4", "Lino"], ["#d9e0cf", "Salvia"],
  ["#d6e0e6", "Azzurro polvere"], ["#e2d6e4", "Lavanda"], ["#ead7c3", "Pesca"], ["#dedede", "Grigio perla"],
];
// toni pronti per ceralacca e ghirlanda
export const INK_PRESETS = [
  ["#7a1424", "Bordeaux"], ["#8B001A", "Ciliegia"], ["#5E3A6E", "Prugna"], ["#3D4F73", "Blu notte"],
  ["#2F5233", "Verde bosco"], ["#6B7A4B", "Oliva"], ["#b08a3e", "Oro antico"], ["#2E2E2E", "Antracite"],
];

/** Sfondo: deve restare chiaro perché i testi si leggano; se troppo scuro lo schiariamo. */
export function lightBackground(hex) {
  let c = parseHex(hex);
  if (!c) return { color: "", changed: false };
  const start = c;
  for (let n = 0; n < 40 && lum(c) < 0.55; n++) {
    c = "#" + [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16); return Math.round(v + (255 - v) * 0.08).toString(16).padStart(2, "0"); }).join("");
  }
  return { color: c, changed: c !== start };
}
