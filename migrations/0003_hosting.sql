-- Dove vive l'invito:
--   hosting          "thesisilab" = <slug>.thesisilab.com (link generato dall'Admin)
--                    "external"   = dominio degli sposi: l'Admin scarica un pacchetto .zip da caricare lì;
--                                   risposte, contenuti e area riservata restano su thesisilab.com
--   external_domain  es. "sofiaegiulio.it" (solo informativo: link mostrato nell'Admin e nell'email alla planner)
ALTER TABLE events ADD COLUMN hosting TEXT NOT NULL DEFAULT 'thesisilab';
ALTER TABLE events ADD COLUMN external_domain TEXT;
