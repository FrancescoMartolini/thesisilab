/**
 * Titolo, descrizione e immagine dell'anteprima quando il link di un invito viene condiviso (WhatsApp, iMessage, Instagram…).
 * Usato dal Worker (inviti sul nostro dominio) e dal pacchetto .zip (dominio esterno). Funzione pura: niente import del browser.
 */
const ASSET = /^\/api\/assets\/[A-Za-z0-9_-]+$/;

export function shareMeta(config, fallbackTitle = "") {
  const c = config && typeof config === "object" ? config : {};
  const en = c.lang === "en";
  const title = [c.couple?.name1, c.couple?.name2].map((n) => String(n || "").trim()).filter(Boolean).join(" & ") || fallbackTitle;
  // la data è già in ora italiana: la leggiamo come UTC per non farla slittare di un giorno
  const d = /^\d{4}-\d{2}-\d{2}/.test(c.date || "") ? new Date(`${c.date.slice(0, 10)}T12:00:00Z`) : null;
  const when = d && !Number.isNaN(+d) ? d.toLocaleDateString(en ? "en-GB" : "it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }) : "";
  return {
    lang: en ? "en" : "it",
    title,
    description: [en ? "Wedding invitation" : "Invito al matrimonio", when].filter(Boolean).join(" · "),
    // immagine creata dall'Admin; per gli inviti salvati prima di questa versione, la prima foto caricata
    image: [c.share?.image, c.cover?.image, c.venue_image?.image].find((u) => ASSET.test(u || "")) || "",
    icon: ASSET.test(c.favicon || "") ? c.favicon : "",   // logo degli sposi per la scheda del browser
    generated: ASSET.test(c.share?.image || ""),   // true = 1200 × 630
  };
}
