import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { SITE } from "./config/site.js";
import { slugFromHost } from "./lib/inviteUrl.js";

// La palette vive in config e diventa CSS custom properties
Object.entries(SITE.palette).forEach(([k, v]) => document.documentElement.style.setProperty(`--${k}`, v));

// Routing minimo: /admin → area The Sisi Lab, /risposte/<codice> → area riservata della wedding planner, /i/<slug> e <slug>.thesisilab.com → invito con RSVP, tutto il resto → sito
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const path = location.pathname.slice(base.length).replace(/\/+$/, "") || "/";
const [, first, second, third] = path.split("/");

let Page, props = {};
const hostSlug = slugFromHost();   // <slug>.thesisilab.com → invito
if (hostSlug) {
  Page = lazy(() => import("./invitations/InvitationRoute.jsx"));
  props = { slug: hostSlug };
} else if (first === "admin" && second === "preview") {
  Page = lazy(() => import("./admin/PreviewFrame.jsx"));   // anteprima dell'editor (dentro un iframe)
} else if (first === "admin") {
  Page = lazy(() => import("./admin/AdminApp.jsx"));   // The Sisi Lab, dietro Cloudflare Access
  props = { mode: "studio", initialEvent: second || "", initialView: { edit: "edit", tavoli: "tables" }[third] || "responses" };
} else if (first === "risposte") {
  Page = lazy(() => import("./admin/AdminApp.jsx"));   // wedding planner: presenti e CSV di un evento, con password
  props = { mode: "planner", initialEvent: (second || "").toLowerCase(), initialView: third === "tavoli" ? "tables" : "responses" };
} else if (first === "i" && second) {
  Page = lazy(() => import("./invitations/InvitationRoute.jsx"));
  props = { slug: second.toLowerCase() };
} else {
  Page = lazy(() => import("./SiteRoot.jsx"));
}

// Inviti, Admin e area riservata non vanno su Google (il Worker manda anche l'header X-Robots-Tag).
// Qui togliamo canonical e og:url del sito, che su queste pagine sarebbero sbagliati.
if (hostSlug || ["admin", "risposte", "i"].includes(first)) {
  document.querySelector('meta[name="robots"]')?.setAttribute("content", "noindex, nofollow");
  document.querySelectorAll('link[rel="canonical"], meta[property="og:url"]').forEach((el) => el.remove());
}

createRoot(document.getElementById("root")).render(
  <StrictMode><Suspense fallback={null}><Page {...props} /></Suspense></StrictMode>
);
