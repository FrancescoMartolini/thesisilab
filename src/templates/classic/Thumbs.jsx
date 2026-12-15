import { Card, Envelope, tintProps, designOf, sealProps } from "./ClassicInvitation.jsx";
import { normalizeConfig, lightBackground, isHex } from "./defaults.js";

/**
 * Miniature per l'Admin: le stesse immagini e lo stesso codice dell'invito, in piccolo.
 * Buste e bigliettini nelle miniature sono sempre nello stesso rosa cipria, così si confrontano le forme;
 * i colori scelti si vedono nell'anteprima del telefono. Le ceralacche mostrano invece il loro colore.
 */
const PINK = { color: "#e6cecd", op: 0.9 };
// immagini già rosa all'origine: nessuna tinta; le altre (avorio, pizzo) prendono il rosa
const NATIVE_PINK_OPENING = new Set(["flaps", "doors"]);
const NATIVE_PINK_CARD = new Set(["oval", "square", "floral"]);
const A = (f) => `${import.meta.env.BASE_URL}assets/templates/classic/${f}`;

// config dell'invito con una modifica al solo stile (per far vedere un'opzione)
const withDesign = (config, patch) => {
  const c = normalizeConfig(config);
  return { ...c, design: { ...c.design, ...patch } };
};

export function SealThumb({ config, shape }) {
  const d = designOf(withDesign(config, { seal: shape }));
  const p = sealProps(d, `clt-seal clt-seal--${d.seal}`);
  return <span className={p.className} style={p.style} />;
}

export function EnvelopeThumb({ config, opening }) {
  const d = { ...designOf(withDesign(config, { opening })), envTint: NATIVE_PINK_OPENING.has(opening) ? null : PINK };
  const body = tintProps("", d.envTint, "cl-body");
  const seal = sealProps(d, `clt-seal clt-seal--${d.seal} clt-seal--mini`);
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
