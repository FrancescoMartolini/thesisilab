/**
 * Formato "Bigliettino fisico" (events.kind = "card"): il link dell'invito apre solo il modulo per l'indirizzo di spedizione.
 * Le risposte stanno nella tabella rsvps come le altre (indirizzo in data, attending e guests a 0: nessuno ha ancora
 * confermato la presenza). Funzioni pure, usate dalla pagina, dall'Admin e dal Worker (CSV e validazione).
 */
export const CARD_KIND = "card";

// name ed email sono colonne della tabella; questi campi finiscono in data, in quest'ordine
export const ADDRESS_KEYS = ["address", "address2", "zip", "city", "province", "country", "phone"];
export const ADDRESS_REQUIRED = ["address", "zip", "city", "country"];

export const ADDRESS_FIELDS = (lang = "it") => [
  { name: "name", type: "text", required: true, autoComplete: "name" },
  { name: "address", type: "text", required: true, autoComplete: "address-line1" },
  { name: "address2", type: "text", autoComplete: "address-line2" },
  { name: "zip", type: "text", required: true, autoComplete: "postal-code" },
  { name: "city", type: "text", required: true, autoComplete: "address-level2" },
  { name: "province", type: "text", autoComplete: "address-level1" },
  { name: "country", type: "text", required: true, autoComplete: "country-name", default: lang === "en" ? "" : "Italia" },
  { name: "email", type: "email", required: true, autoComplete: "email" },
  { name: "phone", type: "tel", autoComplete: "tel" },
  { name: "privacy", type: "consent", required: true },
];

export const ADDRESS_TEXTS = {
  it: {
    intro: "Vorremmo farti avere il nostro invito di carta. A quale indirizzo possiamo spedirlo?",
    messages: {
      labels: {
        name: "Nome e cognome", address: "Via e numero civico", address2: "Interno, scala, presso (facoltativo)",
        zip: "CAP", city: "Città", province: "Provincia (facoltativa)", country: "Paese", email: "Email",
        phone: "Telefono per il corriere (facoltativo)",
        privacy: "Acconsento al trattamento dei miei dati per la spedizione dell'invito.",
      },
      hints: { name: "Come va scritto sulla busta, es. «Famiglia Rossi»." },
      errors: { consent: "Il consenso è necessario per inviare l'indirizzo." },
      submit: "Invia l'indirizzo",
      sent: "Grazie! Abbiamo ricevuto il tuo indirizzo.",
      updated: "Grazie! Abbiamo aggiornato il tuo indirizzo.",
      error: "Non siamo riusciti a inviare l'indirizzo. Riprova tra poco.",
      closed: "La raccolta degli indirizzi è chiusa.",
      again: "Modifica l'indirizzo",
    },
  },
  en: {
    intro: "We would love to send you our paper invitation. Where should we post it?",
    messages: {
      labels: {
        name: "Full name", address: "Street address", address2: "Apartment, floor, c/o (optional)",
        zip: "Postcode", city: "City", province: "State or province (optional)", country: "Country", email: "Email",
        phone: "Phone number for the courier (optional)",
        privacy: "I consent to the processing of my data for the delivery of the invitation.",
      },
      hints: { name: "As it should appear on the envelope, e.g. “The Smith Family”." },
      errors: { consent: "Your consent is required to send your address." },
      submit: "Send your address",
      sent: "Thank you! We have received your address.",
      updated: "Thank you! Your address has been updated.",
      error: "We could not send your address. Please try again shortly.",
      closed: "Address collection is now closed.",
      again: "Change your address",
    },
  },
};

/** Righe dell'indirizzo come su una busta, senza il nome. */
export function addressLines(d = {}) {
  const t = (k) => String(d[k] ?? "").trim();
  const town = [t("zip"), t("city"), t("province") && `(${t("province")})`].filter(Boolean).join(" ");
  return [t("address"), t("address2"), town, t("country")].filter(Boolean);
}

export const ADDRESS_HEADER = ["Nome", "Via e civico", "Interno / presso", "CAP", "Città", "Provincia", "Paese", "Telefono", "Email", "Indirizzo completo"];
export const addressRow = (r) => [
  r.name, r.data.address, r.data.address2, r.data.zip, r.data.city, r.data.province, r.data.country, r.data.phone, r.email,
  addressLines(r.data).join(", "),
];
