import { useEffect, useMemo, useRef, useState } from "react";
import { RsvpPage } from "../../rsvp/index.js";
import {
  TEXTS, normalizeConfig, coupleTitle, initialsOf, romeDate, formatDate, rsvpFields, assetUrl,
  readableAccent, sealScale, DEFAULT_ACCENT, isHex, MAX_DRESS_COLORS, lightBackground, customOpening, customOn, effectiveGarland, blankCard,
} from "./defaults.js";
import { garlandFile } from "./garlands.js";
import { fontOf, textScale } from "./fonts.js";
import { trackOf } from "./music.js";
import { mapMode, wantedMaps, placeCoords, projectPoint, pointsInside, directionLinks, formatKm, roundMinutes } from "./maps.js";
import "./classic.css";

/**
 * Template "classic": l'RSVP standard The Sisi Lab, costruito interamente dai dati salvati nell'Admin.
 *
 *   <ClassicInvitation slug="sofia-giulio" config={...} />            invito pubblico
 *   <ClassicInvitation config={bozza} preview />                      anteprima nell'Admin (nessun invio)
 *   <ClassicInvitation config={bozza} preview previewIntro />         anteprima con l'apertura della busta
 *
 * Le sezioni sono componenti separati ed esportati: il futuro sito a più pagine li riusa uno per pagina.
 */
// URL assoluto: queste immagini finiscono in variabili CSS (url() dentro --img…), che altrimenti il browser risolverebbe
// rispetto al file .css e non alla pagina (nel pacchetto per un dominio esterno la base è relativa, "./")
const A = (f) => new URL(`${import.meta.env.BASE_URL}assets/templates/classic/${f}`, document.baseURI).href;

/**
 * Stile del biglietto calcolato dal config: forme scelte e colori di ogni elemento.
 * Un colore vuoto segue il colore della pagina (come prima); col ciliegia e senza colori resta l'originale.
 */
export function designOf(c) {
  const d = c.design || {};
  const accent = readableAccent(c.accent).color;
  const tinted = accent !== DEFAULT_ACCENT.toLowerCase();
  const paper = (x) => (isHex(x) ? { color: x, op: 0.85 } : tinted ? { color: `color-mix(in srgb, ${accent} 62%, #8c8c8c)`, op: 0.72 } : null);
  return {
    accent, tinted,
    // "custom" vale solo con l'immagine caricata: senza, resta la tonda (mai una ceralacca vuota)
    seal: d.seal === "custom" ? (d.seal_image && customOn(c) ? "custom" : "round") : SEAL_FILE[d.seal] ? d.seal : "round",
    sealImage: d.seal_image || "",
    sealCustomInitials: !!d.seal_custom_initials,
    sealTextColor: isHex(d.seal_text_color) ? d.seal_text_color : "",
    sealFont: fontOf(d.seal_font) ? d.seal_font : "garamond",
    sealScale: d.seal_size === "" || d.seal_size == null ? 1 : sealScale(d.seal_size),
    text: textVars(d),
    musicIcon: ["bars", "vinyl", "wave", "rings"].includes(d.music_icon) ? d.music_icon : "note",
    opening: ["doors", "lace", "coast", "coast-doors", "lace-doors", "single"].includes(d.opening) ? d.opening : "flaps",
    card: d.card in CARD_FILE ? d.card : "oval",
    garland: effectiveGarland(c),          // "custom" solo col flag "Su misura" acceso e l'immagine caricata
    garlandImage: d.garland_image || "",
    garlandRecolor: !!d.garland_recolor,
    sealTint: isHex(d.seal_color) ? { color: d.seal_color, op: 1 } : tinted ? { color: accent, op: 1 } : null,
    envTint: paper(d.envelope_color),
    cardTint: paper(d.card_color),
    garlandColor: isHex(d.garland_color) ? d.garland_color : accent,
    bg: lightBackground(d.background_color).color,
    custom: customOpening(c),   // .active = busta e lembi caricati da The Sisi Lab al posto dell'apertura scelta sopra
  };
}

/** Font e dimensioni scelti per nomi, titoli e iniziali. Senza scelte non scrive nulla: valgono i valori di classic.css. */
export function textVars(d) {
  const v = {};
  for (const k of ["names", "titles"]) {
    const f = fontOf(d[`${k}_font`]);
    if (f) { v[`--cl-${k}-font`] = f.family; v[`--cl-${k}-style`] = f.italic ? "italic" : "normal"; }
    const s = textScale(d[`${k}_size`]) * ((k === "names" && f?.names) || 1);
    if (s !== 1) v[`--cl-${k}-scale`] = +s.toFixed(3);
    if (k === "names" && f?.line) v["--cl-names-line"] = f.line;
  }
  if (textScale(d.seal_text_size) !== 1) v["--seal-text-scale"] = textScale(d.seal_text_size);
  return v;
}

/** Font delle iniziali sulla ceralacca (vale anche per le miniature dell'Admin). */
export function sealFontVars(id) {
  const f = fontOf(id) || fontOf("garamond");
  return { "--seal-font": f.family, "--seal-font-style": f.italic ? "italic" : "normal", "--seal-fs": `${f.seal}cqw` };
}

/** className + style per un'immagine ricolorabile (sovrapposizione colore mascherata sull'immagine). */
export function tintProps(file, tint, extraClass = "", maskFile = "") {
  return {
    className: `cl-tint ${tint ? "is-tinted" : ""} ${extraClass}`,
    style: {
      ...(file ? { "--img": `url("${A(file)}")` } : {}),
      ...(maskFile ? { "--tint-mask": `url("${A(maskFile)}")` } : {}),
      ...(tint ? { "--tint-color": tint.color, "--tint-opacity": tint.op } : {}),
    },
  };
}

export const SEAL_FILE = { round: "seal-blank.webp", oval: "seal-oval.webp", pearl: "seal-pearl.webp", square: "seal-square.webp" };
// zone da NON colorare (es. la perla) e riflessi da sovrapporre dopo il colore
export const SEAL_MASK = { pearl: "seal-pearl-mask.webp" };
export const SEAL_GLOSS = { oval: "seal-oval-gloss.webp", pearl: "seal-pearl-gloss.webp" };
// tonda e quadrata nascono scure (ciliegia): con un colore scelto usano una versione chiara + riflessi,
// colorata per moltiplicazione come l'ovale, così ogni tinta resta piena e luminosa
export const SEAL_LIGHT = { round: "seal-round-light.webp", square: "seal-square-light.webp" };
export const SEAL_LIGHT_GLOSS = { round: "seal-round-gloss.webp", square: "seal-square-gloss.webp" };
export const SEAL_HAS_INITIALS = { round: true, oval: true, square: true, pearl: false };
export const CARD_FILE = {
  oval: "card-blank.webp", square: "card-square.webp", floral: "card-floral.webp",
  lace: "card-lace.webp", "lace-arch": "card-lace-arch.webp", none: "",
};

/** Ceralacca: className + style (colore, maschera, riflessi). */
/** La ceralacca scelta ha le iniziali scritte sopra? */
export const sealHasInitials = (d) => (d.seal === "custom" ? d.sealCustomInitials : SEAL_HAS_INITIALS[d.seal]);

export function sealProps(d, extraClass) {
  if (d.seal === "custom") {
    // immagine caricata: si usa così com'è (niente colore sovrapposto), le iniziali solo se richieste
    return {
      className: `cl-tint ${extraClass} cl-seal--custom`,
      style: { "--img": `url("${assetUrl(d.sealImage)}")`, ...(d.sealTextColor ? { "--seal-text": d.sealTextColor } : {}) },
    };
  }
  const light = d.sealTint && SEAL_LIGHT[d.seal];
  const p = tintProps(light || SEAL_FILE[d.seal], d.sealTint, `${extraClass} ${light ? "is-light" : ""}`, SEAL_MASK[d.seal]);
  const gloss = light ? SEAL_LIGHT_GLOSS[d.seal] : SEAL_GLOSS[d.seal];
  if (gloss) p.style["--seal-gloss"] = `url("${A(gloss)}")`;
  if (d.sealTint) p.style["--cl-wax"] = `color-mix(in srgb, ${d.sealTint.color} 70%, #000)`;
  return p;
}

export default function ClassicInvitation({ slug, config, preview = false, previewIntro = false }) {
  const c = useMemo(() => normalizeConfig(config), [config]);
  const t = TEXTS[c.lang] || TEXTS.it;
  const [introOpen, setIntroOpen] = useState(!c.intro.enabled || (preview && !previewIntro) || reducedMotion());
  const musicIcon = designOf(c).musicIcon;
  // busta a un lembo: finita l'apertura, il resto dell'invito sale da sotto ("wait" = nascosto in basso, "go" = sale)
  const single = isSingle(designOf(c));
  const [rise, setRise] = useState(() => (single && !introOpen ? "wait" : ""));
  const music = useMusic(c.intro.music && !preview, musicIcon !== "note", trackOf(c.intro.track).file);

  useEffect(() => {
    if (preview) return;
    const title = coupleTitle(c);
    if (title) document.title = title;
    document.documentElement.lang = c.lang;
    setFavicon(assetUrl(c.favicon));
  }, [c, preview]);

  // il colore scelto colora tutta la pagina (busta, sigillo, biglietto, fasce, testi); col ciliegia resta l'originale
  const d = designOf(c);
  const style = {
    ...d.text,
    "--cl-accent": d.accent, "--cl-img-paper": `url("${A("paper.jpg")}")`, "--seal-gloss": `url("${A("seal-oval-gloss.webp")}")`,
    ...(d.bg ? { "--cl-bg": d.bg, "--cl-img-paper-gray": `url("${A("paper-gray.jpg")}")` } : {}),
  };

  return (
    <div className={`cl ${d.tinted ? "cl--tinted" : ""} ${d.bg ? "cl--bg" : ""} ${preview ? "cl--preview" : ""}`} style={style}>
      {!introOpen && <Intro c={c} t={t} onOpen={() => music.start()} onFinish={() => rise && setRise("go")} onDone={() => setIntroOpen(true)} />}
      {introOpen && c.intro.music && (music.available || (preview && musicIcon !== "note")) && (musicIcon === "note"
        ? <MusicButton music={music} t={t} />
        : <MusicIcon kind={musicIcon} music={preview ? FAKE_MUSIC : music} t={t} initials={initialsOf(c)} />)}

      <RsvpPage
        event={preview ? undefined : slug}
        lang={c.lang}
        className={`cl-sheet ${rise ? `cl-sheet--rise cl-sheet--rise-${rise}` : ""}`}
        hero={<Cover c={c} t={t} />}
        before={<>
          {c.countdown.enabled && <Countdown c={c} t={t} />}
          {c.schedule.enabled && <Schedule c={c} t={t} />}
          {c.places.enabled && <Places c={c} t={t} />}
          {c.venue_image.enabled && c.venue_image.image && <VenueImage c={c} />}
          {c.dress.enabled && <Dress c={c} t={t} />}
          {c.info.enabled && <Info c={c} t={t} />}
        </>}
        title={<h2 className="cl-title cl-title--rsvp">Rsvp</h2>}
        after={<Closing c={c} t={t} />}
        formProps={{ fields: rsvpFields(c, t), idPrefix: preview ? "pv" : "rsvp" }}
      />
    </div>
  );
}

/** Logo degli sposi nella scheda del browser. Sul nostro dominio lo scrive già il Worker nell'HTML; qui serve al dominio esterno. */
export function setFavicon(href) {
  if (!href) return;
  document.querySelectorAll('link[rel="icon"]').forEach((l) => l.remove());
  document.head.append(Object.assign(document.createElement("link"), { rel: "icon", type: "image/png", href }));
}

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- biglietto (copertina) ---------- */

export function Card({ c, t, cardTint }) {
  const own = customOn(c) && c.design?.card === "custom" ? c.design.card_image : "";   // bigliettino su misura
  const img = assetUrl(own || c.cover.image);
  const label = `${coupleTitle(c)}${c.date ? ", " + formatDate(c.date, c.lang, { dateStyle: "long" }) : ""}`;
  if (img) return <img className="cl-card cl-card--img" src={img} alt={label} />;
  const time = formatDate(c.date, c.lang, { hour: "2-digit", minute: "2-digit" });
  const d = designOf(c);
  const gFile = garlandFile(d.garland);   // ghirlanda della collezione: maschera col colore della ghirlanda
  const ownG = d.garland === "custom";   // ghirlanda caricata: immagine (com'è, o colorata con una maschera)
  const tint = cardTint !== undefined ? cardTint : d.cardTint;   // le miniature dell'Admin forzano il rosa
  const blank = blankCard(c);   // "Senza bigliettino" + ghirlanda: cartoncino rettangolare liscio
  const tp = tintProps(CARD_FILE[d.card], CARD_FILE[d.card] ? tint : null, `cl-card cl-card--${d.card} ${gFile || ownG ? "cl-card--garland" : ""} ${blank ? "cl-card--blank" : ""}`);
  if (blank) {
    tp.style["--img"] = `url("${A("paper-gray.jpg")}")`;
    if (isHex(c.design.card_color)) tp.style["--cl-blank"] = lightBackground(c.design.card_color).color;
  }
  return (
    <div className={tp.className} role="img" aria-label={label} style={{ ...tp.style, "--cl-garland": d.garlandColor }}>
      {gFile && <div className="cl-garland cl-garland--img is-recolor" aria-hidden="true" style={{ "--g-img": `url("${A(gFile)}")` }} />}
      {ownG && <div className={`cl-garland cl-garland--img ${d.garlandRecolor ? "is-recolor" : ""}`} aria-hidden="true"
        style={{ "--g-img": `url("${assetUrl(d.garlandImage)}")` }} />}
      <div className="cl-card-in">
        <p className="cl-card-names">
          <span>{c.couple.name1 || "Nome"}</span>
          <span className="cl-card-amp">{t.and}</span>
          <span>{c.couple.name2 || "Nome"}</span>
        </p>
        <p className="cl-card-line">{c.cover.invite_line || t.invite_line}</p>
        {c.date && <p className="cl-card-date">{formatDate(c.date, c.lang, { day: "numeric", month: "long", year: "numeric" })}</p>}
        {time && <p className="cl-card-time">{time}</p>}
        {c.venue_short && <p className="cl-card-venue">{c.venue_short}</p>}
      </div>
    </div>
  );
}

export function Cover({ c, t }) {
  return (
    <header className="cl-hero">
      <Card c={c} t={t} />
      <a className="cl-cta" href="#rsvp">{t.cta}</a>
      <CalendarLink c={c} t={t} />
    </header>
  );
}

/* ---------- intro: busta che si apre al tocco del sigillo ---------- */

/** Apertura a un lembo (pronta o su misura)? */
const isSingle = (d) => (d.custom.active ? d.custom.structure === "single" : d.opening === "single");

export function Intro({ c, t, onOpen, onFinish, onDone }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const finish = () => { if (done) return; setDone(true); onFinish?.(); setTimeout(onDone, 900); };
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(finish, 3800);
    return () => clearTimeout(id);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = designOf(c);
  const cu = d.custom.active ? d.custom : null;
  const seal = sealProps(d, `cl-seal cl-seal--${d.seal} cl-seal-font--${d.sealFont}`);
  Object.assign(seal.style, sealFontVars(d.sealFont));
  const body = tintProps("", d.envTint, "cl-body");
  const tap = cu && !cu.seal;     // busta su misura con il sigillo già disegnato: si tocca la busta
  const single = isSingle(d);
  // le buste ad ante (Costiera e Pizzo) usano tutte le regole delle "Due ante" (misura della ceralacca, scritta)
  const doorsLike = !cu && DOOR_FILES[d.opening] && d.opening !== "doors";
  const kind = (cu ? `custom cl-intro--cu-${cu.structure} cl-intro--cu-${cu.order}` : d.opening) + (single ? " cl-intro--single" : "") + (doorsLike ? " cl-intro--doors" : "");
  const ref = useRef(null);
  const go = () => {
    // a un lembo il bigliettino deve atterrare proprio su quello della copertina (che sta sotto, già pronto)
    const root = ref.current;
    const hero = root?.parentElement?.querySelector(".cl-hero .cl-card");
    const card = root?.querySelector(".cl-sg-card");
    if (single && hero && card?.offsetWidth) {
      const h = hero.getBoundingClientRect(), r = root.getBoundingClientRect();
      root.style.setProperty("--sg-scale", (h.width / card.offsetWidth).toFixed(4));
      root.style.setProperty("--sg-land", `${Math.round(h.top + h.height / 2 - (r.top + r.height / 2))}px`);
    }
    onOpen(); setOpen(true);
  };
  return (
    <div ref={ref} className={`cl-intro cl-intro--${kind} ${open ? "open" : ""} ${done ? "done" : ""}`} style={{ "--seal-scale": d.sealScale }}>
      <div className="cl-stage" aria-hidden="true"><div className="cl-env">
        {single
          ? <SingleEnvelope d={d} cu={cu} card={<Card c={c} t={t} />} />
          : <>
            <div className="cl-icard"><Card c={c} t={t} /></div>
            {cu ? <CustomEnvelope cu={cu} /> : <><div {...body} /><Envelope d={d} /></>}
          </>}
      </div></div>
      {tap
        ? <button className="cl-tap" type="button" aria-label={t.open_aria} onClick={go} />
        : <button className={seal.className} style={seal.style} type="button" aria-label={t.open_aria} onClick={go}>
            {sealHasInitials(d) && <span aria-hidden="true">{initialsOf(c)}</span>}
          </button>}
      <p className={`cl-hint ${tap ? "cl-hint--tap" : ""}`} aria-hidden="true">{tap ? t.open_tap : t.open}</p>
      <button className="cl-skip" type="button" onClick={finish}>{t.skip}</button>
    </div>
  );
}

/** Lembi della busta: 4 triangolari oppure 2 ante rettangolari. */
/** Buste ad ante: immagini delle due ante e classe dello stile (Costiera: incavo per la ceralacca; Pizzo: il pizzo si incastra al centro). */
const DOOR_FILES = {
  doors: ["door-l.webp", "door-r.webp", ""],
  "coast-doors": ["coast-door-l.webp", "coast-door-r.webp", "cd"],
  "lace-doors": ["lace-door-l.webp", "lace-door-r.webp", "ld"],
};

export function Envelope({ d }) {
  const doors = DOOR_FILES[d.opening];
  const parts = doors
    ? [[doors[0], `cl-door l ${doors[2]}`], [doors[1], `cl-door r ${doors[2]}`]]
    : d.opening === "lace"
      // busta avorio: prima i lembi laterali, poi quello in basso, sopra tutti quello col pizzo
      ? ["l", "r", "bot", "top"].map((k) => [`lace-${k}.webp`, `cl-p lace ${k}`])
      : d.opening === "coast"
        // busta azzurra in rilievo (limoni, borgo, barca, conchiglie): una sola immagine, ritagliata nei 4 lembi in classic.css
        ? ["top", "bot", "l", "r"].map((k) => ["coast-env.webp", `cl-p coast ${k}`])
      : ["top", "bot", "l", "r"].map((k) => [`${k}.webp`, `cl-p ${k}`]);
  return parts.map(([file, cls]) => { const p = tintProps(file, d.envTint, cls); return <div key={cls} className={p.className} style={p.style} />; });
}

/**
 * Busta su misura: le immagini caricate dall'Admin, tutte sulla stessa tavola (stesse misure, sfondo trasparente),
 * sovrapposte a tutto schermo. Ogni lembo ruota attorno al bordo della busta a cui è attaccato.
 * Ordine nel DOM = ordine di sovrapposizione: l'interno sotto, poi il bigliettino (in .cl-icard), poi i lembi.
 */
export function CustomEnvelope({ cu }) {
  const bg = (u) => (u ? { backgroundImage: `url("${assetUrl(u)}")` } : undefined);
  const order = cu.structure === "doors" ? ["l", "r"] : cu.order === "top" ? ["l", "r", "bot", "top"] : ["top", "bot", "l", "r"];
  return <>
    <div className={`cl-cu-body ${cu.envelope ? "" : "is-empty"}`} style={bg(cu.envelope)} />
    {order.map((k) => <div key={k} className={`cl-cu cl-cu--${k}`} style={bg(cu.layers[k])} />)}
  </>;
}

/**
 * Busta a un lembo: busta orizzontale classica vista dal retro, col bigliettino coricato dentro.
 * Strati: fondo (interno) → bigliettino → tasca (davanti al bigliettino) → lembo.
 * Al tocco il lembo si alza ruotando sul bordo in alto (davanti si vede la fodera), il bigliettino sale fuori
 * dalla tasca, ruota in verticale e arriva al centro, grande; la busta scivola via.
 * Pronta: carta disegnata in CSS (colore della busta o tinta della pagina). Su misura: immagini caricate, stessa tavola.
 */
export function SingleEnvelope({ d, cu, card }) {
  const img = (u) => (u ? { backgroundImage: `url("${assetUrl(u)}")` } : undefined);
  if (cu) {
    const L = cu.layers;
    return (
      <div className="cl-sg cl-sg--custom">
        <div className={`cl-sg-back ${cu.envelope ? "" : "is-empty"}`} style={img(cu.envelope)} />
        {card && <div className="cl-sg-card">{card}</div>}
        <div className="cl-sg-pocket" style={img(L.pocket)} />
        <div className="cl-sg-flap">
          <div className="cl-sg-face" style={img(L.flap)} />
          <div className={`cl-sg-face cl-sg-face--in ${L.flap_in ? "" : "is-same"}`}
            style={{ ...img(L.flap_in || L.flap), "--sg-flap": `url("${assetUrl(L.flap)}")` }} />
        </div>
      </div>
    );
  }
  const style = d.envTint ? { "--sg-paper": `color-mix(in srgb, ${d.envTint.color} 50%, #f6efe8)` } : undefined;
  return (
    <div className="cl-sg" style={style}>
      <div className="cl-sg-back" />
      {card && <div className="cl-sg-card">{card}</div>}
      <div className="cl-sg-pocket"><i className="l"><b /></i><i className="r"><b /></i><i className="b"><b /></i></div>
      <div className="cl-sg-flap"><div className="cl-sg-face" /><div className="cl-sg-face cl-sg-face--in" /></div>
    </div>
  );
}

/* ---------- musica di sottofondo (parte solo dopo il tocco del sigillo) ---------- */

/**
 * analyse = true: la musica passa da un AnalyserNode (Web Audio) e le icone animate leggono il volume vero.
 * Il contesto audio nasce nel tocco del sigillo, quindi funziona anche su iPhone.
 */
export function useMusic(enabled, analyse, file) {
  const ref = useRef(null);
  const graph = useRef(null);
  const [on, setOn] = useState(false);
  const [available, setAvailable] = useState(false);
  useEffect(() => () => { ref.current?.pause(); graph.current?.ctx.close?.().catch?.(() => {}); }, []);
  const resume = () => graph.current?.ctx.state === "suspended" && graph.current.ctx.resume().catch(() => {});
  return {
    available, on,
    start() {
      if (!enabled || ref.current) return;
      const a = new Audio(`${import.meta.env.BASE_URL}audio/${file}`);
      a.loop = true; a.volume = 0.35; ref.current = a;
      a.addEventListener("error", () => setAvailable(false));
      if (analyse) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          const ctx = new AC();
          const an = ctx.createAnalyser();
          an.fftSize = 256; an.smoothingTimeConstant = 0.82;
          ctx.createMediaElementSource(a).connect(an);
          an.connect(ctx.destination);
          graph.current = { ctx, an, buf: new Uint8Array(an.frequencyBinCount) };
          resume();
        } catch { graph.current = null; }   // senza Web Audio: l'icona si muove lo stesso, a tempo
      }
      a.play().then(() => { setOn(true); setAvailable(true); }).catch(() => setAvailable(true));
    },
    toggle() {
      const a = ref.current; if (!a) return;
      resume();
      if (a.paused) a.play().then(() => setOn(true)).catch(() => {}); else { a.pause(); setOn(false); }
    },
    /** n livelli 0..1 (dai bassi agli acuti) */
    levels(n, time) {
      const g = graph.current;
      if (!g) return fakeLevels(n, time);
      g.an.getByteFrequencyData(g.buf);
      const lo = 1, hi = 72, out = [];
      for (let i = 0; i < n; i++) {
        const a = Math.round(lo + (hi - lo) * Math.pow(i / n, 1.6)), b = Math.max(a + 1, Math.round(lo + (hi - lo) * Math.pow((i + 1) / n, 1.6)));
        let s = 0; for (let k = a; k < b; k++) s += g.buf[k];
        out.push(Math.min(1, (s / (b - a) / 255) * (1.15 + i * 0.25)));
      }
      return out;
    },
  };
}

// movimento "finto" ma musicale: anteprima nell'Admin e browser senza Web Audio
function fakeLevels(n, t) {
  const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.1)), 6);
  return Array.from({ length: n }, (_, i) =>
    Math.min(1, 0.32 + 0.22 * Math.sin(t * (2.1 + i * 0.9) + i * 1.7) + 0.14 * Math.sin(t * (5.3 + i * 1.3) + i) + 0.3 * beat * (1 - i / (n + 1))));
}
export const FAKE_MUSIC = { on: true, toggle() {}, levels: fakeLevels };

export function MusicButton({ music, t }) {
  return (
    <button className="cl-music" type="button" onClick={music.toggle} data-on={music.on ? "1" : "0"} aria-label={music.on ? t.music_off : t.music_on}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /><path className="slash" d="M3 3l18 18" />
      </svg>
    </button>
  );
}

/** Icona animata in basso a sinistra: si muove con la musica, al tocco pausa/riprende. */
export function MusicIcon({ kind, music, t, initials = "", thumb = false }) {
  const root = useRef(null);
  const st = useRef({ on: music.on, music });
  st.current = { on: music.on, music };
  useEffect(() => {
    const el = root.current; if (!el) return;
    const still = reducedMotion();
    let raf = 0, rot = 0, lv = [0, 0, 0, 0], last = performance.now(), ring = 0;
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const { on, music: m } = st.current;
      const target = !on ? [0, 0, 0, 0] : still ? [0.55, 0.8, 0.45, 0.65] : m.levels(4, now / 1000);
      lv = lv.map((v, i) => v + (target[i] - v) * Math.min(1, dt * (target[i] > v ? 22 : 9)));
      const vol = (lv[0] + lv[1] + lv[2] + lv[3]) / 4;
      if (kind === "bars") {
        el.querySelectorAll("rect").forEach((r, i) => {
          const h = +(3 + 15 * lv[i]).toFixed(1); r.setAttribute("y", String(+(21 - h).toFixed(1))); r.setAttribute("height", String(h));
        });
      } else if (kind === "vinyl") {
        if (on && !still) rot = (rot + dt * (200 + 140 * vol)) % 360;
        el.querySelector(".cl-mi-disc").style.transform = `rotate(${rot}deg) scale(${(1 + (still ? 0 : 0.05 * lv[0])).toFixed(3)})`;
      } else if (kind === "wave") {
        const amp = 8 * Math.min(1, vol * 2.2), ph = still ? 0 : now / 260;
        let d = "";
        for (let x = 2; x <= 30; x += 1) {
          const env = Math.sin(((x - 2) / 28) * Math.PI);
          const y = 16 + amp * env * (Math.sin(x * 0.55 + ph) * 0.75 + Math.sin(x * 1.3 - ph * 1.7) * 0.25 * (lv[2] * 1.5));
          d += `${x === 2 ? "M" : "L"}${x} ${y.toFixed(2)}`;
        }
        el.querySelector("path").setAttribute("d", d);
      } else if (kind === "rings") {
        if (on && !still) ring = (ring + dt * (0.55 + vol * 0.9)) % 1;
        el.querySelectorAll(".cl-mi-ring").forEach((c, i) => {
          const p = (ring + i * 0.5) % 1;
          c.setAttribute("r", String(10 + p * 8));
          c.setAttribute("opacity", on ? ((still ? 0.5 : (1 - p)) * (0.35 + vol)).toFixed(2) : "0");
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [kind]);

  const svg = {
    bars: <svg viewBox="0 0 32 32" aria-hidden="true">{[7, 12.5, 18, 23.5].map((x) => <rect key={x} x={x} y="18" width="2.6" height="3" rx="1.3" fill="currentColor" />)}<path d="M5 24.5h22" stroke="currentColor" strokeWidth=".8" opacity=".45" /></svg>,
    vinyl: <svg viewBox="0 0 32 32" aria-hidden="true"><g className="cl-mi-disc">
      <circle cx="16" cy="16" r="13" fill="currentColor" /><circle cx="16" cy="16" r="10.3" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth=".5" />
      <circle cx="16" cy="16" r="8.4" fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth=".5" /><path d="M8 9.5a11 11 0 0 1 6-3.6" stroke="#fff" strokeOpacity=".35" strokeWidth=".9" fill="none" strokeLinecap="round" />
      <circle cx="16" cy="16" r="5.6" fill="var(--cl-paper-tone, #f7f1e8)" /><text x="16" y="17.9" textAnchor="middle" className="cl-mi-ini" fill="currentColor">{(initials || "").slice(0, 3)}</text>
    </g></svg>,
    wave: <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M2 16H30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>,
    rings: <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <circle className="cl-mi-ring" cx="16" cy="16" r="10" strokeWidth=".8" opacity="0" /><circle className="cl-mi-ring" cx="16" cy="16" r="10" strokeWidth=".8" opacity="0" />
      <g transform="translate(5.6 5.6) scale(.87)" strokeWidth="1.7"><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /><path className="slash" d="M3 3l18 18" /></g>
    </svg>,
  }[kind];

  if (thumb) return <span ref={root} className={`cl-mi cl-mi--${kind} cl-mi--thumb`} data-on="1">{svg}</span>;
  return (
    <button ref={root} className={`cl-mi cl-mi--${kind}`} type="button" onClick={music.toggle} data-on={music.on ? "1" : "0"}
      aria-label={music.on ? t.music_off : t.music_on} aria-pressed={music.on}>
      {svg}
    </button>
  );
}

/* ---------- sezioni ---------- */

export function Countdown({ c, t }) {
  const target = romeDate(c.date);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (!target) return null;
  const diff = Math.max(0, target - now);
  const parts = [Math.floor(diff / 864e5), Math.floor((diff % 864e5) / 36e5), Math.floor((diff % 36e5) / 6e4), Math.floor((diff % 6e4) / 1e3)];
  return (
    <div className="cl-count" role="timer" aria-label={t.countdown_aria}>
      <ul>{parts.map((n, i) => <li key={i}><b>{i ? String(n).padStart(2, "0") : n}</b><span>{t.countdown[i]}</span></li>)}</ul>
    </div>
  );
}

export function Schedule({ c, t }) {
  const items = c.schedule.items.filter((x) => x.time || x.title);
  if (!items.length) return null;
  return (
    <section className="cl-section" aria-labelledby="cl-schedule">
      <h2 id="cl-schedule" className="cl-title">{c.schedule.title || t.schedule}</h2>
      <ol className="cl-timeline">
        {items.map((x, i) => (
          <li key={i}><span className="cl-tl-time">{x.time}</span><span className="cl-tl-title">{x.title}</span></li>
        ))}
      </ol>
    </section>
  );
}

export function Places({ c, t }) {
  const items = c.places.items.filter((p) => p.name || p.address);
  if (!items.length) return null;
  const mode = mapMode(c);
  // un'immagine già creata resta visibile finché i luoghi ci stanno dentro (anche se va rigenerata): l'invito online non perde la mappa
  const maps = wantedMaps(c).filter((m) => m.image?.url && pointsInside(m.points, m.image));
  const combined = mode === "combined" ? maps[0] : null;
  const located = c.places.items.filter((p) => (p.name || p.address) && placeCoords(p));   // stesso ordine dei punti della mappa
  const numbered = !!combined && combined.points.length > 1;   // più luoghi sulla stessa mappa: 1, 2, 3…
  const tag = (p) => p.label || p.name || p.address;
  return (
    <section className="cl-section" aria-labelledby="cl-places">
      <h2 id="cl-places" className="cl-title">{c.places.title || t.places}</h2>
      {combined && <PlacesMap map={combined.image} points={combined.points} route={combined.route?.coords}
        pins={numbered ? located.map((_, i) => String(i + 1)) : [initialsOf(c)]}
        tags={numbered ? located.map(tag) : [located[0]?.name || tag(located[0] || {})]}
        alt={`${t.map_title}: ${items.map((p) => p.name || p.address).join(", ")}`}
        legs={combined.route?.legs?.map((l, i) => located[i + 1] && Number.isFinite(l.distance) && Number.isFinite(l.duration)
          ? t.route_leg(tag(located[i]), tag(located[i + 1]), formatKm(l.distance, c.lang), roundMinutes(l.duration)) : null).filter(Boolean)} />}
      <div className="cl-places">
        {c.places.items.map((p, i) => {
          if (!p.name && !p.address) return null;
          const own = mode === "separate" ? maps.find((m) => m.path === `places.items.${i}.map_image`) : null;
          const n = numbered ? located.indexOf(p) : -1;
          return (
            <article key={i} className="cl-place">
              {own && <PlacesMap map={own.image} points={own.points} pins={[initialsOf(c)]} tags={[p.name || p.address]} alt={`${t.map_title}: ${p.name || p.address}`} small />}
              {p.label && <h3>{n >= 0 && <span className="cl-pin-no" aria-hidden="true">{n + 1}</span>}{p.label}</h3>}
              {p.time && <p className="cl-place-time">{p.time}</p>}
              <p><strong>{p.name}</strong>{p.address && <><br />{p.address}</>}</p>
              <Directions p={p} t={t} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Immagine della mappa (generata una volta dall'Admin) con segnaposti ed etichette disegnati sopra.
 * Nessun iframe: non blocca lo scroll. L'etichetta va a sinistra del segnaposto se il luogo è vicino al bordo destro.
 */
function PlacesMap({ map, points, route, pins, tags, legs, alt, small }) {
  const px = ([lng, lat]) => { const { left, top } = projectPoint({ lat, lng }, map); return `${(left * map.w / 100).toFixed(1)},${(top * map.h / 100).toFixed(1)}`; };
  return (
    <figure className={`cl-map${small ? " cl-map--small" : ""}`}>
      <div className="cl-map-frame" style={{ aspectRatio: `${map.w} / ${map.h}` }}>
        <img src={assetUrl(map.url)} alt={alt} loading="lazy" decoding="async" width={map.w} height={map.h} />
        {route?.length > 1 && (
          <svg className="cl-route" viewBox={`0 0 ${map.w} ${map.h}`} preserveAspectRatio="none" aria-hidden="true">
            <polyline className="cl-route-halo" points={route.map(px).join(" ")} />
            <polyline className="cl-route-line" points={route.map(px).join(" ")} />
          </svg>
        )}
        {points.map((pt, i) => {
          const { left, top } = projectPoint(pt, map);
          const label = pins[i] ?? pins[0] ?? "";
          return (
            <div key={i} className={`cl-pin-at${left > 58 ? " is-left" : ""}`} style={{ left: `${left}%`, top: `${top}%` }} aria-hidden="true">
              <svg className="cl-pin" viewBox="0 0 40 52">
                <path d="M20 51C20 51 3 31.5 3 19.5a17 17 0 0 1 34 0C37 31.5 20 51 20 51Z" />
                <text x="20" y="25" className={/^\d+$/.test(label) ? "is-num" : ""}>{label}</text>
              </svg>
              {tags?.[i] && <span className="cl-pin-tag">{tags[i]}</span>}
            </div>
          );
        })}
      </div>
      {legs?.length > 0 && <ul className="cl-route-info">{legs.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      <figcaption className="cl-map-credit">© Mapbox © OpenStreetMap</figcaption>
    </figure>
  );
}

/** Pulsanti per aprire il navigatore: Google Maps, Apple Maps, Waze. */
function Directions({ p, t }) {
  const links = directionLinks(p);
  if (!links.length) return null;
  const where = p.name || p.address;
  return (
    <nav className="cl-dir" aria-label={`${t.directions_to} ${where}`}>
      {links.map(([name, href], i) => (
        <a key={name} className={`cl-dir-btn${i === 0 ? " is-main" : ""}`} href={href} target="_blank" rel="noreferrer">{name}</a>
      ))}
    </nav>
  );
}

export function VenueImage({ c }) {
  return (
    <section className="cl-section cl-section--pic">
      <img className="cl-pic" src={assetUrl(c.venue_image.image)} alt={c.venue_image.alt || ""} loading="lazy" />
    </section>
  );
}

export function Dress({ c, t }) {
  const img = assetUrl(c.dress.image);
  const colors = (Array.isArray(c.dress.colors) ? c.dress.colors : []).filter(isHex).slice(0, MAX_DRESS_COLORS);
  if (!c.dress.text && !img && !colors.length) return null;
  return (
    <section className="cl-section" aria-labelledby="cl-dress">
      <h2 id="cl-dress" className="cl-title cl-title--deco">{c.dress.title || t.dress}</h2>
      {c.dress.text && <p className="cl-lead">{c.dress.text}</p>}
      {colors.length > 0 && <div className="cl-swatches" aria-hidden="true">{colors.map((x, i) => <i key={i} style={{ background: x }} />)}</div>}
      {img && <img className="cl-pic" src={img} alt="" loading="lazy" />}
    </section>
  );
}

export function Info({ c, t }) {
  const items = c.info.items.filter((x) => x.title || x.text);
  if (!items.length) return null;
  return (
    <section className="cl-section" aria-labelledby="cl-info">
      <h2 id="cl-info" className="cl-title">{c.info.title || t.info}</h2>
      <div className="cl-info">
        {items.map((x, i) => (
          <article key={i}>{x.title && <h3>{x.title}</h3>}{x.text && <p>{x.text}</p>}</article>
        ))}
      </div>
    </section>
  );
}

export function Closing({ c, t }) {
  return (
    <footer className="cl-closing">
      <p className="cl-closing-text">{c.closing.text || t.closing}</p>
      <p className="cl-closing-names">{coupleTitle(c)}</p>
      <p className="cl-credit">The Sisi Lab</p>
    </footer>
  );
}

/* ---------- aggiungi al calendario (.ics generato nel browser) ---------- */

export function CalendarLink({ c, t }) {
  const start = romeDate(c.date);
  if (!start) return null;
  const end = new Date(start.getTime() + 8 * 3600e3);
  const f = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s) => String(s || "").replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const place = c.places.items.find((p) => p.name || p.address) || {};
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Sisi Lab//Invito//IT", "BEGIN:VEVENT",
    `UID:${f(start)}-${(c.couple.name1 || "").toLowerCase()}@thesisilab.com`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `SUMMARY:${esc(coupleTitle(c))}`,
    `LOCATION:${esc([place.name, place.address].filter(Boolean).join(", "))}`, "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return (
    <a className="cl-cal" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`} download="invito.ics">{t.calendar}</a>
  );
}
