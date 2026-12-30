import { Card, Envelope, SingleEnvelope, tintProps, designOf, sealProps, sealFontVars, MusicIcon } from "./ClassicInvitation.jsx";
import { fontOf } from "./fonts.js";
import { normalizeConfig, lightBackground, isHex, initialsOf } from "./defaults.js";

/**
 * Miniature per l'Admin: le stesse immagini e lo stesso codice dell'invito, in piccolo.
 * Buste e bigliettini nelle miniature sono sempre nello stesso rosa cipria, così si confrontano le forme;
 * i colori scelti si vedono nell'anteprima del telefono. Lo stesso vale per le ceralacche.
 */
const PINK = { color: "#e6cecd", op: 0.9 };
// immagini già rosa all'origine: nessuna tinta; le altre (avorio, pizzo) prendono il rosa
const NATIVE_PINK_OPENING = new Set(["flaps", "doors"]);
const NATIVE_PINK_CARD = new Set(["oval", "square", "floral"]);
// ceralacche in rosa: le scure hanno una versione rosa già pronta, la perla si colora (la perla resta bianca)
const PINK_SEAL_FILE = { round: "thumb-seal-round.webp", square: "thumb-seal-square.webp" };

function pinkSeal(d, cls) {
  if (d.seal === "custom") return sealProps(d, cls);   // ceralacca caricata: si mostra com'è
  const p = sealProps({ ...d, sealTint: d.seal === "pearl" ? { color: "#efd3d5", op: 1 } : null }, cls);
  if (PINK_SEAL_FILE[d.seal]) p.style["--img"] = `url("${A(PINK_SEAL_FILE[d.seal])}")`;
  p.style["--cl-wax"] = "#b8878b";
  return p;
}
// URL assoluto: queste immagini finiscono in variabili CSS (url() dentro --img…), che altrimenti il browser risolverebbe
// rispetto al file .css e non alla pagina (nel pacchetto per un dominio esterno la base è relativa, "./")
const A = (f) => new URL(`${import.meta.env.BASE_URL}assets/templates/classic/${f}`, document.baseURI).href;

// config dell'invito con una modifica al solo stile (per far vedere un'opzione)
const withDesign = (config, patch) => {
  const c = normalizeConfig(config);
  return { ...c, design: { ...c.design, ...patch } };
};

export function SealThumb({ config, shape }) {
  const d = designOf(withDesign(config, { seal: shape }));
  if (shape === "custom" && d.seal !== "custom") return <span className="clt-seal clt-seal--empty">Carica</span>;
  const p = pinkSeal(d, `clt-seal clt-seal--${d.seal}`);
  return <span className={p.className} style={p.style} />;
}

/** Ceralacca (forma scelta, in rosa) con le iniziali nel font indicato. */
export function SealFontThumb({ config, font }) {
  const c = withDesign(config, { seal_font: font });
  const d = designOf(c);
  const shape = d.seal === "pearl" ? "round" : d.seal;      // la perla non ha iniziali: mostro la tonda
  if (shape === "custom" && !d.sealCustomInitials) return <span className="clt-seal clt-seal--empty">Senza iniziali</span>;
  const p = pinkSeal({ ...d, seal: shape }, `clt-seal clt-seal--${shape} clt-seal--initials cl-seal-font--${font}`);
  Object.assign(p.style, sealFontVars(font));
  return <span className={p.className} style={p.style}><span>{initialsOf(c) || "AL"}</span></span>;
}

/** Un testo scritto nel font indicato ("" = quello del modello, passato in fallback). */
export function FontThumb({ font, fallback, text }) {
  const f = fontOf(font || fallback);
  return <span className="clt-font" style={{ fontFamily: f.family, fontStyle: f.italic ? "italic" : "normal" }}>{text}</span>;
}

export function EnvelopeThumb({ config, opening }) {
  const d = { ...designOf(withDesign(config, { opening })), envTint: NATIVE_PINK_OPENING.has(opening) ? null : PINK };
  const body = tintProps("", d.envTint, "cl-body");
  const seal = pinkSeal(d, `clt-seal clt-seal--${d.seal} clt-seal--mini`);
  if (opening === "single") return (
    <span className="clt-env clt-env--single">
      <SingleEnvelope d={{ ...d, envTint: null }} />
      <span className={seal.className} style={seal.style} />
    </span>
  );
  return (
    <span className="clt-env">
      <div {...body} />
      <Envelope d={d} />
      <span className={seal.className} style={seal.style} />
    </span>
  );
}

export function CardThumb({ config, patch }) {
  const c = withDesign(config, patch);
  if (c.design.card === "custom" && !c.design.card_image) return <span className="clt-card clt-card--empty">Carica</span>;
  if (c.design.garland === "custom" && !c.design.garland_image) return <span className="clt-card clt-card--empty">Carica</span>;
  const tint = NATIVE_PINK_CARD.has(c.design.card) ? null : PINK;
  return <span className="clt-card" style={{ "--cl-accent": designOf(c).accent }}><Card c={{ ...c, cover: { ...c.cover, image: "" } }} t={{ and: "&", invite_line: "" }} cardTint={tint} /></span>;
}

export function BackgroundThumb({ color }) {
  const bg = lightBackground(color).color;
  return (
    <span className="clt-bg" style={bg
      ? { backgroundImage: `url("${A("paper-gray.jpg")}")`, backgroundColor: bg, backgroundBlendMode: "multiply" }
      : { backgroundImage: `url("${A("paper.jpg")}")` }} />
  );
}

/** Icona della musica: le animate si muovono con un ritmo simulato; "nota" è il pulsante fermo di sempre. */
const THUMB_MUSIC = { on: true, levels: (n, t) => Array.from({ length: n }, (_, i) =>
  Math.min(1, 0.32 + 0.22 * Math.sin(t * (2.1 + i * 0.9) + i * 1.7) + 0.14 * Math.sin(t * (5.3 + i * 1.3) + i) + 0.3 * Math.pow(Math.max(0, Math.sin(t * 6.9)), 6) * (1 - i / 5))) };
export function MusicIconThumb({ config, kind }) {
  const c = normalizeConfig(config);
  const accent = designOf(c).accent;
  if (kind === "note") return (
    <span className="cl-mi cl-mi--thumb cl-mi--note-thumb" style={{ "--cl-accent": accent, "--cl-line": "rgba(46,46,46,.15)" }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ width: 24, height: 24 }}>
        <path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" />
      </svg>
    </span>
  );
  return <span style={{ "--cl-accent": accent, "--cl-line": "rgba(46,46,46,.15)", display: "inline-block" }}><MusicIcon kind={kind} music={THUMB_MUSIC} initials={initialsOf(c)} thumb /></span>;
}

export const hasColor = (x) => isHex(x);
