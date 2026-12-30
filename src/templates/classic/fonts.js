/**
 * Font a scelta per nomi degli sposi, titoli e iniziali della ceralacca (Admin → "Stile del biglietto").
 *
 * Aggiungere un font:
 *   1. file .woff2 in public/fonts/ (la licenza deve permettere l'uso web)
 *   2. @font-face in cima a classic.css
 *   3. il file in EXPORT_PUBLIC dentro vite.config.js (serve al pacchetto per i domini esterni)
 *   4. una riga qui sotto. seal = corpo delle iniziali sulla ceralacca, in % della sua larghezza;
 *      names / line (facoltativi) = correzione di corpo e interlinea dei nomi, per i font con grandi svolazzi
 */
export const FONTS = [
  { id: "garamond", label: "Garamond", family: '"EB Garamond", Georgia, serif', seal: 22 },
  { id: "italic", label: "Corsivo", family: '"Cormorant Garamond", "EB Garamond", Georgia, serif', italic: true, seal: 25 },
  { id: "script", label: "Calligrafico", family: '"Pinyon Script", "Snell Roundhand", cursive', seal: 32 },
  { id: "billa", label: "Billa Mount", family: '"Billa Mount", "Pinyon Script", cursive', seal: 24, names: 0.8, line: 1.45 },
];

export const fontOf = (id) => FONTS.find((f) => f.id === id) || null;

// dimensione dei testi, in % di quella originale
export const TEXT_SIZE_MIN = 60, TEXT_SIZE_MAX = 140;
export const textScale = (v) => {
  const n = Number(v);
  return v === "" || v == null || !Number.isFinite(n) ? 1 : Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, n)) / 100;
};
