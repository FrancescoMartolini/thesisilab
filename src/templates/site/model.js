import { assetUrl, isHex, lightBackground, romeDate } from "../classic/defaults.js";
import { garlandId } from "../classic/garlands.js";

/**
 * Formato "Sito a più pagine" (events.kind = "site"): stessi contenuti dell'RSVP (events.config) più config.site.
 *
 *   site.home      { bg, garland, title, text }        nomi e conto alla rovescia, poi il benvenuto
 *   site.pages     [{ id, name, title, bg, entrance, blocks }]   una pagina = una voce del menu
 *   site.rsvp_bg   sfondo della pagina RSVP (sempre l'ultima)
 *   bg             { type: "paper" | "color" | "photo", color, image }
 *   blocks         [{ id, type, ... }]                 tipi e campi: vedi BLOCKS
 *
 * Immagini: "/api/assets/<id>" (caricate dall'Admin) oppure "ill:<nome>" (illustrazioni pronte).
 * I campi vuoti non si vedono nel sito pubblico; nell'anteprima dell'Admin c'è un segnaposto.
 */
export const SITE_KIND = "site";
export const MAX_PAGES = 20, MAX_BLOCKS = 30;

export const ILLUSTRATIONS = [["colline", "Villa tra le colline"], ["brindisi", "Brindisi"], ["tavola", "Tavola sotto le luci"], ["mare", "Borgo sul mare"]];
const ILL = new Set(ILLUSTRATIONS.map(([id]) => id));

/** Valore salvato -> indirizzo dell'immagine ("" se manca o non è valido). */
export function siteImage(v) {
  const ill = /^ill:([a-z]+)$/.exec(v || "")?.[1];
  if (ill) return ILL.has(ill) ? new URL(`${import.meta.env.BASE_URL}assets/templates/site/${ill}.svg`, document.baseURI).href : "";
  return assetUrl(v);
}

export const BLOCKS = {
  scene: { label: "Momento", make: () => ({ image: "", shape: "arco", title: "", text: "", when: "", name: "", address: "", maps_url: "" }) },
  title: { label: "Titoletto", make: () => ({ text: "" }) },
  text: { label: "Testo", make: () => ({ text: "", frame: false }) },
  photo: { label: "Foto", make: () => ({ image: "", shape: "arco", caption: "" }) },
  gallery: { label: "Galleria", make: () => ({ images: [] }) },
  anim: { label: "Animazione", make: () => ({ kind: "petali" }) },
  schedule: { label: "Orari", make: () => ({ items: [{ time: "", title: "" }] }) },
  places: { label: "Luoghi e mappa", make: () => ({}) },   // mostra i luoghi della sezione "Luoghi e indicazioni"
  faq: { label: "Domande", make: () => ({ items: [{ q: "", a: "" }] }) },
  colors: { label: "Palette", make: () => ({ colors: ["#7d8160", "#a3b18a", "#d9c7ae", "#c89c98"] }) },
  button: { label: "Pulsante", make: () => ({ text: "", href: "" }) },
};
export const ANIMS = [["petali", "Petali che cadono"], ["lucciole", "Lucciole"], ["ghirlanda", "Ghirlanda che si disegna"], ["firma", "Nomi scritti a mano"]];
export const ENTRANCES = [["salita", "Salita dolce"], ["dissolvenza", "Dissolvenza"], ["velo", "Velo che si alza"], ["ferma", "Nessuna"]];
export const SHAPES = [["arco", "Arco"], ["ovale", "Ovale"], ["cartolina", "Cartolina"], ["dritta", "Rettangolo"]];
export const GALLERY_MAX = 24;

export const siteId = () => Math.random().toString(36).slice(2, 9);
export const makeBlock = (type, patch) => ({ id: siteId(), type, ...BLOCKS[type].make(), ...patch });
const bg = (type = "paper", color = "", image = "") => ({ type, color, image });
const makePage = (name, blocks = [], patch) => ({ id: siteId(), name, title: "", bg: bg(), entrance: "salita", blocks, ...patch });

/** Modelli di pagina. name = [italiano, inglese] */
export const PAGE_KINDS = [
  { id: "vuota", label: "Vuota", note: "Parti da zero", name: ["Nuova pagina", "New page"], blocks: () => [] },
  { id: "programma", label: "Programma", note: "I momenti della festa", name: ["Programma", "Programme"], blocks: () => [makeBlock("scene"), makeBlock("scene")] },
  { id: "dove", label: "Dove", note: "Luoghi, mappa, navigatore", name: ["Dove", "Where"], blocks: () => [makeBlock("places")] },
  { id: "dormire", label: "Dove dormire", note: "Hotel e come arrivare", name: ["Dove dormire", "Where to stay"], blocks: () => [makeBlock("text", { frame: true }), makeBlock("title"), makeBlock("text")] },
  { id: "storia", label: "La nostra storia", note: "Racconto e foto", name: ["Noi due", "Our story"], blocks: () => [makeBlock("text", { frame: true }), makeBlock("gallery")] },
  { id: "dress", label: "Dress code", note: "Indicazioni e palette", name: ["Dress code", "Dress code"], bg: () => bg("color", "#d9e0cf"), blocks: () => [makeBlock("text"), makeBlock("colors")] },
  { id: "regalo", label: "Lista nozze", note: "Testo e pulsante", name: ["Lista nozze", "Gifts"], bg: () => bg("color", "#e6cecd"), blocks: () => [makeBlock("text", { frame: true }), makeBlock("button")] },
  { id: "domande", label: "Domande", note: "Domande e risposte", name: ["Domande", "FAQ"], blocks: () => [makeBlock("faq")] },
];
export function pageFrom(kindId, lang = "it") {
  const k = PAGE_KINDS.find((x) => x.id === kindId) || PAGE_KINDS[0];
  return makePage(k.name[lang === "en" ? 1 : 0], k.blocks(), k.bg ? { bg: k.bg() } : {});
}

/** Punto di partenza di un sito nuovo. */
export const starterSite = (lang) => ({
  home: { bg: bg("color", "#7a1424"), garland: "ramo", title: "", text: "" },
  rsvp_bg: bg("color", "#e6cecd"),
  pages: [pageFrom("programma", lang), pageFrom("dove", lang), pageFrom("dress", lang)],
});

/* ---------- dati salvati -> dati sempre validi ---------- */

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v) => (typeof v === "string" ? v : "");
const arr = (v) => (Array.isArray(v) ? v : []);
const oneOf = (v, list, def) => (list.some(([k]) => k === v) ? v : def);
const cleanBg = (v, def) => {
  const x = isObj(v) ? v : def;
  return { type: ["paper", "color", "photo"].includes(x.type) ? x.type : "paper", color: isHex(x.color) ? x.color : "", image: str(x.image) };
};

function cleanBlock(b, i) {
  if (!isObj(b) || !Object.hasOwn(BLOCKS, b.type)) return null;
  const def = BLOCKS[b.type].make(), out = { id: str(b.id) || `b${i}`, type: b.type };
  for (const [k, d] of Object.entries(def)) out[k] = typeof b[k] === typeof d && Array.isArray(b[k]) === Array.isArray(d) ? b[k] : d;
  if ("shape" in out) out.shape = oneOf(out.shape, SHAPES, "arco");
  if (b.type === "anim") out.kind = oneOf(out.kind, ANIMS, "petali");
  if (out.items) out.items = out.items.filter(isObj);
  if (out.images) out.images = out.images.filter((x) => typeof x === "string");
  if (out.colors) out.colors = out.colors.filter(isHex);
  return out;
}

export function normalizeSite(v, lang) {
  if (!isObj(v)) return starterSite(lang);
  const h = isObj(v.home) ? v.home : {};
  return {
    home: { bg: cleanBg(h.bg, bg("color", "#7a1424")), garland: h.garland === "custom" ? "none" : garlandId(h.garland), title: str(h.title), text: str(h.text) },
    rsvp_bg: cleanBg(v.rsvp_bg, bg()),
    pages: arr(v.pages).filter(isObj).slice(0, MAX_PAGES).map((p, i) => ({
      id: str(p.id) || `p${i}`, name: str(p.name), title: str(p.title), bg: cleanBg(p.bg, bg()), entrance: oneOf(p.entrance, ENTRANCES, "salita"),
      blocks: arr(p.blocks).map(cleanBlock).filter(Boolean).slice(0, MAX_BLOCKS),
    })),
  };
}

/* ---------- menu e indirizzi (#programma, #dress-code...) ---------- */

const slugOf = (n) => str(n).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "pagina";

export function siteMenu(site, t) {
  const used = new Set(["home", "rsvp"]);
  const key = (n) => { const s = slugOf(n); let k = s, i = 2; while (used.has(k)) k = `${s}-${i++}`; used.add(k); return k; };
  return [
    { id: "home", name: t.home, key: "home" },
    ...site.pages.map((p) => ({ id: p.id, name: p.name.trim() || t.untitled, key: key(p.name) })),
    { id: "rsvp", name: "RSVP", key: "rsvp" },
  ];
}

/* ---------- colori delle pagine ---------- */

const lum = (h) => [1, 3, 5].reduce((s, i, k) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return s + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][k]; }, 0);

/**
 * Sfondo pieno di una pagina: chiaro (testi nel colore della pagina) o scuro (testi avorio).
 * I toni di mezzo, dove non si leggerebbe né l'uno né l'altro, vanno verso l'estremo più vicino.
 */
export function pageColor(hex) {
  if (!isHex(hex)) return { color: "", dark: false };
  if (lum(hex) >= 0.24) return { color: lightBackground(hex).color, dark: false };
  let c = hex;
  while (lum(c) > 0.155) c = "#" + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.95).toString(16).padStart(2, "0")).join("");
  return { color: c, dark: true };
}

export const SITE_TEXTS = {
  it: {
    home: "Home", menu: "Menu", close: "Chiudi", next: "Pagina successiva", confirm: "Conferma la presenza", cta: "Conferma la tua presenza", pages: "Le pagine del sito",
    photo: "Foto", untitled: "Pagina senza nome", directions: "Indicazioni per",
    ghost: { image: "Aggiungi un'immagine", title: "Titolo", text: "Qui va il testo.", welcome: "Benvenuti", gallery: "Aggiungi le foto della galleria", places: "Compila la sezione «Luoghi e indicazioni»", q: "Domanda", button: "Pulsante" },
  },
  en: {
    home: "Home", menu: "Menu", close: "Close", next: "Next page", confirm: "Confirm your attendance", cta: "Confirm your attendance", pages: "Pages",
    photo: "Photo", untitled: "Untitled page", directions: "Directions to",
    ghost: { image: "Aggiungi un'immagine", title: "Title", text: "Your text goes here.", welcome: "Welcome", gallery: "Aggiungi le foto della galleria", places: "Compila la sezione «Luoghi e indicazioni»", q: "Question", button: "Button" },
  },
};
export const hasDate = (c) => !!romeDate(c.date);
