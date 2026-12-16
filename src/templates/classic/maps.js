/**
 * Mappe dei luoghi: coordinate, inquadratura e link per i navigatori.
 *
 * L'immagine della mappa è una mappa statica Mapbox SENZA segnaposti, generata una volta sola dall'Admin
 * (il Worker la scarica con il token, che resta segreto) e salvata tra le immagini dell'invito.
 * I segnaposti li disegna l'invito sopra l'immagine: per questo calcoliamo noi centro e zoom
 * (proiezione Web Mercator, tile da 512 px come le mappe statiche Mapbox) e sappiamo dove cade ogni luogo.
 */

export const MAP_MODES = [
  ["combined", "Una mappa con tutti i luoghi"],
  ["separate", "Una mappa per ogni luogo"],
  ["none", "Nessuna mappa (solo i pulsanti)"],
];

// Dimensioni logiche dell'immagine (scaricata @2x), vicine alla larghezza vera su telefono (~340-400 px):
// così nomi di vie e paesi restano alla loro misura e si leggono. Più grandi verrebbero rimpicciolite e illeggibili.
export const MAP_SIZE = { combined: [400, 300], separate: [360, 220] };
const PAD = 64;        // margine attorno ai luoghi, in px logici: il segnaposto e la sua etichetta salgono sopra il punto
const MAX_ZOOM = 14;   // un luogo solo: si vedono le strade attorno e il nome del paese
const TILE = 512;

/** "none" | "combined" | "separate". Gli inviti creati prima avevano solo places.map (true/false). */
export function mapMode(c) {
  const m = c.places?.map_mode;
  if (MAP_MODES.some(([v]) => v === m)) return m;
  return c.places?.map === false ? "none" : "combined";
}

/* ---------- coordinate ---------- */

const valid = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const round = (n) => Math.round(n * 1e6) / 1e6;

/** "41.9028, 12.4964" (come le copia Google Maps) -> { lat, lng } | null */
export function parseCoords(s) {
  if (typeof s !== "string") return null;
  const m = s.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1].replace(",", ".")), lng = Number(m[2].replace(",", "."));
  return valid(lat, lng) ? { lat: round(lat), lng: round(lng) } : null;
}

/** Coordinate dentro un link lungo di Google Maps (…/@41.90,12.49,15z o !3d41.90!4d12.49 o ?q=41.90,12.49). I link brevi maps.app.goo.gl non le contengono. */
export function coordsFromMapsUrl(u) {
  if (typeof u !== "string" || !u) return null;
  const m = u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || u.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return valid(lat, lng) ? { lat: round(lat), lng: round(lng) } : null;
}

/** Coordinate di un luogo: quelle scritte nell'Admin, altrimenti quelle del link Google Maps. */
export const placeCoords = (p) => parseCoords(p?.coords) || coordsFromMapsUrl(p?.maps_url);

export const coordsText = ({ lat, lng }) => `${lat}, ${lng}`;

/* ---------- inquadratura (Web Mercator) ---------- */

const wx = (lng) => (lng + 180) / 360;
const wy = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const lngOf = (x) => x * 360 - 180;
const latOf = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** Centro e zoom perché tutti i punti stiano nell'immagine w × h, con margine. */
export function fitView(points, w, h) {
  const xs = points.map((p) => wx(p.lng)), ys = points.map((p) => wy(p.lat));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const zx = x1 > x0 ? Math.log2((w - 2 * PAD) / ((x1 - x0) * TILE)) : MAX_ZOOM;
  const zy = y1 > y0 ? Math.log2((h - 2 * PAD) / ((y1 - y0) * TILE)) : MAX_ZOOM;
  const zoom = Math.max(1, Math.min(MAX_ZOOM, zx, zy));
  // un po' più in basso del centro geometrico, così il segnaposto più alto non tocca il bordo
  const cy = (y0 + y1) / 2 - 14 / (TILE * 2 ** zoom);
  return { center: [round(lngOf((x0 + x1) / 2)), round(latOf(cy))], zoom: Math.round(zoom * 100) / 100 };
}

/** Posizione di un punto nell'immagine, in % (left, top). */
export function projectPoint(p, map) {
  const [lng, lat] = map.center, s = TILE * 2 ** map.zoom;
  return {
    left: ((wx(p.lng) - wx(lng)) * s + map.w / 2) / map.w * 100,
    top: ((wy(p.lat) - wy(lat)) * s + map.h / 2) / map.h * 100,
  };
}

/** true se tutti i punti cadono dentro l'immagine (con un po' di margine): allora i segnaposti sono al posto giusto anche se l'immagine è di una versione precedente. */
export function pointsInside(points, map) {
  return points.every((p) => { const { left, top } = projectPoint(p, map); return left >= 4 && left <= 96 && top >= 8 && top <= 97; });
}

/** Firma di una mappa: se cambia (luoghi spostati, modalità diversa) l'immagine va rigenerata. */
export const mapKey = (points, w, h) => [w, h, ...points.map((p) => `${p.lat},${p.lng}`)].join("|");

/* ---------- percorso tra i luoghi ---------- */

/** Luoghi con nome e coordinate, nell'ordine dell'Admin (è anche l'ordine del percorso e dei numeri 1, 2, 3…). */
export const locatedPlaces = (c) => (c.places?.items || []).map((p, i) => ({ p, i, at: placeCoords(p) })).filter((x) => (x.p.name || x.p.address) && x.at);

/** Percorso in auto disegnato sulla mappa unica: attivo di default, con almeno due luoghi. */
export const routeWanted = (c) => mapMode(c) === "combined" && c.places?.route !== false && locatedPlaces(c).length > 1;
export const routeKey = (points) => points.map((p) => `${p.lng},${p.lat}`).join(";");

/** Percorso salvato, se corrisponde ancora ai luoghi: { key, coords: [[lng, lat]…], legs: [{ distance, duration }] } */
export function savedRoute(c) {
  if (!routeWanted(c)) return null;
  const r = c.places.route_data;
  return r?.key === routeKey(locatedPlaces(c).map((x) => x.at)) && Array.isArray(r.coords) && r.coords.length > 1 ? r : null;
}

/** "6,4 km" · "850 m" */
export function formatKm(m, lang) {
  if (m < 1000) return `${Math.round(m / 50) * 50} m`;
  const km = m / 1000;
  return `${km.toLocaleString(lang === "en" ? "en-GB" : "it-IT", { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
/** minuti arrotondati: 5 per i tragitti brevi, poi a 5 minuti */
export const roundMinutes = (s) => Math.max(5, Math.round(s / 60 / 5) * 5);

/**
 * Le mappe che l'invito deve mostrare, con l'immagine salvata (se c'è e non è vecchia).
 * Ritorna [{ path, points, fit, w, h, key, image, fresh, route }]: path è dove va salvata nel config,
 * fit sono i punti da inquadrare (luoghi + percorso).
 */
export function wantedMaps(c) {
  const mode = mapMode(c);
  if (mode === "none" || !c.places?.enabled) return [];
  const items = locatedPlaces(c);
  if (!items.length) return [];
  const one = (path, list, [w, h], saved, route = null) => {
    const points = list.map((x) => x.at);
    const fit = route ? points.concat(route.coords.map(([lng, lat]) => ({ lat, lng }))) : points;
    const key = mapKey(points, w, h) + (route ? `|r:${route.key}` : "");
    return { path, points, fit, w, h, key, image: saved, fresh: !!saved?.url && saved.key === key, route };
  };
  if (mode === "combined") return [one("places.map_image", items, MAP_SIZE.combined, c.places.map_image, savedRoute(c))];
  return items.map((x) => one(`places.items.${x.i}.map_image`, [x], MAP_SIZE.separate, x.p.map_image));
}

/* ---------- navigatori ---------- */

const q = (p) => encodeURIComponent([p.name, p.address].filter(Boolean).join(", "));
const httpUrl = (u) => { try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch { return ""; } };

/** Link "Google Maps", "Apple Maps" e "Waze" di un luogo. Il link incollato nell'Admin ha la precedenza per Google. */
export function directionLinks(p) {
  const at = placeCoords(p);
  if (!at && !p.name && !p.address) return [];
  const ll = at ? `${at.lat},${at.lng}` : "";
  return [
    ["Google Maps", httpUrl(p.maps_url) || (at ? `https://www.google.com/maps/dir/?api=1&destination=${ll}` : `https://www.google.com/maps/search/?api=1&query=${q(p)}`)],
    ["Apple Maps", at ? `https://maps.apple.com/?daddr=${ll}&q=${q(p) || ll}` : `https://maps.apple.com/?daddr=${q(p)}`],
    ["Waze", at ? `https://waze.com/ul?ll=${ll}&navigate=yes` : `https://waze.com/ul?q=${q(p)}&navigate=yes`],
  ];
}
