import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { setApiBase } from "../lib/api.js";
import TemplateInvitation from "../invitations/TemplateInvitation.jsx";
import { SITE } from "../config/site.js";

// stessa palette del sito (alcuni colori dei template la usano)
Object.entries(SITE.palette).forEach(([k, v]) => document.documentElement.style.setProperty(`--${k}`, v));

/**
 * Pacchetto per un dominio esterno (scaricato dall'Admin, sezione "Pubblicazione").
 * L'Admin scrive in index.html il blocco <script id="tsl-invite" type="application/json">{ "slug", "api" }</script>:
 * i contenuti dell'invito si leggono ogni volta da thesisilab.com (le modifiche fatte nell'Admin arrivano da sole)
 * e le risposte finiscono nello stesso database, visibili in Admin e nell'area riservata della wedding planner.
 */
let cfg = {};
try { cfg = JSON.parse(document.getElementById("tsl-invite")?.textContent || "{}"); } catch { /* resta vuoto */ }
setApiBase(cfg.api);

const root = createRoot(document.getElementById("root"));
root.render(
  cfg.slug && cfg.api
    ? <StrictMode><Suspense fallback={null}><TemplateInvitation slug={cfg.slug} /></Suspense></StrictMode>
    : <p style={{ padding: 24, fontFamily: "Georgia, serif" }}>Configurazione dell'invito mancante.</p>
);
