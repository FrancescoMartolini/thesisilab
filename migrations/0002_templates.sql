-- Inviti creati dall'Admin a partire da un template (senza codice né deploy).
--   template   NULL = invito su misura (cartella src/invitations/<slug>), altrimenti il nome del template, es. "classic"
--   kind       "rsvp" = pagina unica con RSVP; "site" = sito a più pagine (in arrivo), stessi contenuti
--   config     contenuti dell'invito in JSON (nomi, data, luoghi, programma, dress code, domande del form...)
--   published  0 = bozza (la pagina pubblica mostra "invito non ancora disponibile"), 1 = online
ALTER TABLE events ADD COLUMN template  TEXT;
ALTER TABLE events ADD COLUMN kind      TEXT NOT NULL DEFAULT 'rsvp';
ALTER TABLE events ADD COLUMN config    TEXT NOT NULL DEFAULT '{}';
ALTER TABLE events ADD COLUMN published INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN updated_at TEXT;

-- Immagini caricate dall'Admin (copertina, luogo, dress code...). Vengono ridimensionate nel browser
-- prima dell'upload (max ~1 MB), quindi stanno comodamente in D1 senza configurare altri servizi.
CREATE TABLE IF NOT EXISTS assets (
  id          TEXT PRIMARY KEY,               -- casuale, finisce nell'URL /api/assets/<id>
  event       TEXT REFERENCES events(slug) ON DELETE CASCADE,
  mime        TEXT NOT NULL,
  bytes       BLOB NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS assets_event_idx ON assets (event);
