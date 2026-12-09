-- Un "evento" = un matrimonio (un invito). Lo slug è quello dell'URL: /i/<slug>
CREATE TABLE IF NOT EXISTS events (
  slug        TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  admin_hash  TEXT,                 -- password degli sposi (PBKDF2). NULL = accesso solo con la password master
  deadline    TEXT,                 -- ISO 8601, es. 2027-05-01T23:59:00+02:00. NULL = RSVP sempre aperti
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Una riga per invitato (per email): se risponde di nuovo, la risposta viene aggiornata
CREATE TABLE IF NOT EXISTS rsvps (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  event       TEXT NOT NULL REFERENCES events(slug) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  name        TEXT NOT NULL,
  attending   INTEGER NOT NULL,     -- 1 = sì, 0 = no
  guests      INTEGER NOT NULL DEFAULT 0,
  data        TEXT NOT NULL DEFAULT '{}',   -- tutti gli altri campi del form (JSON)
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event, email)
);

CREATE INDEX IF NOT EXISTS rsvps_event_idx ON rsvps (event, updated_at);
