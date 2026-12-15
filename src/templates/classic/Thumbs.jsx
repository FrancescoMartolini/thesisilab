import { Card, Envelope, tintProps, designOf, SEAL_FILE } from "./ClassicInvitation.jsx";
import { normalizeConfig, lightBackground, isHex } from "./defaults.js";

/**
 * Miniature per l'Admin: le stesse immagini e lo stesso codice dell'invito, in piccolo,
 * così ogni opzione mostra esattamente come verrà (forma + colore).
 */
const A = (f) => `${import.meta.env.BASE_URL}assets/templates/classic/${f}`;

// config dell'invito con una modifica al solo stile (per far vedere un'opzione)
const withDesign = (config, patch) => {
  const c = normalizeConfig(config);
  return { ...c, design: { ...c.design, ...patch } };
};

export function SealThumb({ config, shape }) {
  const d = designOf(withDesign(config, { seal: shape }));
  const p = tintProps(SEAL_FILE[d.seal], d.sealTint, `clt-seal clt-seal--${d.seal}`);
  return <span className={p.className} style={{ ...p.style, "--seal-gloss": `url("${A("seal-oval-gloss.webp")}")` }} />;
}

export function EnvelopeThumb({ config, opening }) {
  const d = designOf(withDesign(config, { opening }));
  const body = tintProps("", d.envTint, "cl-body");
  const seal = tintProps(SEAL_FILE[d.seal], d.sealTint, `clt-seal clt-seal--${d.seal} clt-seal--mini`);
  seal.style["--seal-gloss"] = `url("${A("seal-oval-gloss.webp")}")`;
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
  return <span className="clt-card" style={{ "--cl-accent": designOf(c).accent }}><Card c={{ ...c, cover: { ...c.cover, image: "" } }} t={{ and: "&", invite_line: "" }} /></span>;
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
