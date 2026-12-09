// Dati dell'invito. Generato da: npm run new:invitation -- {{slug}}
export default {
  event: "{{slug}}",              // slug: deve coincidere con l'evento nel database (URL: /i/{{slug}})
  lang: "it",                     // "it" | "en"
  couple_names: "{{couple_names}}",
  wedding_date: "{{wedding_date}}",          // ISO, es. 2027-06-11T17:00:00+02:00
  wedding_date_label: "{{wedding_date_label}}",
  ceremony_location: { name: "[Luogo della cerimonia]", address: "[Indirizzo]", time: "17:00", mapsUrl: "" },
  reception_location: { name: "[Luogo del ricevimento]", address: "[Indirizzo]", time: "19:00", mapsUrl: "" },
  closing_message: "Non vediamo l'ora di festeggiare con voi.",
};
