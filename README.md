# The Sisi Lab

Sito React (Vite) con un'unica base di codice per due modalità:

| Modalità | Cosa mostra |
|---|---|
| `comingSoon` | invito con "Coming Soon", nessun menu |
| `fullWebsite` | invito con la giostra di navigazione (o, in alternativa, le 4 voci → About, Stationery, Live Events, Contact) |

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

## Giostra di navigazione
In modalità `fullWebsite` il cartoncino mostra una giostra illustrata al posto del menu (`SITE.navigation = "carousel"`; con `"menu"` si torna all'elenco delle voci). Le quattro targhe orbitano attorno al palo: si trascina con mouse o dito (con inerzia), frecce e tastiera (← → Invio) fanno lo stesso, un tocco sulla targa davanti apre la pagina.

**Zoom a tutto schermo.** Lo scroll ha due fasi che si sovrappongono: il cartoncino esce dalla tasca e, a metà del suo movimento, la giostra inizia a ingrandirsi fino a riempire lo schermo (invito e logo sfumano, la carta diventa avorio). Scorrendo indietro l'animazione si inverte. La seconda fase è guidata da `--z` (scritta da `useScrollProgress`); la lunghezza dello scroll è `.spacer.long` in `carousel.css`, i parametri sono in `App.jsx`: `useScrollProgress(0.97, 0.62, 0.5)` = fine estrazione a 62% dello scroll, zoom che parte a metà dell'estrazione.

- Componente: `src/components/Carousel.jsx` (canvas) e `src/styles/carousel.css`.
- Immagini in `public/assets/carousel/`: `plate.webp` (giostra senza targhe, il bianco è già trasparente), `pole.png`, `sp_back.png` (retro vuoto) e `sp_<nome>.png` (una targa per sezione, ritaglio trasparente di 177 × 204 px).
- Sezioni e nomi in `SITE.carousel.items` (`id` = pagina, `sprite` = file della targa, `label` = testo del pulsante).
- Per sostituire le illustrazioni basta mantenere le stesse proporzioni e le stesse posizioni (fondale 905 × 1280 px, targa frontale centrata sul palo). Le costanti di orbita e inquadratura sono in cima a `Carousel.jsx`.
- Con `prefers-reduced-motion` la giostra salta da una targa all'altra senza animazione.

## Come sostituire i contenuti
- **Motto**: `SITE.motto`. **Colori**: `SITE.palette`. **Contatti**: `SITE.contact`.
- **Tasca (monogramma)**: `SITE.pocketImage` (default `assets/monogramma.jpg`); `null` = tasca rosa. **Pattern sfondo**: `SITE.pattern` (default `assets/pattern.webp`); `null` = beige liscio. Intensità del pattern: opacità incorporata nel file, dimensione in `base.css` (`body`, `background-size`).
- **Logo**: copia il file in `public/assets/` e imposta `SITE.logo = "assets/logo.svg"`.
- **Foto**: in `SITE.pages`, campo `img` della pagina o delle singole miniature (`"assets/foto.jpg"`).
- **Fiori/fiocco**: i disegni in `components/Decor.jsx` sono provvisori, sostituibili con le illustrazioni originali.

## RSVP digitale
Pagina statica indipendente dal sito React, quindi raggiungibile anche in modalità Coming Soon: **`/rsvp`** (file `public/rsvp/index.html`, dati in `CONFIG` in fondo al file). Il vecchio indirizzo `/demo/rsvp/` reindirizza qui.

## Inviti con RSVP + Admin (React + Cloudflare)
Oltre alla demo statica, c'è un sistema riutilizzabile: **un componente RSVP già collegato al database** e un **pannello Admin** per The Sisi Lab e un'**area riservata** per la wedding planner, dove vedono le risposte e scaricano il CSV.

| Indirizzo | Cosa mostra |
|---|---|
| `/i/<slug>` | l'invito con il form RSVP (es. `/i/sofia-giulio`) |
| `/risposte/<slug>` | area riservata della wedding planner (codice evento + password): presenti, ricerca, filtri, **download CSV**, **tavoli** |
| `/admin` | area The Sisi Lab, protetta da **Cloudflare Access**: tutti gli eventi, **creazione e modifica degli inviti** |
| `/admin/<slug>/edit` | editor dell'invito |

### Creare un invito dall'Admin (senza codice)
Con la password master, in **`/admin`** c'è il pulsante **+ Nuovo invito** (accanto, **Cerca inviti** filtra l'elenco per nomi degli sposi o indirizzo):
1. nomi degli sposi, dove verrà pubblicato (nostro dominio o [dominio esterno](#inviti-su-un-dominio-esterno-pacchetto-zip)), indirizzo (`/i/<slug>`), modello e lingua → viene creata una **bozza** e mostrata la **password dell'area riservata**, con l'email pronta per la wedding planner;
2. si compila il modulo a sezioni (sposi e data, copertina e busta, programma, luoghi con indicazioni e mappa (vedi *Mappe dei luoghi*), immagine del luogo, dress code, informazioni utili, modulo RSVP con domande in più, messaggio finale) con **anteprima live** in un telefono;
3. **Salva e pubblica**: da quel momento il link funziona per gli invitati. "Rimetti in bozza" lo nasconde di nuovo.

**Formato «Bigliettino fisico»** (`events.kind = "card"`): in *Nuovo invito* restano solo i due nomi e la lingua, e il pulsante diventa **Genera link**. Nascono subito, senza bozza né editor, il **link invito** (`<slug>.thesisilab.com`: solo il modulo con l'indirizzo a cui spedire il bigliettino, `src/invitations/CardInvitation.jsx`) e il **link risposte** (`/risposte/<slug>`, con codice e password). Gli indirizzi si vedono nell'area risposte della wedding planner e nell'Admin, con il CSV; da lì l'Admin ricopia i link e rigenera la password. L'indirizzo web si ricava dai nomi; se è già preso diventa `<nomi>-bigliettino`. Campi, testi e colonne del CSV: `src/rsvp/address.js`. I dati stanno in `rsvps.data`: **nessuna migrazione del database**.

**Stile del biglietto** (sezione dell'editor, ogni opzione con la sua miniatura):
- *Ceralacca*: tonda, ovale (`seal-oval.webp`), con perla (`seal-pearl.webp`: la perla resta bianca grazie a `seal-pearl-mask.webp`, niente iniziali) o quadrata, con il suo colore. ⚠️ La quadrata (`seal-square.webp`) è provvisoria, ricavata dalla tonda: va sostituita con l'immagine definitiva (~400 px, sfondo trasparente, senza iniziali: le scrive il codice). Uno slider ne regola la dimensione dal 50% al 100% della misura originale (`design.seal_size`; nel CSS ogni forma/apertura definisce `--seal-w` e la larghezza è `--seal-w × --seal-scale`, la scritta "Tocca il sigillo" si sposta di conseguenza). Tutte le ceralacche si colorano allo stesso modo dell'ovale: base chiara + colore per moltiplicazione (`--tint-blend: multiply`) + riflessi lucidi sopra (`*-gloss.webp`, in `screen`). Tonda e quadrata senza colore scelto restano le originali ciliegia; con un colore usano `seal-round-light.webp` / `seal-square-light.webp` e i loro riflessi (`seal-round-gloss.webp` / `seal-square-gloss.webp`, classe `.is-light`).
- *Apertura* (ogni busta copre tutto lo schermo del telefono finché non si apre; le immagini si adattano alla sua forma): quattro lembi (originale), due ante rettangolari con l'incavo per la ceralacca (`door-*.webp`) o busta avorio con pizzo (`lace-top/bot/l/r.webp`, il lembo col pizzo sta sopra gli altri) o busta azzurra Costiera in rilievo con limoni, borgo, barca e conchiglie (`coast-env.webp`, una sola immagine verticale ritagliata nei quattro lembi con `clip-path`), con il colore della busta.
- *Bigliettino*: ovale (originale), quadrato, rilievo floreale (`card-floral.webp`), pizzo (`card-lace.webp`), pizzo sagomato (`card-lace-arch.webp`) o senza bigliettino, con il suo colore. Per ogni bigliettino l'area del testo è calibrata in `classic.css` (`.cl-card--<nome> .cl-card-in`).
- *Aperture «Costiera ad ante» e «Pizzo ad ante»* (`design.opening = "coast-doors"` / `"lace-doors"`; immagini `coast-door-l/r.webp`, `lace-door-l/r.webp`; tabella `DOOR_FILES` in `ClassicInvitation.jsx`): funzionano come «Due ante» e ne usano le regole (`.cl-intro--doors`). Le ante hanno le proporzioni della carta vera e usano `background-size: cover` fissato sul bordo interno, così non si deformano (sui telefoni lunghi si taglia un po' del bordo esterno). Costiera: incavo al 45,6% dell'altezza, largo il 13,9%, con la ceralacca sopra (`margin-top` e `--seal-w` dedicati). Pizzo: ante larghe 51,5% così gli smerli si incastrano al centro.
- *Apertura «Un lembo»* (`design.opening = "single"`, o struttura su misura "single"; `SingleEnvelope` in `ClassicInvitation.jsx`, regole `.cl-sg*` in `classic.css`): busta orizzontale classica al centro, vista dal retro, con la ceralacca sulla punta del lembo. Al tocco il lembo si alza ruotando sul bordo in alto (dentro si vede la fodera), il bigliettino coricato sale fuori dalla tasca, si raddrizza e atterra esattamente sul bigliettino della copertina (al tocco l'invito ne misura posizione e misura: `--sg-land`, `--sg-scale`); la busta scivola via. Poi il resto dell'invito (programma, luoghi, RSVP…) sale da sotto (`.cl-sheet--rise`). La versione pronta è carta disegnata in CSS, nel colore della busta o in tinta con la pagina. Nota: sul lembo niente `filter` né `opacity` (nemmeno in transizione), altrimenti Chrome appiattisce il 3D e non si vede la fodera.
- *Su misura* (interruttore in cima alla sezione, `design.custom.enabled`): **spento** = si vedono solo le scelte pronte (le immagini già caricate restano salvate ma non si usano: ceralacca e bigliettino "custom" diventano tonda e ovale). **Acceso** = compaiono le tre parti su misura, ognuna nella sua area:
  - *Busta* (blocco sotto l'interruttore, `design.custom`): **Quattro lembi** o **Due lembi**, un PNG trasparente per lembo e l'interno della busta, tutti dalla stessa tavola verticale 9:16 (es. 1080 × 1920) con ogni lembo lasciato nella sua posizione. Vengono sovrapposti a tutto schermo e ogni lembo ruota sul bordo a cui è attaccato (`CustomEnvelope` in `ClassicInvitation.jsx`, regole `.cl-intro--custom` in `classic.css`). Con 4 lembi si sceglie quale sta sopra e si apre per primo. Finché manca un lembo l'invito usa l'apertura del template. Si può togliere la ceralacca se il sigillo è già nel disegno: gli ospiti toccano la busta.
  - *Busta a un lembo* (struttura "Un lembo", `design.custom.single`: `flap`, `pocket`, facoltativo `flap_in`, più `envelope` per il fondo): tavola orizzontale 162:114 (busta C6, es. 1620 × 1140). Il bigliettino non si carica qui: è quello scelto in «Bigliettino».
  - *Ceralacca*: forma "Su misura" (`design.seal = "custom"`, `seal_image`): PNG trasparente ritagliato a filo, almeno 800 × 800 px, mostrato com'è (niente colore sovrapposto) in un riquadro quadrato; stessa dimensione regolabile. Iniziali sopra solo con «Scrivi le iniziali sopra» (`seal_custom_initials`), nel font scelto e nel colore `seal_text_color` (vuoto = avorio).
  - *Bigliettino*: forma "Su misura" (`design.card = "custom"`, `card_image`): il fronte intero, lato lungo almeno 1500 px. Sostituisce il bigliettino con i testi, dentro la busta e in cima all'invito; colore e ghirlanda non si applicano. (Il vecchio `design.custom.card` viene spostato qui da `normalizeConfig`.)
  - *Ghirlanda*: forma "Su misura" (`design.garland = "custom"`, `garland_image`): PNG trasparente su tavola 2:3 (es. 1000 × 1500) con il centro libero per i testi; riempie l'area della ghirlanda di ogni bigliettino pronto (`.cl-garland--img`). Con «Usa il colore della ghirlanda» (`garland_recolor`) l'immagine fa da maschera e prende `garland_color`; spento si vede con i suoi colori.
  - Senza immagine caricata, ceralacca, bigliettino e ghirlanda su misura ripiegano su tonda, ovale e nessuna ghirlanda. Le istruzioni per preparare i file sono scritte nell'editor, sotto ogni campo.
- *Ghirlanda* sul bigliettino (scelta visibile e attiva solo con bigliettino «Senza bigliettino»; con gli altri non si mostra): nessuna, ramo fiorito, limoni e conchiglie, ortensie, corona di limoni, cornice barocca, nastro (illustrazioni WebP trasparenti 1000 × 1500 in `public/assets/templates/classic/garland-*.webp`, elenco in `src/templates/classic/garlands.js`), colorate col colore della ghirlanda tramite maschera. I vecchi id (ulivo, eucalipto, corona, fiori, rametto) restano validi e mostrano la nuova più vicina. Rigenerare: `python3 scripts/assets/garlands.py <sorgenti> public/assets/templates/classic`.
- *Cartoncino della ghirlanda*: «Senza bigliettino» + una ghirlanda mette sotto un cartoncino rettangolare liscio (`.cl-card--blank`), avorio o nel colore scelto. Senza ghirlanda non c'è nessun cartoncino.
- *Font dei testi*: font e dimensione (60-140%) di nomi degli sposi (`names_font`, `names_size`), titoli (`titles_font`, `titles_size`) e iniziali della ceralacca (`seal_font`, `seal_text_size`). Elenco dei font e istruzioni per aggiungerne in `src/templates/classic/fonts.js`.
- *Favicon* (sezione "Sposi e data", campo `favicon`): PNG con il logo degli sposi, ridotto a 256 × 256. Il Worker la scrive nell'HTML dell'invito; sui domini esterni la imposta la pagina (serve il pacchetto .zip scaricato dopo questo aggiornamento).
- *Brano di sottofondo* (`intro.track`): elenco in `src/templates/classic/music.js`, file in `public/audio/`. La scelta compare nell'Admin quando i brani sono almeno due.
- *Sfondo*: colore a scelta, la texture della carta resta; i colori troppo scuri vengono schiariti per la leggibilità.
- *Icona della musica* (sezione "Copertina e apertura", visibile con la musica attiva; `design.music_icon`): nota ferma in basso a destra (com'era, predefinita) oppure un'icona animata in basso a sinistra (barre, vinile con le iniziali, onda, nota con cerchi). Le animate seguono il volume vero della traccia (Web Audio `AnalyserNode`, creato nel tocco del sigillo così funziona anche su iPhone); al tocco mettono in pausa e riprendono, con `prefers-reduced-motion` restano ferme. Nell'anteprima dell'Admin si muovono con un ritmo simulato.
I colori lasciati su "Automatico" seguono il colore della pagina, quindi gli inviti già creati restano identici. Le immagini sono in `public/assets/templates/classic/` e vengono ricolorate dal codice (vanno fornite in un tono chiaro/neutro). Per le nuove immagini su fondo bianco: `python3 scripts/assets/cutout.py foto.jpg public/assets/templates/classic/nome.webp` toglie il bianco e ritaglia.

**Link e password**: nell'Admin, la scheda *Risposte* di ogni evento (da template, sito a più pagine, su misura, bigliettino fisico) si apre con link invito, link risposte e il pulsante per generare una nuova password, che prepara anche l'email per la wedding planner (`src/admin/EventAccess.jsx`). L'area della wedding planner non mostra questo riquadro.

Le immagini caricate vengono ridimensionate nel browser e salvate nel database (`/api/assets/<id>`), senza servizi aggiuntivi. Le domande in più compaiono da sole nella tabella risposte e nel CSV, con il testo della domanda come intestazione. La wedding planner vede solo le risposte, su `/risposte/<slug>`: i contenuti li modifica solo The Sisi Lab.

Template disponibili in `src/templates/` (oggi `classic`: busta con sigillo, biglietto in rilievo con i testi, countdown, programma, luoghi, dress code, RSVP). I contenuti sono in `events.config` (JSON), anche per il [sito a più pagine](#sito-a-più-pagine). Se esiste una cartella `src/invitations/<slug>/`, l'invito su misura ha la precedenza su quello da template.

Dopo l'aggiornamento serve una volta `npm run db:migrate:remote` (migrazione `0002_templates.sql`) e poi `npm run deploy`.

### Sito a più pagine
Formato **«Sito a più pagine»** in *Nuovo invito* (`events.kind = "site"`): busta con ceralacca, **home** (nomi, conto alla rovescia, benvenuto, elenco delle pagine), le **pagine create dall'Admin** e, sempre ultima, la pagina **RSVP** con lo stesso modulo dell'invito a pagina unica. Menu in fila sul computer, a tutto schermo sul telefono.

- **Editor**: sezione *Pagine del sito* (`src/admin/SitePages.jsx`). Ogni pagina è una voce del menu; si parte da un modello e si aggiungono blocchi: momento (immagine e testo affiancati), titoletto, testo (anche in una cornice di pizzo), foto, galleria, animazione, orari, luoghi e mappa, domande, palette, pulsante. Busta, colori, font, luoghi con mappa, modulo RSVP, pubblicazione e wedding planner usano le stesse sezioni dell'invito a pagina unica. L'anteprima si vede da telefono o da computer.
- **Dati**: in `config.site`, descritti in `src/templates/site/model.js` (blocchi, modelli di pagina, testi IT/EN). **Nessuna migrazione del database.** Le foto si caricano come le altre; le illustrazioni pronte (`"ill:<nome>"`) sono in `public/assets/templates/site/`.
- **Campi vuoti**: nell'anteprima c'è un segnaposto, nel sito pubblico non compare nulla.
- **Indirizzi**: ogni pagina ha il suo (`<slug>.thesisilab.com/#programma`), ricavato dal nome nel menu: rinominando una pagina cambia anche il link. Chi apre il link di una pagina interna salta la busta. Funziona anche sui domini esterni con il pacchetto .zip.
- **Aggiungere un tipo di blocco**: una voce in `BLOCKS` (`model.js`), il disegno in `Block` (`SiteInvitation.jsx`) e i campi in `BlockFields` (`SitePages.jsx`).

### Mappe dei luoghi
Niente iframe di Google Maps: l'invito mostra un'**immagine statica** della mappa, fusa con la carta, con i segnaposti e un'etichetta col nome del luogo disegnati sopra (colore della pagina; iniziali degli sposi se il luogo è uno, numeri 1, 2, 3… se sono più luoghi sulla stessa mappa, ripetuti accanto al nome del luogo). Sotto ogni luogo ci sono tre pulsanti grandi: **Google Maps**, **Apple Maps**, **Waze**. Non blocca lo scroll e si carica subito.

Nell'editor, sezione *Luoghi e indicazioni*:
- **Coordinate per la mappa** di ogni luogo: incollate da Google Maps (tieni premuto sul punto → copia i numeri, es. `43.4703, 11.2394`) oppure **Trova dall'indirizzo**. Se il link Google Maps incollato è quello lungo, le coordinate vengono lette anche da lì.
- **Mappa**: *una mappa con tutti i luoghi* (inquadratura automatica), *una mappa per ogni luogo* (dentro ogni card, utile se i luoghi sono lontani) oppure *nessuna mappa* (solo i pulsanti).
- **Percorso** (solo con la mappa unica e almeno due luoghi, attivo di default): il tragitto in auto tra i luoghi, nell'ordine dell'editor (1 → 2 → 3), disegnato a puntini col colore della pagina, e sotto la mappa una riga per tratto: *Cerimonia → Ricevimento · 6,4 km · circa 15 min in auto*. Viene calcolato con Mapbox Directions al salvataggio (stesso token) e salvato nell'invito; la mappa si inquadra in modo da contenerlo tutto. Si spegne con l'interruttore *Disegna il percorso in auto*.
- L'immagine si crea **da sola al salvataggio** quando luoghi o modalità cambiano (oppure con *Crea la mappa ora*, per vederla subito nell'anteprima). Viene scaricata una volta sola e salvata tra le immagini dell'invito: gli ospiti non chiamano mai Mapbox.

Come funziona: il Worker chiede a Mapbox Static Images la mappa **senza segnaposti** con centro e zoom calcolati dall'Admin (`src/templates/classic/maps.js`), così l'invito sa dove cade ogni luogo e disegna i propri segnaposti. Il token resta nel Worker.

Configurazione (una volta sola):
1. Account su [mapbox.com](https://www.mapbox.com) → *Tokens* → crea un token con i permessi pubblici predefiniti (styles:tiles, styles:read).
2. `npx wrangler secret put MAPBOX_TOKEN` e incolla il token.
3. Facoltativo, lo stile The Sisi Lab: in **Mapbox Studio** crea uno stile (es. partendo da *Light*: fondo avorio, strade rosa cipria, niente negozi e icone) → *Share* → copia `utente/id-stile` in `wrangler.jsonc` → `vars.MAPBOX_STYLE`. Vuoto = `mapbox/streets-v12` (nomi di paesi e strade ben leggibili), che l'invito scalda leggermente per fonderlo con la carta. Nello stile personalizzato conviene tenere ben visibili i nomi di paesi e strade principali: è quello che serve agli ospiti per orientarsi.
4. `npm run deploy`.

Senza token tutto funziona lo stesso: l'Admin avvisa che la mappa non è stata creata e gli ospiti vedono solo i pulsanti dei navigatori. Mapbox ha un piano gratuito con un limite di richieste: qui si usa una richiesta per mappa (più una per il percorso) quando viene creata, non per visita. L'immagine ha più o meno la larghezza vera su telefono (400 × 300, scaricata a doppia risoluzione), così i nomi sulla mappa restano leggibili. Cambiando `MAPBOX_STYLE` le mappe già create restano com'erano; per rifarle c'è il pulsante *Rifai la mappa*, poi si salva. Gli inviti creati prima di questa modifica continuano a funzionare: finché non si aggiungono le coordinate mostrano solo i pulsanti.

### Dettaglio per persona e totali per il catering
Quando l'ospite indica in quanti sono, il modulo mostra **una scheda per persona**: nome (obbligatorio), menu speciale (vegetariano, vegano, bambino), allergeni e altre esigenze. È il campo `people` (`src/rsvp/PeopleField.jsx`); gli interruttori sono in *Modulo RSVP*. I dati stanno in `rsvps.data.people`: **nessuna migrazione del database**.

Nella pagina delle risposte (Admin e area della wedding planner) la sezione **Per il catering** mostra i totali già calcolati, con *Copia il riepilogo* e *CSV per persona* (una riga a testa, senza email). I conteggi sono in `src/rsvp/catering.js`, usato anche dal Worker per il CSV. Le risposte arrivate prima di questa versione hanno solo i dati del gruppo: finiscono in **Da verificare** e non entrano nei conteggi di menu e allergeni.

### Tavoli
Ogni evento ha tre schede: **Risposte**, **Tavoli** (`/admin/<slug>/tavoli`, `/risposte/<slug>/tavoli`) e, solo per The Sisi Lab, **Invito**. La wedding planner può disporre i tavoli del suo evento.
- Al primo accesso c'è solo il tavolo degli sposi, con accanto **+ Nuovo tavolo** (nome e quante persone).
- Si scelgono le persone, poi il tavolo. Le modifiche si salvano da sole; se due persone modificano insieme, la seconda riceve la versione aggiornata invece di sovrascrivere.
- Gli ospiti arrivano dalle risposte "Sì". Se una risposta cambia, chi resta mantiene il posto (abbinato per nome, poi per posizione) e chi non viene più compare in un avviso. Le persone aggiunte a mano non entrano nei totali del catering.
- Elenchi per tavolo, alfabetico e tableau, da copiare o in CSV.
- Codice: `src/seating/plan.js` (logica), `src/admin/Seating.jsx` (pagina). Dati nella tabella `seating`, che il Worker crea da solo al primo uso (migrazione `0004_seating.sql`, facoltativa).

### Anteprima WhatsApp e QR code
- **Anteprima**: al salvataggio l'Admin crea un'immagine JPEG 1200 × 630 con nomi, data e luogo (`src/admin/shareImage.js`, salvata in `config.share`). Il Worker scrive titolo, descrizione e immagine nell'HTML di `<slug>.thesisilab.com` e `/i/<slug>` (`invitePage` in `worker/index.js`): per questo in `wrangler.jsonc` `run_worker_first` comprende anche le pagine. Le bozze non mostrano nomi. Gli inviti già esistenti vanno aperti e salvati una volta per avere l'immagine.
- **QR code**: editor → *Pubblicazione*, in SVG (tipografia) e PNG 2000 px. Contiene direttamente il link dell'invito. Se cambia l'indirizzo o il dominio, il QR già stampato non vale più.
- **Domini esterni**: dopo questo aggiornamento il pacchetto .zip va riscaricato e ricaricato.

### Creare un invito su misura (da terminale)
```bash
npm run new:invitation -- sofia-giulio --names "Sofia & Giulio" --date 2027-06-11T17:00 --deadline 2027-05-01 --apply remote
```
Crea `src/invitations/sofia-giulio/` (copiata da `_template/`), registra l'evento nel database e stampa la **password dell'area riservata** (se non la passi con `--password`, la genera). Per cambiare solo password o scadenza: aggiungi `--db-only`.

### Personalizzare grafica e animazioni
In `src/invitations/<slug>/Invitation.jsx` la struttura è già pronta; si lavora solo su design:
- `<RsvpPage hero before after title>`: slot dove mettere copertina, busta, programma, illustrazioni, chiusura.
- `formProps.fields`: campi del form (parti da `DEFAULT_FIELDS`, aggiungi campi personalizzati: compaiono da soli nell'Admin e nel CSV).
- `formProps.renderField` / `renderSuccess`: disegni a mano un campo o la schermata di ringraziamento.
- `formProps.onSubmitted`: aggancio per far partire un'animazione dopo l'invio.
- CSS: `form[data-status="sending|sent|error"]`, `.rsvp-field[data-invalid]`, variabili `--rsvp-accent`, `--rsvp-paper`…
- Per un form completamente su misura: `useRsvpForm()` (solo logica, nessuna grafica).

Se un invitato risponde di nuovo con la stessa email, la risposta viene **aggiornata** (niente doppioni). Dopo la scadenza il form si chiude da solo. C'è un campo anti-spam invisibile.

### Inviti su <slug>.thesisilab.com
Ogni invito risponde anche su **`<slug>.thesisilab.com`** (es. `test-test.thesisilab.com`); il vecchio `thesisilab.com/i/<slug>` continua a funzionare. Su thesisilab.com l'Admin, l'email per la wedding planner e la schermata "Invito creato" usano già il sottodominio; su workers.dev resta `/i/<slug>`.

Configurazione (una volta sola):
1. **DNS** → *Add record*: tipo `A`, nome `*`, indirizzo `192.0.2.0`, **Proxied** (nuvola arancione). L'indirizzo è fittizio: a rispondere è il Worker. I record già esistenti (es. `www`) hanno la precedenza e restano com'erano.
2. `npm run deploy`: crea la route `*.thesisilab.com/*` verso il Worker (in `wrangler.jsonc`, insieme a `INVITE_DOMAIN`).
3. Il certificato HTTPS gratuito di Cloudflare (Universal SSL) copre già `*.thesisilab.com`: non serve altro.

Note: funziona un solo livello (`anna-luca.thesisilab.com`, non `a.b.thesisilab.com`). Alcuni nomi sono riservati e non si possono usare come indirizzo di un invito (`www`, `admin`, `api`, `mail`, `test`… elenco in `src/lib/inviteUrl.js` e `worker/index.js`). Su un sottodominio c'è solo l'invito: `/admin` e `/risposte` rimandano a thesisilab.com, e le API Admin restano chiuse perché richiedono Cloudflare Access.

### Inviti su un dominio esterno (pacchetto .zip)
In **+ Nuovo invito** (e nell'editor, sezione **Pubblicazione**) si sceglie dove verrà pubblicato l'invito:

| Scelta | Cosa succede |
|---|---|
| **Sul nostro dominio** | come sempre: a fine creazione c'è il link `<slug>.thesisilab.com` da mandare |
| **Su un dominio esterno** | si scrive il dominio (es. `sofiaegiulio.it`, oppure `sito.it/matrimonio` se va in una cartella): niente link, ma il pulsante **Scarica il pacchetto (.zip)** |

Il pacchetto (`invito-<slug>.zip`) è un sito statico: `index.html`, `assets/` (JS, CSS, immagini del template), `fonts/`, `audio/` e `LEGGIMI.txt` con le istruzioni. Si carica così com'è nella cartella principale del dominio (FTP, file manager dell'hosting, Netlify, Vercel, GitHub Pages…); funziona anche in una sottocartella, perché i percorsi sono relativi. Sull'hosting non servono database né PHP.

- **Contenuti e risposte restano su thesisilab.com.** Il pacchetto contiene solo il codice e il codice evento: testi, foto, programma e lo stato *Bozza/Online* si leggono ogni volta dalle API, quindi le modifiche fatte nell'editor arrivano da sole anche sul dominio esterno. Le risposte finiscono nello stesso database: Admin, area riservata della wedding planner e CSV funzionano come per gli altri inviti.
- **Quando riscaricarlo**: solo se cambia il dominio (per titolo e anteprima di WhatsApp in `index.html`) o dopo un aggiornamento del template/codice (`npm run deploy`).
- L'invito resta raggiungibile anche su `thesisilab.com/i/<slug>`, comodo per le prove. L'email per la wedding planner usa già il link del dominio esterno.
- Meglio che il dominio esterno abbia HTTPS: l'invito funziona anche in HTTP, ma senza lucchetto i browser segnalano la pagina come "non sicura" proprio dove l'invitato scrive nome ed email.

Come funziona nel codice:
- `npm run build:worker` lancia anche `build:export` (`EXPORT_BUILD=1`, entry `export.html` → `src/export/main.jsx`, base relativa `./`): la build finisce in `dist/_app/export/` con `files.json` (elenco dei file + file di `/public` da includere, vedi `EXPORT_PUBLIC` in `vite.config.js`).
- L'Admin (`src/admin/exportPackage.js`) scarica quei file, scrive in `index.html` lo slug e l'indirizzo delle API (`<script id="tsl-invite">`) più titolo e anteprima social, e crea lo .zip nel browser (`src/admin/zip.js`, nessuna dipendenza).
- Il Worker apre il CORS (`*`, senza credenziali) solo sulle API pubbliche `/api/events/<slug>`, `/api/rsvp/<slug>` e `/api/assets/<id>`, che sono già pubbliche: Admin e area riservata restano chiusi.
- Database: colonne `hosting` e `external_domain` (migrazione `0003_hosting.sql`). Dopo l'aggiornamento: `npm run db:migrate:remote` e poi `npm run deploy`. Gli inviti esistenti restano su thesisilab.com; finché la migrazione non è applicata funziona tutto tranne la scelta del dominio esterno.

### Admin su thesisilab.com/admin con Cloudflare Access
Il sito pubblico resta su GitHub Pages; su `thesisilab.com` il Worker risponde solo a `/admin`, `/risposte`, `/i/`, `/api/`, `/_app/` e ai file del template (elenco in `wrangler.jsonc` → `routes`).

- **/admin** (The Sisi Lab): Cloudflare chiede l'email e manda un codice; il Worker verifica a sua volta il JWT di Access (`Cf-Access-Jwt-Assertion`, firma RS256, AUD, emittente, scadenza, email ammesse). Senza JWT valido le API Admin rispondono 403, anche con un token: se Access è configurato male, l'Admin resta chiuso.
- **/risposte/<codice>** (wedding planner): fuori da Access, con codice evento e password. Vede solo presenti e CSV di quell'evento, non può modificare l'invito.

**Email alla wedding planner.** Nell'editor, sezione *Wedding planner e area riservata*: nome ed email della planner (restano privati: il Worker non li manda mai alla pagina pubblica), poi *Genera la password e prepara l'email* → testo pronto con link dell'invito, link all'area riservata, codice e password, da aprire nel programma di posta o copiare. La password non viene salvata in chiaro, quindi l'email si prepara quando la si genera.

Passaggi (una volta sola, dopo la "Prima configurazione" qui sotto):
1. **DNS**: in Cloudflare → DNS, il record di `thesisilab.com` deve essere **Proxied** (nuvola arancione), altrimenti le routes del Worker non scattano. Con GitHub Pages dietro il proxy, imposta SSL/TLS su **Full**.
2. **Pubblica il Worker**: `npm run deploy` (crea anche le routes su thesisilab.com).
3. **Zero Trust** (dashboard Cloudflare → Zero Trust): alla prima apertura scegli il *team name* → il dominio sarà `<team>.cloudflareaccess.com`. In *Settings → Authentication* lascia attivo **One-time PIN** (codice via email).
4. **Access → Applications → Add an application → Self-hosted**:
   - nome: `Admin The Sisi Lab`
   - destinazioni: `thesisilab.com` con percorso `admin`, poi `admin/*`, `api/admin` e `api/admin/*`
   - policy: *Allow* → Include → *Emails* → le vostre email
   - login: One-time PIN
5. Copia l'**Application Audience (AUD) Tag** dell'applicazione e compila in `wrangler.jsonc` → `vars`: `ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`), `ACCESS_AUD`, e facoltativamente `ADMIN_EMAILS` (le stesse email, come secondo controllo). Poi di nuovo `npm run deploy`.
6. Prova: `thesisilab.com/admin` → Cloudflare chiede l'email → codice → Admin. "Esci" chiude anche la sessione di Access.

Senza `ACCESS_AUD` (es. sviluppo locale) `/admin` chiede la password master `ADMIN_PASSWORD`. In produzione va sempre compilato.

### Richieste di modifica dall'Admin
Nella barra dell'Admin c'è il pulsante **✎ Suggerisci una modifica**: si sceglie il tipo (nuova funzione, modifica, problema), si scrive un titolo e una descrizione, e la richiesta diventa una **issue su GitHub** con etichette `admin` + `enhancement`/`modifica`/`bug`, l'email di chi l'ha mandata (da Cloudflare Access) e la pagina da cui è partita. Chi la manda non ha bisogno di un account GitHub.

Configurazione (una volta sola):
1. Su GitHub → Settings → Developer settings → **Fine-grained tokens** → *Generate new token*: solo il repository `thesisilab`, permesso **Issues: Read and write** (nient'altro). Scegli una scadenza e segnala in calendario quando rinnovarlo.
2. `npx wrangler secret put GITHUB_TOKEN` e incolla il token.
3. Il repository è in `wrangler.jsonc` → `vars.GITHUB_REPO` (già `FrancescoMartolini/thesisilab`).

Se le etichette `admin` e `modifica` non esistono nel repository, la issue viene creata lo stesso senza etichette: per averle, creale una volta in *Issues → Labels*. Senza token il pulsante offre un link per aprire la issue su github.com con i campi già compilati (lì serve un account GitHub).

### Prima configurazione Cloudflare (una volta sola)
```bash
npx wrangler login
npx wrangler d1 create thesisilab-rsvp      # copia il database_id in wrangler.jsonc
npm run db:migrate:remote
npx wrangler secret put ADMIN_PASSWORD      # password master The Sisi Lab
npx wrangler secret put SESSION_SECRET      # stringa casuale lunga
npx wrangler secret put GITHUB_TOKEN        # facoltativo: pulsante «Suggerisci una modifica» (vedi sopra)
npm run deploy
```
Il backend vive su Cloudflare (`worker/index.js`): GitHub Pages ospita solo file statici, quindi inviti e Admin vanno pubblicati con `npm run deploy` (build con JS/CSS in `/_app/`, per non sovrapporsi agli `/assets/` del sito su Pages). Se vuoi lasciare il sito su GitHub Pages, imposta `VITE_API_BASE` con l'indirizzo del Worker e aggiungi il dominio di Pages a `ALLOWED_ORIGINS` in `wrangler.jsonc`.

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

## Favicon, anteprime e Google
- **Favicon** (in `public/`): `favicon.svg` (browser moderni), `favicon.ico` (16/32/48 px), `apple-touch-icon.png` (180 px, iPhone), `icon-192.png` e `icon-512.png` (Android, `site.webmanifest`). È il monogramma TSL color ciliegia (#6C1412) su una tessera avorio; nella favicon i tratti sono leggermente ispessiti perché restino leggibili a 16 px. Il monogramma vettoriale ufficiale è in `public/assets/brand/monogram.svg` (usato anche come sfondo a motivo di Admin e Wedding Planner).
- **Anteprima dei link** (WhatsApp, Instagram, iMessage…): `public/og-image.jpg`, 1200 × 630 px. Titolo e testo in `index.html` (`og:title`, `og:description`).
- **Google**: titolo, descrizione, canonical e dati strutturati (`Organization`) in `index.html`; `public/robots.txt` e `public/sitemap.xml`. Se cambiano email, slogan o si aggiunge Instagram, aggiornare anche il blocco `application/ld+json` (per Instagram: `"sameAs": ["https://www.instagram.com/…"]`). Quando si aggiungono pagine pubbliche con un proprio indirizzo, vanno aggiunte alla sitemap.
- **Inviti privati**: tutto ciò che serve il Worker (inviti `/i/<slug>` e `<slug>.thesisilab.com`, `/risposte`, `/admin`, workers.dev) ha l'header `X-Robots-Tag: noindex, nofollow`, e la pagina React mette `noindex` anche nel `<head>`. Così nomi, date e luoghi degli sposi non finiscono su Google.

**Google Search Console (una volta sola, dopo la pubblicazione):**
1. [search.google.com/search-console](https://search.google.com/search-console) → *Aggiungi proprietà* → **Dominio** → `thesisilab.com`.
2. Google dà un record **TXT**: in Cloudflare → DNS → *Add record* → tipo `TXT`, nome `@`, contenuto quello di Google → *Verifica*.
3. *Sitemap* → `https://thesisilab.com/sitemap.xml` → *Invia*.
4. *Controllo URL* → `https://thesisilab.com/` → *Richiedi indicizzazione*. La comparsa nei risultati richiede di solito da qualche giorno a qualche settimana.

## Accessibilità e prestazioni
Navigazione da tastiera, focus visibili, `prefers-reduced-motion` (intro saltata), "Salta introduzione", animazioni solo con transform/opacity/clip-path, scroll mai bloccato oltre l'intro.
