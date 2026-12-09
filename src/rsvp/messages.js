// Testi predefiniti del form. Ogni invito può sovrascriverne una parte: <RsvpForm messages={{ submit: "Conferma" }} />
export const MESSAGES = {
  it: {
    title: "Rsvp",
    labels: {
      name: "Nome e cognome",
      email: "Email",
      attending: "Ci sarai?",
      guests: "Numero di persone (te compreso)",
      diet: "Allergie o esigenze alimentari",
      message: "Un messaggio per gli sposi (facoltativo)",
      privacy: "Acconsento al trattamento dei miei dati per l'organizzazione dell'evento.",
    },
    options: { attending: { yes: "Ci sarò con gioia", no: "Purtroppo non potrò" } },
    errors: {
      required: "Campo obbligatorio.",
      email: "Inserisci un indirizzo email valido.",
      number: "Inserisci un numero tra {min} e {max}.",
      consent: "Il consenso è necessario per inviare la risposta.",
      choice: "Seleziona una risposta.",
    },
    submit: "Invia la risposta",
    sending: "Invio in corso…",
    sent: "Grazie! La tua risposta è stata registrata.",
    updated: "Grazie! Abbiamo aggiornato la tua risposta.",
    error: "Non siamo riusciti a inviare la risposta. Riprova tra poco.",
    closed: "Le conferme per questo evento sono chiuse.",
    notConfigured: "Form compilato correttamente, ma questo invito non è collegato al backend: nessun dato è stato inviato.",
    deadline: "Ti chiediamo di rispondere entro il {date}.",
    again: "Modifica la risposta",
  },
  en: {
    title: "Rsvp",
    labels: {
      name: "Full name",
      email: "Email",
      attending: "Will you be joining us?",
      guests: "Number of guests (including you)",
      diet: "Allergies or dietary requirements",
      message: "A message for the couple (optional)",
      privacy: "I consent to the processing of my data for the management of the event.",
    },
    options: { attending: { yes: "Joyfully accepts", no: "Regretfully declines" } },
    errors: {
      required: "This field is required.",
      email: "Please enter a valid email address.",
      number: "Please enter a number between {min} and {max}.",
      consent: "Your consent is required to send your reply.",
      choice: "Please choose an answer.",
    },
    submit: "Send your reply",
    sending: "Sending…",
    sent: "Thank you! Your reply has been received.",
    updated: "Thank you! Your reply has been updated.",
    error: "We could not send your reply. Please try again shortly.",
    closed: "Replies for this event are now closed.",
    notConfigured: "Form completed correctly, but this invitation is not connected to the backend: no data was sent.",
    deadline: "Kindly reply by {date}.",
    again: "Change your reply",
  },
};

export function mergeMessages(lang = "it", overrides = {}) {
  const base = MESSAGES[lang] || MESSAGES.it;
  const out = { ...base, ...overrides };
  for (const k of ["labels", "options", "errors"]) out[k] = { ...base[k], ...(overrides[k] || {}) };
  return out;
}

export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
