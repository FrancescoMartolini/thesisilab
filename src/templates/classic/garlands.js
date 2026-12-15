/**
 * Ghirlande / decorazioni stampate sul biglietto, disegnate in SVG.
 * Sono generate da poche regole (rami + foglie + fiori), così si colorano con un solo colore (currentColor)
 * e restano nitide a ogni dimensione. Area di disegno: 200 × 300 (stesse proporzioni del biglietto).
 * Il centro (circa y 95–215) resta libero per nomi e data.
 */

const r2 = (n) => Math.round(n * 10) / 10;

// punto e tangente su una curva quadratica p0 -> p2 con controllo p1
function quad(p0, p1, p2, t) {
  const u = 1 - t;
  const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
  const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
  const dx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  return { x, y, a: (Math.atan2(dy, dx) * 180) / Math.PI };
}

// foglia a mandorla lunga l e larga w, con la base in (0,0) e la punta verso +x
const leafPath = (l, w) => `M0 0Q${r2(l * 0.45)} ${r2(-w)} ${r2(l)} 0Q${r2(l * 0.45)} ${r2(w)} 0 0Z`;
const roundLeaf = (r) => `M0 0C${r2(r * 0.2)} ${r2(-r)} ${r2(r * 1.8)} ${r2(-r)} ${r2(r * 2)} 0C${r2(r * 1.8)} ${r2(r)} ${r2(r * 0.2)} ${r2(r)} 0 0Z`;

function leaf(x, y, angle, d, o = 0.9) {
  return `<path d="${d}" transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(angle)})" fill="currentColor" fill-opacity="${o}"/>`;
}

/** Ramo: gambo curvo + foglie alterne lungo il gambo. */
function branch({ p0, p1, p2, n = 7, len = 12, wid = 3.6, spread = 48, shape, tip = true, start = 0.12, stroke = 0.9 }) {
  let s = `<path d="M${p0.join(" ")}Q${p1.join(" ")} ${p2.join(" ")}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const t = start + ((1 - start) * i) / Math.max(1, n - (tip ? 0 : 1));
    if (t > 0.98) break;
    const q = quad(p0, p1, p2, t);
    const side = i % 2 ? 1 : -1;
    const k = 0.75 + 0.25 * (1 - t);           // foglie un po' più piccole verso la punta
    s += leaf(q.x, q.y, q.a + side * spread, shape ? shape(k) : leafPath(len * k, wid * k));
  }
  if (tip) {
    const q = quad(p0, p1, p2, 1);
    s += leaf(q.x, q.y, q.a, shape ? shape(0.8) : leafPath(len * 0.8, wid * 0.8));
  }
  return s;
}

function flower(x, y, r, petals = 5, rot = 0) {
  let s = "";
  for (let i = 0; i < petals; i++) {
    s += `<ellipse cx="0" cy="${r2(-r * 0.62)}" rx="${r2(r * 0.42)}" ry="${r2(r * 0.62)}" transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(rot + (360 / petals) * i)})" fill="currentColor" fill-opacity=".85"/>`;
  }
  return s + `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r * 0.26)}" fill="var(--cl-garland-center, #fff)" fill-opacity=".9"/>`;
}

const mirrorX = (inner) => `<g transform="translate(200 0) scale(-1 1)">${inner}</g>`;
const mirrorY = (inner) => `<g transform="translate(0 300) scale(1 -1)">${inner}</g>`;
const rotate180 = (inner) => `<g transform="rotate(180 100 150)">${inner}</g>`;

/* ---------- i disegni ---------- */

// 1. Ulivo: due rami che si incrociano ad arco sopra i nomi, uno più piccolo sotto
function ulivo() {
  const olive = (k) => leafPath(13 * k, 2.6 * k);
  const top = branch({ p0: [100, 72], p1: [70, 40], p2: [30, 62], n: 9, shape: olive, spread: 38 })
    + `<circle cx="58" cy="54" r="2.6" fill="currentColor"/><circle cx="80" cy="51" r="2.2" fill="currentColor"/>`;
  const bottom = branch({ p0: [100, 236], p1: [80, 250], p2: [58, 244], n: 5, shape: olive, spread: 40 });
  return top + mirrorX(top) + bottom + mirrorX(bottom);
}

// 2. Eucalipto: rami di foglie tonde agli angoli opposti
function eucalipto() {
  const round = (k) => roundLeaf(5.2 * k);
  const corner = branch({ p0: [8, 8], p1: [30, 60], p2: [86, 60], n: 8, shape: round, spread: 62, stroke: 0.8 })
    + branch({ p0: [12, 20], p1: [52, 18], p2: [70, 40], n: 5, shape: round, spread: 62, stroke: 0.7 });
  return corner + rotate180(corner);
}

// 3. Corona: ghirlanda di alloro tutt'intorno al testo, aperta in basso con un fiocco
function corona() {
  const laurel = (k) => leafPath(12 * k, 3.4 * k);
  let s = "";
  const cx = 100, cy = 150, rx = 86, ry = 134, n = 26;
  for (const side of [-1, 1]) {
    // da sotto (angolo 100°) fino in cima (angolo 268°), su ciascun lato
    let d = "";
    for (let i = 0; i <= n; i++) {
      const t = (100 + (168 * i) / n) * (Math.PI / 180);
      const x = cx + side * rx * Math.cos(t - Math.PI / 2 + Math.PI / 2) * -1;
      const y = cy - ry * Math.sin(t - Math.PI / 2 + Math.PI / 2) * -1;
      d += (i ? "L" : "M") + r2(x) + " " + r2(y);
      if (i && i < n) {
        const t2 = t + 0.05;
        const x2 = cx + side * rx * -Math.cos(t2), y2 = cy + ry * Math.sin(t2);
        const ang = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI;
        s += leaf(x, y, ang + 42, laurel(1 - i / (n * 2.2))) + leaf(x, y, ang - 42, laurel(1 - i / (n * 2.2)));
      }
    }
    s += `<path d="${d}" fill="none" stroke="currentColor" stroke-width=".8"/>`;
  }
  // fiocco
  s += `<path d="M100 284c-9-8-20-9-20-2s11 6 20 2c9 4 20 5 20-2s-11-6-20 2zM100 284l-8 12M100 284l8 12" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>`;
  return s;
}

// 4. Fiori di campo: mazzolino sopra e sotto il testo
function fiori() {
  const fern = (k) => leafPath(10 * k, 3 * k);
  const bunch = branch({ p0: [100, 80], p1: [80, 64], p2: [56, 70], n: 6, shape: fern, spread: 50 })
    + branch({ p0: [100, 80], p1: [120, 64], p2: [144, 70], n: 6, shape: fern, spread: 50 })
    + branch({ p0: [100, 80], p1: [96, 62], p2: [100, 44], n: 4, shape: fern, spread: 45, tip: false })
    + flower(100, 42, 8, 5, 10) + flower(78, 58, 6, 5, 30) + flower(122, 58, 6, 5, -10)
    + `<circle cx="66" cy="62" r="2" fill="currentColor"/><circle cx="134" cy="62" r="2" fill="currentColor"/>`;
  return bunch + mirrorY(bunch);
}

// 5. Rametto: un rametto sottile sopra i nomi e uno sotto la data, minimale
function rametto() {
  const small = (k) => leafPath(8 * k, 2.4 * k);
  const half = (y) => branch({ p0: [100, y], p1: [82, y - 6], p2: [60, y], n: 7, shape: small, spread: 52, stroke: 0.7 });
  return half(58) + mirrorX(half(58)) + `<circle cx="100" cy="58" r="1.8" fill="currentColor"/>`
    + half(246) + mirrorX(half(246)) + `<circle cx="100" cy="246" r="1.8" fill="currentColor"/>`;
}

export const GARLANDS = [
  { id: "none", label: "Nessuna", draw: () => "" },
  { id: "ulivo", label: "Ulivo", draw: ulivo },
  { id: "eucalipto", label: "Eucalipto", draw: eucalipto },
  { id: "corona", label: "Corona d'alloro", draw: corona },
  { id: "fiori", label: "Fiori di campo", draw: fiori },
  { id: "rametto", label: "Rametto", draw: rametto },
];

const cache = new Map();
/** Markup SVG della ghirlanda (senza colore: usa currentColor). */
export function garlandSvg(id) {
  if (!cache.has(id)) {
    const g = GARLANDS.find((x) => x.id === id);
    const inner = g ? g.draw() : "";
    cache.set(id, inner ? `<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${inner}</svg>` : "");
  }
  return cache.get(id);
}
