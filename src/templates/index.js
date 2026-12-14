import { lazy } from "react";
import { DEFAULT_CONFIG as CLASSIC_DEFAULTS } from "./classic/defaults.js";

/**
 * Template disponibili nell'Admin. Per aggiungerne uno: cartella src/templates/<nome>/ con un componente
 * che riceve { slug, config, preview }, una voce qui sotto e il nome in TEMPLATES dentro worker/index.js.
 *
 * kind "rsvp" = pagina unica con RSVP. kind "site" (in arrivo) = stessi contenuti divisi in pagine.
 */
export const TEMPLATES = {
  classic: {
    label: "Classico — busta con sigillo",
    kinds: ["rsvp"],
    defaults: CLASSIC_DEFAULTS,
    Component: lazy(() => import("./classic/ClassicInvitation.jsx")),
  },
};
