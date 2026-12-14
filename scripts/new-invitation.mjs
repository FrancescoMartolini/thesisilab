#!/usr/bin/env node
/**
 * Genera un nuovo invito con RSVP + area riservata (wedding planner).
 *
 *   npm run new:invitation -- sofia-giulio --names "Sofia & Giulio" --date 2027-06-11T17:00 --deadline 2027-05-01 --apply local
 *
 * Opzioni
 *   <slug>            obbligatorio: minuscole, numeri e trattini. Diventa l'URL /i/<slug>
 *   --names "..."     nomi della coppia (titolo dell'evento)
 *   --date  AAAA-MM-GGTHH:MM   data e ora del matrimonio (ora italiana)
 *   --deadline AAAA-MM-GG      ultimo giorno per rispondere (incluso, ora italiana). Facoltativa
 *   --lang it|en      lingua del form (default it)
 *   --password "..."  password dell'area riservata. Se manca ne viene generata una
 *   --apply local|remote   registra subito l'evento nel database (locale o Cloudflare)
 *   --db-only         non crea i file, registra/aggiorna solo l'evento (es. per cambiare password o scadenza)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { pbkdf2Sync, randomBytes } from "node:crypto";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DB_NAME = "thesisilab-rsvp";
const ITER = 100000; // deve coincidere con worker/index.js

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const flag = (k) => args.includes(`--${k}`);
const WITH_VALUE = ["--names", "--date", "--deadline", "--lang", "--password", "--apply"];
const slug = args.find((a, i) => !a.startsWith("--") && !WITH_VALUE.includes(args[i - 1]));

if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60) {
  console.error("Uso: npm run new:invitation -- <slug> --names \"Sofia & Giulio\" [--date 2027-06-11T17:00] [--deadline 2027-05-01] [--apply local|remote]");
  console.error("Lo slug può contenere solo lettere minuscole, numeri e trattini (es. sofia-giulio).");
  process.exit(1);
}

const names = opt("names") || slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" & ");
const lang = opt("lang") === "en" ? "en" : "it";
const apply = opt("apply");
const password = opt("password") || randomBytes(9).toString("base64url");

// offset di Europe/Rome per una data (gestisce ora legale/solare)
function romeISO(local) {
  const d = new Date(local + "Z");
  const off = new Intl.DateTimeFormat("en", { timeZone: "Europe/Rome", timeZoneName: "longOffset" })
    .formatToParts(d).find((p) => p.type === "timeZoneName").value.replace("GMT", "") || "+00:00";
  return `${local}${off}`;
}
const dateIn = opt("date");
const weddingISO = dateIn ? romeISO(dateIn.length === 10 ? `${dateIn}T17:00:00` : dateIn.length === 16 ? `${dateIn}:00` : dateIn) : "";
const weddingLabel = weddingISO
  ? new Date(weddingISO).toLocaleString(lang === "en" ? "en-GB" : "it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "[Data del matrimonio]";
const deadlineIn = opt("deadline");
const deadline = deadlineIn ? romeISO(`${deadlineIn}T23:59:59`) : null;

/* 1. file dell'invito */
const dir = join(ROOT, "src/invitations", slug);
if (!flag("db-only")) {
  if (existsSync(dir)) {
    console.log(`• La cartella src/invitations/${slug} esiste già: non la tocco.`);
  } else {
    const tpl = join(ROOT, "src/invitations/_template");
    mkdirSync(dir, { recursive: true });
    const vars = { slug, couple_names: names, wedding_date: weddingISO, wedding_date_label: weddingLabel };
    for (const f of readdirSync(tpl)) {
      let s = readFileSync(join(tpl, f), "utf8").replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
      if (f === "config.js") s = s.replace('lang: "it"', `lang: "${lang}"`);
      writeFileSync(join(dir, f), s);
    }
    console.log(`✓ Creato src/invitations/${slug}/ (config.js, Invitation.jsx, style.css)`);
  }
}

/* 2. evento nel database */
const salt = randomBytes(16);
const hash = `pbkdf2$${ITER}$${salt.toString("base64url")}$${pbkdf2Sync(password, salt, ITER, 32, "sha256").toString("base64url")}`;
const q = (v) => (v === null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const sql = `INSERT INTO events (slug, title, admin_hash, deadline) VALUES (${q(slug)}, ${q(names)}, ${q(hash)}, ${q(deadline)})
ON CONFLICT (slug) DO UPDATE SET title = excluded.title, admin_hash = excluded.admin_hash, deadline = excluded.deadline;`;
const sqlFile = join(tmpdir(), `sisilab-event-${slug}.sql`);
writeFileSync(sqlFile, sql);

if (apply === "local" || apply === "remote") {
  const win = process.platform === "win32";
  const r = spawnSync(win ? "npx.cmd" : "npx", ["wrangler", "d1", "execute", DB_NAME, `--${apply}`, "--file", win ? `"${sqlFile}"` : sqlFile],
    { cwd: ROOT, stdio: "inherit", shell: win });
  if (r.status !== 0) { console.error("✗ Registrazione nel database non riuscita (hai eseguito le migrazioni? npm run db:migrate:" + apply + ")"); process.exit(1); }
  console.log(`✓ Evento registrato nel database ${apply === "local" ? "locale" : "Cloudflare"}`);
} else {
  console.log(`• Per registrare l'evento nel database:\n    npx wrangler d1 execute ${DB_NAME} --remote --file "${sqlFile}"\n  (oppure rilancia il comando con --apply remote / --apply local)`);
}

console.log(`
  Invito:      /i/${slug}
  Area riservata: /risposte/${slug}
  Password:    ${password}
  ${deadline ? "Scadenza:    " + deadline : "Scadenza:    nessuna (RSVP sempre aperti)"}

  Conserva la password: non viene salvata in chiaro da nessuna parte.
`);
