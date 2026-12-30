import { useEffect, useMemo, useRef, useState } from "react";
import RsvpForm from "../../rsvp/RsvpForm.jsx";
import { mergeMessages, fill } from "../../rsvp/messages.js";
import {
  Intro, Countdown, Closing, Places, CalendarLink, MusicButton, MusicIcon, FAKE_MUSIC, useMusic, designOf, setFavicon, reducedMotion,
} from "../classic/ClassicInvitation.jsx";
import { TEXTS, normalizeConfig, coupleTitle, initialsOf, formatDate, rsvpFields, assetUrl, safeUrl } from "../classic/defaults.js";
import { garlandFile } from "../classic/garlands.js";
import { directionLinks } from "../classic/maps.js";
import { trackOf } from "../classic/music.js";
import { SITE_TEXTS, normalizeSite, pageColor, siteImage, siteMenu } from "./model.js";
import "../../rsvp/rsvp.css";
import "./site.css";

/**
 * Formato "Sito a più pagine": busta, home (nomi e conto alla rovescia), le pagine create nell'Admin, RSVP.
 *
 *   <SiteInvitation slug="sofia-giulio" config={...} info={{ deadline, open }} />   sito pubblico
 *   <SiteInvitation config={bozza} preview goto={{ id, n }} />                      anteprima nell'Admin
 *
 * Ogni pagina ha il suo indirizzo (#programma): funziona uguale su <slug>.thesisilab.com, /i/<slug> e sui domini esterni,
 * e il tasto Indietro torna alla pagina di prima. Chi apre il link di una pagina interna salta la busta.
 */
const A = (f) => new URL(`${import.meta.env.BASE_URL}assets/templates/classic/${f}`, document.baseURI).href;

export default function SiteInvitation({ slug, config, info, preview = false, previewIntro = false, goto }) {
  const c = useMemo(() => normalizeConfig(config), [config]);
  const site = useMemo(() => normalizeSite(c.site, c.lang), [c]);
  const tc = TEXTS[c.lang] || TEXTS.it, t = SITE_TEXTS[c.lang] || SITE_TEXTS.it;
  const menu = useMemo(() => siteMenu(site, t), [site, t]);
  const last = useRef(menu); last.current = menu;
  const fromHash = () => (preview ? null : last.current.find((m) => m.key === location.hash.slice(1)));

  const [cur, setCur] = useState(() => fromHash()?.id || "home");
  const [introOpen, setIntroOpen] = useState(() => !c.intro.enabled || (preview && !previewIntro) || reducedMotion() || (fromHash()?.id ?? "home") !== "home");
  const [open, setOpen] = useState(false);        // menu a tutto schermo (telefono)
  const [rsvpSeen, setRsvpSeen] = useState(false);
  const d = designOf(c);
  const music = useMusic(c.intro.music && !preview, d.musicIcon !== "note", trackOf(c.intro.track).file);

  const at = Math.max(0, menu.findIndex((m) => m.id === cur)), here = menu[at];
  const page = site.pages.find((p) => p.id === here.id), next = menu[at + 1];

  const show = (id) => {
    setOpen(false); setCur(id); scrollTo(0, 0);
    // chi usa la tastiera o un lettore di schermo riparte dal titolo della nuova pagina
    requestAnimationFrame(() => document.querySelector(".ws-pg:not([hidden]) h1")?.focus({ preventScroll: true }));
  };
  const go = (id) => {
    const m = last.current.find((x) => x.id === id);
    if (!m) return;
    show(id);
    if (!preview && location.hash.slice(1) !== m.key) location.hash = m.key;
  };

  useEffect(() => {
    if (preview) return;
    const on = () => { const m = location.hash ? fromHash() : last.current[0]; if (m) { show(m.id); if (m.id !== "home") setIntroOpen(true); } };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, [preview]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (goto) { setIntroOpen(true); show(goto.id); } }, [goto?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (here.id === "rsvp") setRsvpSeen(true); }, [here.id]);
  useEffect(() => {
    document.documentElement.classList.toggle("ws-lock", open || !introOpen);
    return () => document.documentElement.classList.remove("ws-lock");
  }, [open, introOpen]);
  useEffect(() => {
    const on = (e) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  useEffect(() => {
    if (preview) return;
    document.title = [here.id !== "home" && here.name, coupleTitle(c)].filter(Boolean).join(" · ");
    document.documentElement.lang = c.lang;
  }, [c, here, preview]);
  useEffect(() => { if (!preview) setFavicon(assetUrl(c.favicon)); }, [c.favicon, preview]);

  const style = {
    ...d.text,
    "--cl-accent": d.accent, "--base-accent": d.accent, "--base-ink": `color-mix(in srgb, ${d.accent} 72%, #000)`,
    "--cl-img-paper": `url("${A("paper.jpg")}")`, "--cl-gray": `url("${A("paper-gray.jpg")}")`, "--seal-gloss": `url("${A("seal-oval-gloss.webp")}")`,
    "--ws-lace": `url("${A("card-lace.webp")}")`,
    ...(d.bg ? { "--cl-bg": d.bg, "--cl-img-paper-gray": `url("${A("paper-gray.jpg")}")` } : {}),
  };
  const links = menu.map((m) => <button key={m.id} type="button" aria-current={m.id === here.id ? "page" : undefined} onClick={() => go(m.id)}>{m.name}</button>);
  const ctx = { c, t, tc, preview };

  return (
    <div className={`cl ${d.tinted ? "cl--tinted" : ""} ${d.bg ? "cl--bg" : ""} ${preview ? "cl--preview" : ""}`} style={style}>
      {!introOpen && <Intro c={c} t={tc} onOpen={() => music.start()} onDone={() => setIntroOpen(true)} />}
      {introOpen && c.intro.music && (music.available || (preview && d.musicIcon !== "note")) && (d.musicIcon === "note"
        ? <MusicButton music={music} t={tc} />
        : <MusicIcon kind={d.musicIcon} music={preview ? FAKE_MUSIC : music} t={tc} initials={initialsOf(c)} />)}

      <div className="rsvp-page ws" inert={introOpen ? undefined : ""}>
        <header className="ws-top">
          <button type="button" className="ws-mono" onClick={() => go("home")} aria-label={t.home}>{[c.couple.name1, c.couple.name2].map((n) => (n || "").trim()[0]).filter(Boolean).join(` ${tc.and} `)}</button>
          <nav className="ws-row" aria-label={t.menu}>{links}</nav>
          <button type="button" className="ws-open" aria-expanded={open} onClick={() => setOpen(true)}>{t.menu}<i aria-hidden="true" /></button>
        </header>
        <main>
          {here.id === "home" && <Home home={site.home} menu={menu} go={go} {...ctx} />}
          {page && (
            <Page key={page.id + page.entrance} bg={page.bg} entrance={page.entrance} title={page.title.trim() || here.name}
              under={page.blocks.filter((b) => b.type === "anim" && FX.has(b.kind)).map((b) => <Fx key={b.id} kind={b.kind} />)}
              foot={next && <NextLink t={t} next={next} go={go} />}>
              <Blocks blocks={page.blocks} {...ctx} />
            </Page>
          )}
          {/* una volta aperta, la pagina RSVP resta montata: chi va a controllare un orario non perde quello che ha scritto */}
          {(rsvpSeen || here.id === "rsvp") && (
            <Page bg={site.rsvp_bg} hidden={here.id !== "rsvp"}>
              <Rsvp slug={preview ? undefined : slug} info={preview ? null : info} c={c} tc={tc} preview={preview} />
              <Closing c={c} t={tc} />
            </Page>
          )}
        </main>
      </div>

      {open && (
        <div className="ws-full" role="dialog" aria-modal="true" aria-label={t.menu}>
          <button type="button" className="ws-x" autoFocus onClick={() => setOpen(false)}>{t.close}</button>
          <nav>{links}</nav>
        </div>
      )}
    </div>
  );
}

/* ---------- struttura delle pagine ---------- */

/** Sfondo: carta (niente da fare), colore pieno con la texture, oppure foto (in testata). */
function background(bg) {
  const { color, dark } = bg.type === "color" ? pageColor(bg.color) : {};
  return color ? { className: `ws-tint ${dark ? "ws-dark" : ""}`, style: { "--c": color } } : { className: "", style: undefined };
}

function Page({ bg, entrance = "salita", title, under, foot, hidden, children }) {
  const b = background(bg);
  const photo = bg.type === "photo" ? siteImage(bg.image) : "";
  const h1 = title && <h1 className="ws-script ws-big ws-e" tabIndex={-1}>{title}</h1>;
  return (
    <section className={`ws-pg ${b.className} ${entrance === "ferma" ? "" : `ws-anim ws-${entrance}`}`} style={b.style} hidden={hidden}>
      {photo && <header className="ws-banner"><img src={photo} alt="" />{h1}</header>}
      {under}
      <div className="ws-wrap">{!photo && h1}{children}</div>
      {foot}
    </section>
  );
}

function NextLink({ t, next, go }) {
  return (
    <div className="ws-next">
      <button type="button" onClick={() => go(next.id)}>{t.next}<span className="ws-script">{next.id === "rsvp" ? t.confirm : next.name}</span></button>
    </div>
  );
}

function Home({ home, menu, go, c, t, tc, preview }) {
  const photo = home.bg.type === "photo" ? siteImage(home.bg.image) : "";
  const b = background(home.bg);
  const date = formatDate(c.date, c.lang, { day: "numeric", month: "long", year: "numeric" });
  const title = ghost(home.title, t.ghost.welcome, preview), text = ghost(home.text, t.ghost.text, preview);
  // il file del calendario usa il primo luogo; se non c'è, il nome scritto sul biglietto
  const cal = c.places.items.some((p) => p.name || p.address) ? c : { ...c, places: { ...c.places, items: [{ name: c.venue_short }] } };
  return (
    <div className="ws-pg ws-anim">
      <header className={`ws-hero ${b.className} ${photo ? "ws-ph ws-dark" : ""}`} style={b.style}>
        {photo && <img src={photo} alt="" />}
        <Garland id={home.garland} />
        <h1 className="ws-names ws-e" style={{ "--i": 1 }} tabIndex={-1}><span>{c.couple.name1 || "Nome"}</span> <i>{tc.and}</i> <span>{c.couple.name2 || "Nome"}</span></h1>
        {(date || c.venue_short) && <p className="ws-date ws-e" style={{ "--i": 3 }}>{date}{c.venue_short && <small>{c.venue_short}</small>}</p>}
        {c.countdown.enabled && <Countdown c={c} t={tc} />}
        <CalendarLink c={cal} t={tc} />
      </header>
      <div className="ws-wrap">
        {(title || text) && <div className="ws-lace">{title && <h2 className="ws-script ws-sub">{title}</h2>}{text && <p className="ws-txt">{text}</p>}</div>}
        {menu.length > 2 && (
          <nav className="ws-home-list" aria-label={t.pages}>
            {menu.slice(1, -1).map((m) => <button key={m.id} type="button" onClick={() => go(m.id)}><span className="ws-script">{m.name}</span><b aria-hidden="true">→</b></button>)}
          </nav>
        )}
        <button type="button" className="cl-cta ws-solid" onClick={() => go("rsvp")}>{t.cta}</button>
      </div>
    </div>
  );
}

function Rsvp({ slug, info, c, tc, preview }) {
  const m = mergeMessages(c.lang);
  const deadline = info?.deadline && fill(m.deadline, { date: new Date(info.deadline).toLocaleDateString(c.lang === "en" ? "en-GB" : "it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric" }) });
  const fields = useMemo(() => rsvpFields(c, tc), [c, tc]);
  return (
    <section className="rsvp-section">
      <div className="rsvp-panel">
        <h1 className="cl-title cl-title--rsvp" tabIndex={-1}>Rsvp</h1>
        {deadline && <p className="rsvp-deadline">{deadline}</p>}
        {info && info.open === false
          ? <p className="rsvp-closed" role="status">{m.closed}</p>
          : <RsvpForm event={slug} lang={c.lang} fields={fields} idPrefix={preview ? "pv" : "rsvp"} />}
      </div>
    </section>
  );
}

/* ---------- blocchi ---------- */

/** Testo scritto dalle ragazze; se manca, un segnaposto nella sola anteprima. */
const ghost = (v, text, preview) => (v?.trim() ? v : preview ? <span className="ws-ghost">{text}</span> : null);

function Blocks({ blocks, ...ctx }) {
  let scenes = 0;
  return blocks.map((b, i) => <Block key={b.id} b={b} i={i + 1} flip={b.type === "scene" && scenes++ % 2 === 1} {...ctx} />);
}

function Photo({ b, className = "", style, preview, t }) {
  const src = siteImage(b.image);
  if (!src && !preview) return null;
  return (
    <figure className={`ws-ph-f ws-${b.shape} ${className}`} style={style}>
      {src ? <img src={src} alt={b.caption || ""} loading="lazy" /> : <div className="ws-ghost ws-ghost--img">{t.ghost.image}</div>}
      {b.caption && <figcaption>{b.caption}</figcaption>}
    </figure>
  );
}

function Block({ b, i, flip, c, t, tc, preview }) {
  const e = { className: "ws-e", style: { "--i": i } };
  switch (b.type) {
    case "scene": {
      const title = ghost(b.title, t.ghost.title, preview), text = ghost(b.text, t.ghost.text, preview);
      const image = siteImage(b.image) || preview;
      const where = [b.when, b.name, b.address].map((x) => x.trim()).filter(Boolean);
      if (!image && !title && !text && !where.length) return null;
      return (
        <article className={`ws-scene ws-e ${flip ? "ws-r" : ""} ${image ? "" : "ws-scene--text"}`} style={e.style}>
          <Photo b={b} preview={preview} t={t} />
          <div className="ws-c">
            {title && <h2 className="ws-script">{title}</h2>}
            {text && <p className="ws-txt">{text}</p>}
            {where.length > 0 && <p className="ws-w">{where.map((x, k) => <span key={k}>{x}<br /></span>)}</p>}
            {(b.address.trim() || safeUrl(b.maps_url)) && <Directions p={b} t={t} />}
          </div>
        </article>
      );
    }
    case "title": { const x = ghost(b.text, t.ghost.title, preview); return x && <h2 className="ws-script ws-sub ws-e" style={e.style}>{x}</h2>; }
    case "text": {
      const x = ghost(b.text, t.ghost.text, preview);
      return x && (b.frame ? <div className="ws-lace ws-e" style={e.style}><p className="ws-txt">{x}</p></div> : <p className="ws-txt ws-e" style={e.style}>{x}</p>);
    }
    case "photo": return <Photo b={b} className="ws-e" style={e.style} preview={preview} t={t} />;
    case "gallery": {
      const list = b.images.map(siteImage).filter(Boolean);
      if (!list.length) return preview ? <p className="ws-ghost ws-ghost--box">{t.ghost.gallery}</p> : null;
      return <div className="ws-gal ws-e" style={e.style}>{list.map((src, k) => <img key={k} src={src} alt={`${t.photo} ${k + 1}`} loading="lazy" />)}</div>;
    }
    case "schedule": {
      const items = b.items.filter((x) => x.time || x.title);
      if (!items.length) return preview ? <p className="ws-ghost ws-ghost--box">17:00 …</p> : null;
      return <ol className="cl-timeline ws-e" style={e.style}>{items.map((x, k) => <li key={k}><span className="cl-tl-time">{x.time}</span><span className="cl-tl-title">{x.title}</span></li>)}</ol>;
    }
    case "places":
      if (!c.places.items.some((p) => p.name || p.address)) return preview ? <p className="ws-ghost ws-ghost--box">{t.ghost.places}</p> : null;
      return <div className="ws-places ws-e" style={e.style}><Places c={c} t={tc} /></div>;
    case "faq": {
      const items = b.items.filter((x) => x.q?.trim() || preview);
      if (!items.length) return null;
      return <div className="ws-faq ws-e" style={e.style}>{items.map((x, k) => <details key={k} open={k === 0}><summary>{ghost(x.q, t.ghost.q, preview)}</summary><p>{x.a}</p></details>)}</div>;
    }
    case "colors": return b.colors.length ? <div className="cl-swatches ws-e" style={e.style} aria-hidden="true">{b.colors.map((x, k) => <i key={k} style={{ background: x }} />)}</div> : null;
    case "button": {
      const href = safeUrl(b.href);
      if (!preview && (!href || !b.text.trim())) return null;
      return <a className="cl-cta ws-e" style={e.style} href={href || undefined} target="_blank" rel="noreferrer">{ghost(b.text, t.ghost.button, preview)}</a>;
    }
    case "anim":
      if (b.kind === "ghirlanda") return <Garland id="ramo" i={i} />;
      if (b.kind === "firma") return <p className="ws-script ws-firma ws-e">{coupleTitle(c)}</p>;
      return null;   // petali e lucciole stanno dietro a tutta la pagina (Fx)
    default: return null;
  }
}

function Directions({ p, t }) {
  return (
    <nav className="cl-dir" aria-label={`${t.directions} ${p.name || p.address}`}>
      {directionLinks(p).map(([name, href], k) => <a key={name} className={`cl-dir-btn${k ? "" : " is-main"}`} href={href} target="_blank" rel="noreferrer">{name}</a>)}
    </nav>
  );
}

/* ---------- animazioni ---------- */

function Garland({ id, i = 0 }) {
  const file = garlandFile(id);
  return file ? <div className="ws-sp-g ws-e ws-g-draw" aria-hidden="true" style={{ "--g": `url("${A(file)}")`, "--i": i }} /> : null;
}

const FX = new Set(["petali", "lucciole"]);
const PETALS = ["#f0bfc2", "#e9b2b6", "#dd98a0", "#f6d3d3"];

function Fx({ kind }) {
  const dots = useMemo(() => Array.from({ length: kind === "petali" ? 16 : 20 }, () => {
    const r = Math.random;
    return {
      "--x": `${r() * 96}%`, "--y": `${18 + r() * 72}%`, "--s": `${11 + r() * 12}px`, "--w": `${-r() * 14}s`,
      "--d": `${kind === "petali" ? 9 + r() * 7 : 2 + r() * 3}s`, "--k": PETALS[Math.floor(r() * PETALS.length)],
    };
  }), [kind]);
  return <div className={`ws-fx ws-${kind}`} aria-hidden="true">{dots.map((s, i) => <i key={i} style={s} />)}</div>;
}
