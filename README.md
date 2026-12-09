# The Sisi Lab

Sito React (Vite) con un'unica base di codice per due modalità:

| Modalità | Cosa mostra |
|---|---|
| `comingSoon` | invito con "Coming Soon", nessun menu |
| `fullWebsite` | invito con le 4 voci → About, Stationery, Live Events, Contact |

## Avvio
```bash
npm install
npm run dev          # Coming Soon
npm run dev:site     # sito completo
npm run build:coming-soon   # oppure build:site  (output in dist/)
```
La modalità si imposta con `VITE_SITE_MODE` (`comingSoon` | `fullWebsite`). Senza variabile: `comingSoon`.

## Pubblicazione su GitHub Pages
1. Settings → Pages → Source: **GitHub Actions**.
2. Settings → Secrets and variables → Actions → **Variables** → `SITE_MODE` = `comingSoon` (o `fullWebsite` al lancio).
3. Push su `main`: il workflow `.github/workflows/deploy.yml` costruisce e pubblica. Per passare al sito completo basta cambiare la variabile e rilanciare il workflow, senza toccare il codice.

## Struttura
```
src/
  config/site.js        motto, palette, testi, contatti, modalità  ← qui si modifica quasi tutto
  components/           VellumIntro, HandwritingAnimation, InvitationSleeve, SlidingCard,
                        ComingSoon, InvitationNavigation, InvitationStage, PagePanel, Logo, Decor
  pages/                AboutPage, StationeryPage, EventsPage, ContactPage (+ PageLayout condiviso)
  hooks/                useScrollProgress (scroll → --p), useReducedMotion
  utils/deckle.js       bordi irregolari della carta
  rsvp/                 RsvpPage, RsvpForm, useRsvpForm, schema campi, testi it/en
  admin/                pannello Admin (risposte + CSV)
  invitations/          un invito per cartella (_template = modello per il generatore)
worker/index.js         backend Cloudflare (API RSVP + Admin)
migrations/             schema del database D1
scripts/new-invitation.mjs  generatore di nuovi inviti
  styles/               base.css (token, tipografia), invitation.css, pages.css
public/assets/          logo, foto, illustrazioni
```

## Come sostituire i contenuti
- **Motto**: `SITE.motto`. **Colori**: `SITE.palette`. **Contatti**: `SITE.contact`.
- **Tasca (monogramma)**: `SITE.pocketImage` (default `assets/monogramma.jpg`); `null` = tasca rosa. **Pattern sfondo**: `SITE.pattern` (default `assets/pattern.webp`); `null` = beige liscio. Intensità del pattern: opacità incorporata nel file, dimensione in `base.css` (`body`, `background-size`).
- **Logo**: copia il file in `public/assets/` e imposta `SITE.logo = "assets/logo.svg"`.
- **Foto**: in `SITE.pages`, campo `img` della pagina o delle singole miniature (`"assets/foto.jpg"`).
- **Fiori/fiocco**: i disegni in `components/Decor.jsx` sono provvisori, sostituibili con le illustrazioni originali.

## RSVP digitale
Pagina statica indipendente dal sito React, quindi raggiungibile anche in modalità Coming Soon: **`/rsvp`** (file `public/rsvp/index.html`, dati in `CONFIG` in fondo al file). Il vecchio indirizzo `/demo/rsvp/` reindirizza qui.

## Inviti con RSVP + Admin (React + Cloudflare)
Oltre alla demo statica, c'è un sistema riutilizzabile: **un componente RSVP già collegato al database** e un **pannello Admin** dove sposi e The Sisi Lab vedono le risposte e scaricano il CSV.

| Indirizzo | Cosa mostra |
|---|---|
| `/i/<slug>` | l'invito con il form RSVP (es. `/i/sofia-giulio`) |
| `/admin/<slug>` | risposte di quell'evento: riepilogo, ricerca, filtri, **download CSV** |
| `/admin` | con la password master: tutti gli eventi |

### Creare un nuovo invito
```bash
npm run new:invitation -- sofia-giulio --names "Sofia & Giulio" --date 2027-06-11T17:00 --deadline 2027-05-01 --apply remote
```
Crea `src/invitations/sofia-giulio/` (copiata da `_template/`), registra l'evento nel database e stampa la **password Admin degli sposi** (se non la passi con `--password`, la genera). Per cambiare solo password o scadenza: aggiungi `--db-only`.

### Personalizzare grafica e animazioni
In `src/invitations/<slug>/Invitation.jsx` la struttura è già pronta; si lavora solo su design:
- `<RsvpPage hero before after title>`: slot dove mettere copertina, busta, programma, illustrazioni, chiusura.
- `formProps.fields`: campi del form (parti da `DEFAULT_FIELDS`, aggiungi campi personalizzati: compaiono da soli nell'Admin e nel CSV).
- `formProps.renderField` / `renderSuccess`: disegni a mano un campo o la schermata di ringraziamento.
- `formProps.onSubmitted`: aggancio per far partire un'animazione dopo l'invio.
- CSS: `form[data-status="sending|sent|error"]`, `.rsvp-field[data-invalid]`, variabili `--rsvp-accent`, `--rsvp-paper`…
- Per un form completamente su misura: `useRsvpForm()` (solo logica, nessuna grafica).

Se un invitato risponde di nuovo con la stessa email, la risposta viene **aggiornata** (niente doppioni). Dopo la scadenza il form si chiude da solo. C'è un campo anti-spam invisibile.

### Prima configurazione Cloudflare (una volta sola)
```bash
npx wrangler login
npx wrangler d1 create thesisilab-rsvp      # copia il database_id in wrangler.jsonc
npm run db:migrate:remote
npx wrangler secret put ADMIN_PASSWORD      # password master The Sisi Lab
npx wrangler secret put SESSION_SECRET      # stringa casuale lunga
npm run deploy
```
Il backend vive su Cloudflare (`worker/index.js`): GitHub Pages ospita solo file statici, quindi inviti e Admin vanno pubblicati con `npm run deploy`. Se vuoi lasciare il sito su GitHub Pages, imposta `VITE_API_BASE` con l'indirizzo del Worker e aggiungi il dominio di Pages a `ALLOWED_ORIGINS` in `wrangler.jsonc`.

### Sviluppo locale
```bash
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run new:invitation -- prova --apply local
npm run dev:api      # backend + sito su http://localhost:8787
npm run dev          # (in un altro terminale, facoltativo) Vite con hot reload, /api inoltrato al backend
```

### CSV
"Scarica CSV per Excel" usa il punto e virgola e la codifica giusta per Excel in italiano (accenti corretti). L'altro pulsante usa la virgola, per Google Sheets e Numbers. I testi che iniziano con `=`, `+`, `-` o `@` vengono preceduti da un apostrofo, così Excel non li tratta come formule.

## Form contatti
Imposta `SITE.formEndpoint` con l'URL di un servizio email (es. Formspree, che accetta POST JSON). Finché è vuoto il form non simula nessun invio. Da definire anche `SITE.privacyUrl`.

## Accessibilità e prestazioni
Navigazione da tastiera, focus visibili, `prefers-reduced-motion` (intro saltata), "Salta introduzione", animazioni solo con transform/opacity/clip-path, scroll mai bloccato oltre l'intro.
