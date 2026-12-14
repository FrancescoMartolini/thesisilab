import { useEffect, useMemo, useRef, useState } from "react";
import { RsvpPage } from "../../rsvp/index.js";
import {
  TEXTS, normalizeConfig, coupleTitle, initialsOf, romeDate, formatDate, rsvpFields, assetUrl, mapsLink,
  readableAccent, DEFAULT_ACCENT, isHex, MAX_DRESS_COLORS,
} from "./defaults.js";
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
const A = (f) => `${import.meta.env.BASE_URL}assets/templates/classic/${f}`;

export default function ClassicInvitation({ slug, config, preview = false, previewIntro = false }) {
  const c = useMemo(() => normalizeConfig(config), [config]);
  const t = TEXTS[c.lang] || TEXTS.it;
  const [introOpen, setIntroOpen] = useState(!c.intro.enabled || (preview && !previewIntro) || reducedMotion());
  const music = useMusic(c.intro.music && !preview);

  useEffect(() => {
    if (preview) return;
    const title = coupleTitle(c);
    if (title) document.title = title;
    document.documentElement.lang = c.lang;
  }, [c, preview]);

  // il colore scelto colora tutta la pagina (busta, sigillo, biglietto, fasce, testi); col ciliegia resta l'originale
  const accent = readableAccent(c.accent).color;
  const tinted = accent !== DEFAULT_ACCENT.toLowerCase();
  const style = { "--cl-accent": accent, "--cl-img-paper": `url("${A("paper.jpg")}")` };

  return (
    <div className={`cl ${tinted ? "cl--tinted" : ""} ${preview ? "cl--preview" : ""}`} style={style}>
      {!introOpen && <Intro c={c} t={t} onOpen={() => music.start()} onDone={() => setIntroOpen(true)} />}
      {music.available && introOpen && <MusicButton music={music} t={t} />}

      <RsvpPage
        event={preview ? undefined : slug}
        lang={c.lang}
        className="cl-sheet"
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

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- biglietto (copertina) ---------- */

export function Card({ c, t }) {
  const img = assetUrl(c.cover.image);
  const label = `${coupleTitle(c)}${c.date ? ", " + formatDate(c.date, c.lang, { dateStyle: "long" }) : ""}`;
  if (img) return <img className="cl-card cl-card--img" src={img} alt={label} />;
  const time = formatDate(c.date, c.lang, { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="cl-card cl-tint" role="img" aria-label={label} style={{ "--img": `url("${A("card-blank.webp")}")` }}>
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

function Intro({ c, t, onOpen, onDone }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const finish = () => { setDone(true); setTimeout(onDone, 900); };
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(finish, 3800);
    return () => clearTimeout(id);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`cl-intro ${open ? "open" : ""} ${done ? "done" : ""}`}>
      <div className="cl-stage" aria-hidden="true"><div className="cl-env">
        <div className="cl-icard"><Card c={c} t={t} /></div>
        <div className="cl-body" />
        {["top", "bot", "l", "r"].map((k) => <div key={k} className={`cl-p ${k} cl-tint`} style={{ "--img": `url("${A(k + ".webp")}")` }} />)}
      </div></div>
      <button className="cl-seal cl-tint" type="button" aria-label={t.open_aria} style={{ "--img": `url("${A("seal-blank.webp")}")` }}
        onClick={() => { onOpen(); setOpen(true); }}>
        <span aria-hidden="true">{initialsOf(c)}</span>
      </button>
      <p className="cl-hint" aria-hidden="true">{t.open}</p>
      <button className="cl-skip" type="button" onClick={finish}>{t.skip}</button>
    </div>
  );
}

/* ---------- musica di sottofondo (parte solo dopo il tocco del sigillo) ---------- */

function useMusic(enabled) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  const [available, setAvailable] = useState(false);
  useEffect(() => () => ref.current?.pause(), []);
  return {
    available, on,
    start() {
      if (!enabled || ref.current) return;
      const a = new Audio(`${import.meta.env.BASE_URL}audio/sottofondo.mp3`);
      a.loop = true; a.volume = 0.35; ref.current = a;
      a.addEventListener("error", () => setAvailable(false));
      a.play().then(() => { setOn(true); setAvailable(true); }).catch(() => setAvailable(true));
    },
    toggle() {
      const a = ref.current; if (!a) return;
      if (a.paused) a.play().then(() => setOn(true)).catch(() => {}); else { a.pause(); setOn(false); }
    },
  };
}

function MusicButton({ music, t }) {
  return (
    <button className="cl-music" type="button" onClick={music.toggle} data-on={music.on ? "1" : "0"} aria-label={music.on ? t.music_off : t.music_on}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /><path className="slash" d="M3 3l18 18" />
      </svg>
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
  const first = items[0];
  return (
    <section className="cl-section" aria-labelledby="cl-places">
      <h2 id="cl-places" className="cl-title">{c.places.title || t.places}</h2>
      <div className="cl-places">
        {items.map((p, i) => {
          const href = mapsLink(p);
          return (
            <article key={i} className="cl-place">
              {p.label && <h3>{p.label}</h3>}
              {p.time && <p className="cl-place-time">{p.time}</p>}
              <p><strong>{p.name}</strong>{p.address && <><br />{p.address}</>}</p>
              {href && <a className="cl-cta cl-cta--small" href={href} target="_blank" rel="noreferrer">{t.directions}</a>}
            </article>
          );
        })}
      </div>
      {c.places.map && (
        <iframe className="cl-map" title={`${t.map_title}: ${first.name || first.address}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
          src={`https://www.google.com/maps?q=${encodeURIComponent([first.name, first.address].filter(Boolean).join(", "))}&output=embed`} />
      )}
    </section>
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

function CalendarLink({ c, t }) {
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
