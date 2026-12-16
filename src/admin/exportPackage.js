import { makeZip } from "./zip.js";
import { apiOrigin } from "../lib/inviteUrl.js";
import { coupleTitle, formatDate, normalizeConfig } from "../templates/classic/defaults.js";

/**
 * Pacchetto .zip per un invito su un dominio esterno.
 *
 * Prende la build "export" (npm run build:worker la mette in /_app/export/, con l'elenco dei file in files.json),
 * aggiunge immagini del template, font e musica, e scrive in index.html lo slug dell'evento e l'indirizzo delle API.
 * I contenuti NON sono copiati nel pacchetto: l'invito li legge ogni volta da thesisilab.com, quindi le modifiche
 * fatte nell'Admin (e "Pubblica" / "Rimetti in bozza") valgono anche sul dominio esterno senza ricaricare nulla.
 */
const isHtml = (r) => (r.headers.get("content-type") || "").includes("text/html");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function buildPackage(ev, onProgress = () => {}) {
  const root = location.origin + import.meta.env.BASE_URL.replace(/\/$/, "");
  const base = `${root}/_app/export/`;
  // attenzione: per i file che non esistono il Worker risponde 200 con la pagina dell'app (single-page-application),
  // quindi oltre allo stato controlliamo che non arrivi HTML al posto del file
  const res = await fetch(base + "files.json", { cache: "no-store" });
  const manifest = res.ok && !isHtml(res) ? await res.json().catch(() => null) : null;
  if (!manifest?.files) throw new Error("Il pacchetto non è disponibile su questo server: serve «npm run deploy» (o «npm run build:worker» in locale).");

  const api = apiOrigin();
  const c = normalizeConfig(ev.config || {});
  const sources = [
    ...manifest.files.map((f) => ({ name: f, url: base + f })),
    ...manifest.public.map((f) => ({ name: f, url: `${root}/${f}` })),
  ];

  const entries = [];
  let done = 0;
  // pochi download alla volta: sono una quarantina di file
  const queue = [...sources];
  const worker = async () => {
    for (let s; (s = queue.shift());) {
      const r = await fetch(s.url, { cache: "no-store" });
      if (!r.ok || (s.name !== "index.html" && isHtml(r))) throw new Error(`File mancante sul server: ${s.name}. Riprova dopo «npm run deploy».`);
      const data = s.name === "index.html" ? fillIndex(await r.text(), { ev, c, api }) : new Uint8Array(await r.arrayBuffer());
      entries.push({ name: s.name, data });
      onProgress(++done / sources.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));

  entries.sort((a, b) => (a.name === "index.html" ? -1 : b.name === "index.html" ? 1 : a.name.localeCompare(b.name)));
  entries.push({ name: "LEGGIMI.txt", data: readme(ev, api, manifest.built) });
  return makeZip(entries);
}

export async function downloadPackage(ev, onProgress) {
  const blob = await buildPackage(ev, onProgress);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `invito-${ev.slug}.zip`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

/** index.html del pacchetto: configurazione dell'evento + titolo e anteprima per WhatsApp & co. */
function fillIndex(html, { ev, c, api }) {
  const en = c.lang === "en";
  const title = coupleTitle(c) || ev.title;
  const when = formatDate(c.date, c.lang, { day: "numeric", month: "long", year: "numeric" });
  const desc = [en ? "Wedding invitation" : "Invito al matrimonio", when].filter(Boolean).join(" · ");
  const img = [c.cover?.image, c.venue_image?.image].find((u) => /^\/api\/assets\/[A-Za-z0-9_-]+$/.test(u || ""));
  const url = ev.external_domain ? `https://${ev.external_domain}/` : "";

  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    url && `<meta property="og:url" content="${esc(url)}" />`,
    img && `<meta property="og:image" content="${esc(api + img)}" />`,
    `<meta name="twitter:card" content="${img ? "summary_large_image" : "summary"}" />`,
  ].filter(Boolean).join("\n  ");
  // JSON dentro <script>: "<" scritto come < così nessun testo può chiudere il tag
  const config = JSON.stringify({ slug: ev.slug, api }).replace(/</g, "\\u003c");

  return html
    .replace(/<html lang="[^"]*">/, `<html lang="${en ? "en" : "it"}">`)
    .replace(/<!--tsl:head-->[\s\S]*?<!--\/tsl:head-->/, head)
    .replace(/<!--tsl:config-->[\s\S]*?<!--\/tsl:config-->/, `<script id="tsl-invite" type="application/json">${config}</script>`);
}

function readme(ev, api, built) {
  const domain = ev.external_domain || "il-vostro-dominio.it";
  return [
    `Invito digitale — ${ev.title}`,
    `Preparato da The Sisi Lab`,
    "",
    "COME PUBBLICARLO",
    `1. Estrarre questo archivio.`,
    `2. Caricare TUTTO il contenuto (index.html e le cartelle assets, fonts, audio) nella cartella principale di ${domain}`,
    "   (con FTP, il file manager dell'hosting, Netlify, Vercel, GitHub Pages…). Va bene anche una sottocartella.",
    "   Questo file LEGGIMI.txt non serve online.",
    `3. Aprire https://${domain} e controllare che l'invito si veda. Serve HTTPS (il lucchetto): quasi tutti gli hosting lo attivano gratis.`,
    "",
    "COME FUNZIONA",
    "- È un sito statico: non servono database, PHP o altro sul vostro hosting.",
    `- Testi, foto, programma e risposte restano gestiti da The Sisi Lab (${api}):`,
    "  le modifiche all'invito si vedono subito, senza ricaricare questi file.",
    "- Le risposte degli invitati arrivano a The Sisi Lab e nell'area riservata della wedding planner.",
    "- Finché l'invito è in bozza, la pagina mostra \"Questo invito non è ancora disponibile\".",
    "",
    `Codice evento: ${ev.slug}`,
    `Versione del pacchetto: ${built || ""}`,
    "",
  ].join("\r\n");
}
