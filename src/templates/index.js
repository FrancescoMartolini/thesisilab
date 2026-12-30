import { lazy } from "react";
import { DEFAULT_CONFIG as CLASSIC_DEFAULTS } from "./classic/defaults.js";

/**
 * Template disponibili nell'Admin. Per aggiungerne uno: cartella src/templates/<nome>/ con un componente
 * che riceve { slug, config, preview }, una voce qui sotto e il nome in TEMPLATES dentro worker/index.js.
 *
 * kind "rsvp" = pagina unica con RSVP (Component). kind "site" = sito a più pagine con menu (SiteComponent):
 * stessa busta, stessi colori e stesso modulo, più le pagine in config.site (vedi site/model.js).
 */
export const TEMPLATES = {
  classic: {
    label: "Classico — busta con sigillo",
    kinds: ["rsvp", "site"],
    defaults: CLASSIC_DEFAULTS,
    Component: lazy(() => import("./classic/ClassicInvitation.jsx")),
    SiteComponent: lazy(() => import("./site/SiteInvitation.jsx")),
  },
};

/** Componente dell'invito per modello e formato (undefined se il modello non esiste). */
export const componentFor = (template, kind) => {
  const t = TEMPLATES[template];
  return kind === "site" ? t?.SiteComponent : t?.Component;
};
