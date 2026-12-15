import { Card, Envelope, tintProps, designOf, sealProps } from "./ClassicInvitation.jsx";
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
  const p = sealProps({ ...d, sealTint: d.seal === "pearl" ? { color: "#efd3d5", op: 1 } : null }, cls);
  if (PINK_SEAL_FILE[d.seal]) p.style["--img"] = `url("${A(PINK_SEAL_FILE[d.seal])}")`;
  p.style["--cl-wax"] = "#b8878b";
  return p;
}
const A = (f) => `${import.meta.env.BASE_URL}assets/templates/classic/${f}`;

// config dell'invito con una modifica al solo stile (per far vedere un'opzione)
const withDesign = (config, patch) => {
  const c = normalizeConfig(config);
  return { ...c, design: { ...c.design, ...patch } };
};

export function SealThumb({ config, shape }) {
  const d = designOf(withDesign(config, { seal: shape }));
  const p = pinkSeal(d, `clt-seal clt-seal--${d.seal}`);
  return <span className={p.className} style={p.style} />;
}

/** Ceralacca (forma scelta, in rosa) con le iniziali nel font indicato. */
export function SealFontThumb({ config, font }) {
  const c = withDesign(config, { seal_font: font });
  const d = designOf(c);
  const shape = d.seal === "pearl" ? "round" : d.seal;      // la perla non ha iniziali: mostro la tonda
  const p = pinkSeal({ ...d, seal: shape }, `clt-seal clt-seal--${shape} clt-seal--initials cl-seal-font--${font}`);
  return <span className={p.className} style={p.style}><span>{initialsOf(c) || "AL"}</span></span>;
}

export function EnvelopeThumb({ config, opening }) {
  const d = { ...designOf(withDesign(config, { opening })), envTint: NATIVE_PINK_OPENING.has(opening) ? null : PINK };
  const body = tintProps("", d.envTint, "cl-body");
  const seal = pinkSeal(d, `clt-seal clt-seal--${d.seal} clt-seal--mini`);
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

export const hasColor = (x) => isHex(x);
