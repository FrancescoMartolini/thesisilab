/**
 * Ghirlande / decorazioni stampate sul biglietto: illustrazioni a inchiostro di The Sisi Lab.
 * Ogni file è una tavola 1000 × 1500 (stesse proporzioni del biglietto) con sfondo trasparente,
 * in public/assets/templates/classic/. In pagina l'immagine fa da maschera e prende il "Colore della ghirlanda".
 * Il centro della tavola (circa dal 30% al 70% dell'altezza) resta libero per nomi e data.
 * Rigenerare i file: python3 scripts/assets/garlands.py <sorgenti> public/assets/templates/classic
 */

export const GARLANDS = [
  { id: "none", label: "Nessuna", file: "" },
  { id: "ramo", label: "Ramo fiorito", file: "garland-ramo.webp" },
  { id: "limoni", label: "Limoni e conchiglie", file: "garland-limoni.webp" },
  { id: "ortensie", label: "Ortensie", file: "garland-ortensie.webp" },
  { id: "corona-limoni", label: "Corona di limoni", file: "garland-corona-limoni.webp" },
  { id: "barocca", label: "Cornice barocca", file: "garland-barocca.webp" },
  { id: "nastro", label: "Nastro", file: "garland-nastro.webp" },
];

// ghirlande SVG della versione precedente: gli inviti già salvati mostrano la nuova più vicina
const LEGACY = { ulivo: "ramo", eucalipto: "limoni", corona: "corona-limoni", fiori: "ortensie", rametto: "ramo" };

/** Id valido della ghirlanda ("custom" resta tale; vecchi id → nuovi; sconosciuto → "none"). */
export function garlandId(id) {
  if (id === "custom") return id;
  const v = LEGACY[id] || id;
  return GARLANDS.some((g) => g.id === v) ? v : "none";
}

/** Nome del file della ghirlanda ("" = nessuna). */
export const garlandFile = (id) => GARLANDS.find((g) => g.id === garlandId(id))?.file || "";
