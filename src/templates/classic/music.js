/**
 * Brani di sottofondo a scelta (Admin → "Copertina e apertura"). Con un solo brano l'Admin non mostra la scelta.
 * Aggiungere un brano: file .mp3 in public/audio/ (con i diritti per usarlo online) e una riga qui sotto.
 */
export const TRACKS = [
  { id: "sottofondo", label: "Brano attuale", file: "sottofondo.mp3" },
];

/** Brano scelto; se manca o non esiste più, il primo. */
export const trackOf = (id) => TRACKS.find((t) => t.id === id) || TRACKS[0];
