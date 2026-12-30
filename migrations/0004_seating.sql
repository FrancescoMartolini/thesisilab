-- Disposizione dei tavoli: una riga per evento, piano in JSON (vedi src/seating/plan.js).
-- Il Worker crea la tabella da solo al primo uso, quindi questa migrazione può essere applicata anche dopo.
CREATE TABLE IF NOT EXISTS seating (
  event TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
