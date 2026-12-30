import { formatDate, lightBackground, readableAccent } from "../templates/classic/defaults.js";
import { fontOf } from "../templates/classic/fonts.js";

/**
 * Immagine dell'anteprima del link: JPEG 1200 × 630 con nomi, data e luogo sulla carta dell'invito.
 * JPEG e non WebP perché non tutte le app mostrano le anteprime WebP. I testi stanno nel quadrato centrale:
 * WhatsApp a volte ritaglia l'anteprima quadrata.
 */
const W = 1200, H = 630, SAFE = 580, VERSION = 1;
const SERIF = '"EB Garamond"';

/** Cambia quando cambia qualcosa che si vede nell'immagine. */
export const shareKey = (c) => JSON.stringify([VERSION, c.lang, c.couple.name1.trim(), c.couple.name2.trim(), (c.date || "").slice(0, 10), c.venue_short, c.accent, c.design.background_color,
  ...(c.design.names_font ? [c.design.names_font] : [])]);   // solo se scelto: gli inviti già salvati non rifanno l'immagine

export const shareWanted = (c) => !!(c.couple.name1.trim() && c.couple.name2.trim()) && !(c.share?.image && c.share.key === shareKey(c));

export async function makeShareImage(c) {
  const names = [c.couple.name1.trim(), c.couple.name2.trim()];
  const date = formatDate(c.date, c.lang, { day: "numeric", month: "long", year: "numeric" });
  const kicker = c.lang === "en" ? "Wedding invitation" : "Invito al matrimonio";
  const accent = readableAccent(c.accent).color, bg = lightBackground(c.design.background_color).color;
  const nf = fontOf(c.design.names_font) || fontOf("script");   // i nomi nel font scelto per il biglietto
  const script = (s) => `${nf.italic ? "italic " : ""}${s}px ${nf.family}`;
  await Promise.all([
    document.fonts.load(script(120), names.join("")), document.fonts.load('62px "Pinyon Script"', "&"),
    document.fonts.load(`italic 32px ${SERIF}`, kicker), document.fonts.load(`500 36px ${SERIF}`, date + c.venue_short),
  ]);

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d");
  g.fillStyle = "#f7f1e8"; g.fillRect(0, 0, W, H);
  try {
    const paper = new Image();
    paper.src = `${import.meta.env.BASE_URL}assets/templates/classic/${bg ? "paper-gray" : "paper"}.jpg`;
    await paper.decode();
    const k = Math.max(W / paper.width, H / paper.height);
    g.drawImage(paper, (W - paper.width * k) / 2, (H - paper.height * k) / 2, paper.width * k, paper.height * k);
  } catch { /* senza texture resta il fondo avorio */ }
  if (bg) { g.globalCompositeOperation = "multiply"; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; }

  g.strokeStyle = accent; g.globalAlpha = 0.55; g.lineWidth = 2; g.strokeRect(26, 26, W - 52, H - 52);
  g.globalAlpha = 0.3; g.lineWidth = 1; g.strokeRect(36, 36, W - 72, H - 72);
  g.globalAlpha = 1; g.fillStyle = accent; g.textAlign = "center"; g.textBaseline = "alphabetic";

  const line = (text, y, font, size) => {
    if (!text) return;
    let s = size;
    for (g.font = font(s); g.measureText(text).width > SAFE && s > 18; g.font = font(s)) s -= 2;
    g.fillText(text, W / 2, y);
  };
  // i due nomi con lo stesso corpo: vale il più lungo
  const amp = (s) => `${s}px "Pinyon Script", cursive`;   // la "&" resta calligrafica: in altri font gli svolazzi coprono i nomi
  let size = Math.round(128 * (nf.names ? nf.names * 0.8 : 1));
  for (g.font = script(size); Math.max(...names.map((n) => g.measureText(n).width)) > SAFE && size > 40; g.font = script(size)) size -= 2;
  line(kicker, nf.names ? 80 : 98, (s) => `italic ${s}px ${SERIF}, serif`, 34);
  line(names[0], nf.names ? 232 : 216, script, size);
  line("&", nf.names ? 300 : 320, amp, nf.names ? 44 : 62);
  line(names[1], 428, script, size);
  line(date, 508, (s) => `500 ${s}px ${SERIF}, serif`, 40);
  line(c.venue_short, 554, (s) => `italic ${s}px ${SERIF}, serif`, 32);

  const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error("Anteprima non creata.");
  return blob;
}
