import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { SITE } from "./config/site.js";

// La palette vive in config e diventa CSS custom properties
Object.entries(SITE.palette).forEach(([k, v]) => document.documentElement.style.setProperty(`--${k}`, v));

// Routing minimo: /admin → area The Sisi Lab, /sposi/<codice> → risposte degli sposi, /i/<slug> → invito con RSVP, tutto il resto → sito
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const path = location.pathname.slice(base.length).replace(/\/+$/, "") || "/";
const [, first, second, third] = path.split("/");

let Page, props = {};
if (first === "admin" && second === "preview") {
  Page = lazy(() => import("./admin/PreviewFrame.jsx"));   // anteprima dell'editor (dentro un iframe)
} else if (first === "admin") {
  Page = lazy(() => import("./admin/AdminApp.jsx"));   // The Sisi Lab, dietro Cloudflare Access
  props = { mode: "studio", initialEvent: second || "", initialView: third === "edit" ? "edit" : "responses" };
} else if (first === "sposi") {
  Page = lazy(() => import("./admin/AdminApp.jsx"));   // gli sposi: solo le loro risposte, con password
  props = { mode: "couple", initialEvent: (second || "").toLowerCase() };
} else if (first === "i" && second) {
  Page = lazy(() => import("./invitations/InvitationRoute.jsx"));
  props = { slug: second.toLowerCase() };
} else {
  Page = lazy(() => import("./SiteRoot.jsx"));
}

createRoot(document.getElementById("root")).render(
  <StrictMode><Suspense fallback={null}><Page {...props} /></Suspense></StrictMode>
);
