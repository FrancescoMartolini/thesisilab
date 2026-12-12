import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SITE } from "../config/site.js";
import useReducedMotion from "../hooks/useReducedMotion.js";

/**
 * Giostra di navigazione (solo fullWebsite, al posto del menu sul cartoncino).
 * Le quattro targhe orbitano attorno al palo centrale: si trascina con mouse o dito,
 * con inerzia, e la giostra si assesta sempre su una targa. Un tocco sulla targa davanti
 * apre la pagina (onOpen), una targa laterale viene portata davanti.
 *
 * Disegno su <canvas> a partire da: fondale senza targhe + targhe ritagliate + asta.
 * Le coordinate sono quelle dell'illustrazione originale (905 x 1280 px).
 *
 * Zoom a tutto schermo: il componente vive in un livello a parte sopra il palcoscenico. Nel cartoncino
 * resta solo uno spazio vuoto (slotRef, due <i>: giostra e barra comandi). A estrazione completa se ne
 * misura la posizione; poi il CSS interpola da lì allo schermo intero con --z (scritto dallo scroll).
 */
const VIEW = { x: 125, y: 165, w: 655, h: 885 };       // inquadratura (ritaglio) della giostra
const ASPECT = VIEW.w / VIEW.h;       // il CSS (carousel.css) usa lo stesso rapporto: --ar
const PLATE = { w: 905, h: 1280 };
const ORBIT = { cx: 426.5, r: 184.5, phi: (-4.8 * Math.PI) / 180 };   // centro, raggio, sfasamento dell'orbita
const SPRITE = { w: 177, h: 204, cx: 88.5, bottom: 190 };            // ritaglio della targa
const COLUMN = [[352, 645, 190, 56], [372, 700, 154, 206], [357, 905, 179, 34]];   // sagoma della colonna (x, y, w, h)
const SPRING = 70;                                                    // rigidezza della molla: più alto = si ferma prima

const norm = (p, n) => ((p % n) + n) % n;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const loadImg = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });

export default function Carousel({ onOpen, tabbable, slotRef }) {
  const cfg = SITE.carousel;
  const items = useMemo(
    () => cfg.items.map((it) => ({ ...it, label: it.label || SITE.pages.find((p) => p.id === it.id)?.label || it.id })),
    [cfg]
  );
  const N = items.length;
  const reduced = useReducedMotion();
  const layerRef = useRef(null), stageRef = useRef(null), cvRef = useRef(null), openRef = useRef(null);
  const s = useRef({ pos: 0, target: 0, vel: 0, drag: false, moved: 0, lastX: 0, lastT: 0, raf: 0, last: 0, run: false, hits: [], img: null }).current;
  const [front, setFront] = useState(0);

  const frontIdx = () => Math.round(norm(s.target, N)) % N;

  const draw = useCallback(() => {
    const cv = cvRef.current;
    if (!cv || !s.img) return;
    const c = cv.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, VIEW.w, VIEW.h);   // il fondale ha il bianco trasformato in trasparenza: si appoggia su carta e sfondo
    c.setTransform(1, 0, 0, 1, -VIEW.x, -VIEW.y);   // risoluzione nativa dell'illustrazione; è il CSS a ridimensionare
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(s.img.plate, 0, 0, PLATE.w, PLATE.h);

    const order = items.map((_, i) => {
      const psi = (i - s.pos) * (Math.PI * 2 / N) + ORBIT.phi;
      return { i, x: ORBIT.cx + ORBIT.r * Math.sin(psi), co: Math.cos(psi) };
    }).sort((a, b) => a.co - b.co);

    s.hits = [];
    order.forEach(({ i, x, co }) => {
      const back = co < 0;
      c.save();
      if (back) {                                   // dietro la colonna: targa e palo restano nascosti
        c.beginPath();
        c.rect(0, 0, PLATE.w, PLATE.h);
        COLUMN.forEach((r) => c.rect(...r));
        c.clip("evenodd");
      }
      const bot = 930 + 6 * Math.max(0, co);
      c.drawImage(s.img.pole, x - 6.5, 624, 13, bot - 624);
      const sz = 0.89 + 0.11 * co;
      const sx = (0.27 + 0.73 * Math.abs(co)) * sz;
      const bottom = 872 - 16 * Math.max(0, -co);
      const w = SPRITE.w * sx, h = SPRITE.h * sz, x0 = x - SPRITE.cx * sx, y0 = bottom - SPRITE.bottom * sz;
      const art = 1 - sstep(-0.45, -0.1, -co);      // 1 = fronte con il disegno, 0 = retro vuoto
      if (art < 1) c.drawImage(s.img.back, x0, y0, w, h);
      if (art > 0) { c.globalAlpha = art; c.drawImage(s.img.sprites[i], x0, y0, w, h); c.globalAlpha = 1; }
      c.restore();
      if (!back) s.hits.push({ i, x0, x1: x0 + w, y0, y1: y0 + h });
    });
    const f = frontIdx();
    setFront((old) => (old === f ? old : f));
  }, [items, N, s]);  // eslint-disable-line react-hooks/exhaustive-deps

  const tick = useCallback((t) => {
    const dt = Math.min(0.05, (t - s.last) / 1000 || 0.016);
    s.last = t;
    if (!s.drag) {
      if (reduced) s.pos = s.target;
      else {                                          // molla smorzata verso la targa scelta
        const a = SPRING * (s.target - s.pos) - 2 * Math.sqrt(SPRING) * s.vel;
        s.vel += a * dt; s.pos += s.vel * dt;
        if (Math.abs(s.target - s.pos) < 0.0008 && Math.abs(s.vel) < 0.01) { s.pos = s.target; s.vel = 0; draw(); s.run = false; return; }
      }
    }
    draw();
    s.raf = requestAnimationFrame(tick);
  }, [draw, reduced, s]);

  const kick = useCallback(() => { if (!s.run) { s.run = true; s.last = performance.now(); s.raf = requestAnimationFrame(tick); } }, [tick, s]);
  const step = (d) => { s.target = Math.round(s.target) + d; kick(); };
  const goTo = (i) => {
    const cur = Math.round(s.target); let diff = i - norm(cur, N);
    if (diff > N / 2) diff -= N; if (diff < -N / 2) diff += N;
    s.target = cur + diff; kick();
  };
  const openFront = (rect) => onOpen(items[frontIdx()].id, openRef.current, rect);

  // immagini
  useEffect(() => {
    let dead = false;
    const b = import.meta.env.BASE_URL + cfg.path.replace(/\/?$/, "/");
    Promise.all([
      loadImg(b + "plate.webp"), loadImg(b + "pole.png"), loadImg(b + "sp_back.png"),
      ...items.map((it) => loadImg(b + `sp_${it.sprite}.png`)),
    ]).then(([plate, pole, back, ...sprites]) => {
      if (dead) return;
      s.img = { plate, pole, back, sprites };
      draw();
    }).catch(() => {});
    return () => { dead = true; cancelAnimationFrame(s.raf); s.run = false; };
  }, [cfg, items, draw, s]);

  // posizione di partenza: giostra e barra comandi nello spazio riservato sul cartoncino.
  // Lo zoom parte mentre il cartoncino si muove, quindi la misura si ripete a ogni passo dell'estrazione (p < 1).
  useEffect(() => {
    cvRef.current.width = VIEW.w; cvRef.current.height = VIEW.h;   // risoluzione nativa, una volta sola (ridimensionare svuota la tela)
    draw();
  }, [draw]);
  useEffect(() => {
    const layer = layerRef.current, stage = layer.parentElement;
    const measure = () => {
      const slot = slotRef?.current;
      if (!slot) return;
      layer.style.setProperty("--vw", layer.clientWidth + "px");
      layer.style.setProperty("--vh", layer.clientHeight + "px");
      const [a, b] = slot.children, ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const w = Math.min(ra.width, ra.height * ASPECT), h = w / ASPECT;
      const v = (n, x) => layer.style.setProperty(n, Math.round(x * 10) / 10 + "px");
      v("--sx", ra.left + (ra.width - w) / 2); v("--sy", ra.top + (ra.height - h) / 2); v("--sw", w); v("--sh", h);
      v("--bx", rb.left); v("--by", rb.top); v("--bw", rb.width); v("--bh", rb.height);
    };
    const onProgress = (e) => { if (e.detail.p < 1 || !s.settled) { s.settled = e.detail.p >= 1; measure(); } };
    const raf = requestAnimationFrame(measure);
    stage.addEventListener("scrollprogress", onProgress);
    addEventListener("resize", () => { s.settled = false; measure(); });
    return () => { cancelAnimationFrame(raf); stage.removeEventListener("scrollprogress", onProgress); };
  }, [slotRef, s]);

  // trascinamento
  const toPlate = (e) => {
    const r = cvRef.current.getBoundingClientRect();
    return { x: VIEW.x + ((e.clientX - r.left) / r.width) * VIEW.w, y: VIEW.y + ((e.clientY - r.top) / r.height) * VIEW.h };
  };
  const down = (e) => {
    s.drag = true; s.moved = 0; s.lastX = e.clientX; s.lastT = performance.now(); s.vel = 0;
    cancelAnimationFrame(s.raf); s.run = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* non supportato */ }
  };
  const move = (e) => {
    if (!s.drag) return;
    const dx = e.clientX - s.lastX, now = performance.now(), dtm = Math.max(1, now - s.lastT);
    s.moved += Math.abs(dx); s.lastX = e.clientX; s.lastT = now;
    const d = -dx / (stageRef.current.clientWidth * 0.5);
    s.pos += d; s.vel = 0.75 * s.vel + 0.25 * (d / (dtm / 1000)); s.target = s.pos;
    draw();
  };
  const up = (e) => {
    if (!s.drag) return;
    s.drag = false;
    if (s.moved > 6) s.target = Math.round(s.pos + Math.max(-5, Math.min(5, s.vel)) * 0.22);
    else {
      const p = toPlate(e);
      const hit = [...s.hits].reverse().find((h) => p.x >= h.x0 && p.x <= h.x1 && p.y >= h.y0 && p.y <= h.y1);
      if (hit && hit.i === frontIdx()) openFront(stageRef.current.getBoundingClientRect());
      else if (hit) goTo(hit.i);
      else s.target = Math.round(s.pos);
    }
    kick();
  };
  const key = (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    else if (e.key === "Enter") { e.preventDefault(); openFront(stageRef.current.getBoundingClientRect()); }
  };

  const ti = tabbable ? 0 : -1;
  return (
    <div className="carousel-layer" ref={layerRef}>
      <p className="carousel-brand" aria-hidden="true">THE SISI LAB</p>
      <div
        className="carousel-stage" ref={stageRef}
        tabIndex={ti} role="group" aria-roledescription="giostra"
        aria-label="Sezioni del sito. Frecce sinistra e destra per girare, Invio per aprire."
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { s.moved = 99; up(e); }} onKeyDown={key}
      >
        <canvas ref={cvRef} aria-hidden="true" />
      </div>
      <div className="carousel-bar">
        <button type="button" className="cb-arrow" tabIndex={ti} aria-label="Sezione precedente" onClick={() => step(-1)}>‹</button>
        <button type="button" className="cb-open" ref={openRef} tabIndex={ti} onClick={() => openFront(stageRef.current.getBoundingClientRect())}>{items[front].label}</button>
        <button type="button" className="cb-arrow" tabIndex={ti} aria-label="Sezione successiva" onClick={() => step(1)}>›</button>
      </div>
      <p className="sr" aria-live="polite">{items[front].label}</p>
    </div>
  );
}
