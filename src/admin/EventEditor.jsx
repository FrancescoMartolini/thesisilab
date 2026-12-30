import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, uploadBlob, ApiError } from "../lib/api.js";
import {
  normalizeConfig, coupleTitle, assetUrl, newId, ACCENT_PRESETS, DRESS_PRESETS, MAX_DRESS_COLORS, parseHex, readableAccent, mapsLinkStatus,
  SEALS, SEAL_FONTS, SEAL_SIZE_MIN, SEAL_SIZE_MAX, MUSIC_ICONS, OPENINGS, CARDS, PAPER_PRESETS, INK_PRESETS, lightBackground,
  CUSTOM_STRUCTURES, CUSTOM_ORDERS, CUSTOM_PARTS, customOpening, customOn, effectiveSeal, effectiveCard, effectiveGarland,
} from "../templates/classic/defaults.js";
import { GARLANDS, garlandId } from "../templates/classic/garlands.js";
import { MAP_MODES, mapMode, wantedMaps, fitView, parseCoords, coordsFromMapsUrl, coordsText, routeWanted, savedRoute, routeKey, locatedPlaces } from "../templates/classic/maps.js";
import { SealThumb, SealFontThumb, FontThumb, EnvelopeThumb, CardThumb, BackgroundThumb, MusicIconThumb } from "../templates/classic/Thumbs.jsx";
import { FONTS, TEXT_SIZE_MIN, TEXT_SIZE_MAX } from "../templates/classic/fonts.js";
import { TRACKS, trackOf } from "../templates/classic/music.js";
import { prepareImage, prepareFavicon } from "./image.js";
import { makeShareImage, shareKey, shareWanted } from "./shareImage.js";
import EventTabs from "./EventTabs.jsx";
import QrCode from "./QrCode.jsx";
import PlannerEmail from "./PlannerEmail.jsx";
import DeleteDialog from "./DeleteDialog.jsx";
import { publicUrl, normalizeDomain } from "../lib/inviteUrl.js";
import { HostingChoice, PackageButton } from "./Hosting.jsx";

/**
 * Editor di un invito creato da template: un modulo diviso in sezioni + anteprima live (iframe /admin/preview).
 * Solo The Sisi Lab (password master) arriva qui.
 */
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function EventEditor({ slug, token, onBack, onTab, onAuthError }) {
  const [ev, setEv] = useState(null);
  const [c, setC] = useState(null);
  const [deadline, setDeadline] = useState("");
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [password, setPassword] = useState("");
  const [hosting, setHosting] = useState("thesisilab");
  const [domain, setDomain] = useState("");

  const fail = useCallback((x, text) => {
    if (x instanceof ApiError && x.status === 401) return onAuthError();
    setMsg(text);
  }, [onAuthError]);

  useEffect(() => {
    api(`/api/admin/events/${slug}`, { token })
      .then(({ event }) => {
        if (event.kind === "card") return onTab("responses");   // bigliettino fisico: niente da modificare
        setEv(event);
        setC(normalizeConfig(event.config));
        setDeadline(event.deadline ? event.deadline.slice(0, 10) : "");
        setHosting(event.hosting || "thesisilab");
        setDomain(event.external_domain || "");
      })
      .catch((x) => fail(x, x instanceof ApiError && x.status === 404 ? "Evento non trovato." : "Errore di caricamento."));
  }, [slug, token, fail]);

  // avviso se si chiude la pagina con modifiche non salvate
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    addEventListener("beforeunload", h);
    return () => removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = useCallback((path, value) => {
    setC((prev) => {
      const next = structuredClone(prev);
      const keys = path.split(".");
      let o = next;
      for (const k of keys.slice(0, -1)) o = o[k];
      o[keys.at(-1)] = value;
      return next;
    });
    setDirty(true); setMsg("");
  }, []);

  /**
   * Crea le immagini delle mappe che mancano o non corrispondono più ai luoghi.
   * Il Worker scarica la mappa da Mapbox, qui la ricomprimiamo (WebP) e la salviamo tra le immagini dell'invito.
   * Ritorna { config, made, error }.
   */
  const buildMaps = async (conf, force = false) => {
    let next = conf, made = 0, routeError = "";
    // 1. percorso in auto tra i luoghi (mappa unica, almeno due luoghi): va calcolato prima, perché la mappa deve inquadrarlo
    if (routeWanted(conf) && (force || !savedRoute(conf))) {
      const key = routeKey(locatedPlaces(conf).map((x) => x.at));
      try {
        const { coords, legs } = await api(`/api/admin/route?points=${encodeURIComponent(key)}`, { token });
        next = structuredClone(conf);
        next.places.route_data = { key, coords, legs };
        made++;
      } catch (x) {
        if (x instanceof ApiError && x.status === 401) throw x;
        routeError = x instanceof ApiError && x.code === "not_found" ? "Percorso non trovato tra questi luoghi: la mappa mostra solo i segnaposti." : "";
        if (!routeError && !(x instanceof ApiError && x.code === "map_not_configured")) routeError = "Percorso non calcolato: Mapbox non ha risposto. Riprova tra poco.";
      }
    }
    // 2. immagini delle mappe
    const todo = wantedMaps(next).filter((m) => force || !m.fresh);
    if (!todo.length) return { config: next, made, error: routeError || undefined };
    next = structuredClone(next);
    try {
      for (const m of todo) {
        const view = fitView(m.fit, m.w, m.h);
        const res = await api(`/api/admin/map?center=${view.center.join(",")}&zoom=${view.zoom}&w=${m.w}&h=${m.h}`, { token, raw: true });
        const src = await res.blob();
        const blob = await prepareImage(new File([src], "mappa.png", { type: src.type || "image/png" }));
        const { url } = await uploadBlob(`/api/admin/events/${slug}/assets`, blob, token);
        const keys = m.path.split(".");
        let o = next;
        for (const k of keys.slice(0, -1)) o = o[k];
        o[keys.at(-1)] = { url, key: m.key, ...view, w: m.w, h: m.h };
        made++;
      }
      return { config: next, made, error: routeError || undefined };
    } catch (x) {
      if (x instanceof ApiError && x.status === 401) throw x;
      const error = x instanceof ApiError && x.code === "map_not_configured"
        ? "Mappa non creata: manca il token Mapbox (MAPBOX_TOKEN, vedi README). Gli ospiti vedono comunque i pulsanti dei navigatori."
        : "Mappa non creata: Mapbox non ha risposto. Riprova tra poco.";
      return { config: next, made, error };
    }
  };

  const [mapBusy, setMapBusy] = useState(false);
  const makeMaps = async (force) => {
    setMapBusy(true); setMsg("Creo la mappa…");
    try {
      const r = await buildMaps(c, force);
      if (r.made) { setC(r.config); setDirty(true); }
      setMsg(r.error || (r.made ? "Mappa pronta. Ricordati di salvare." : "La mappa è già aggiornata."));
    } catch (x) { fail(x, "Mappa non creata."); }
    finally { setMapBusy(false); }
  };

  const save = async (extra = {}) => {
    const extDomain = hosting === "external" ? normalizeDomain(domain) : "";
    if (hosting === "external" && !extDomain) return setMsg("Scrivi un dominio esterno valido (sezione \"Pubblicazione\").");
    setBusy(true); setMsg("");
    try {
      // le mappe si aggiornano da sole quando si salva (luoghi o coordinate cambiati)
      const maps = await buildMaps(c);
      let config = maps.config, shareError = "";
      // anteprima del link: si rifà da sola quando cambiano nomi, data, luogo o colori. Se non riesce, si salva lo stesso
      if (shareWanted(config)) {
        try {
          const { url } = await uploadBlob(`/api/admin/events/${slug}/assets`, await makeShareImage(config), token);
          config = { ...config, share: { image: url, key: shareKey(config) } };
        } catch (x) {
          if (x instanceof ApiError && x.status === 401) throw x;
          shareError = "Immagine di anteprima del link non creata: riprova a salvare.";
        }
      }
      if (config !== c) setC(config);
      const title = coupleTitle(config) || ev.title;
      const where = { hosting, ...(hosting === "external" ? { external_domain: extDomain } : {}) };
      const { event } = await api(`/api/admin/events/${slug}`, { method: "PUT", token, body: { title, deadline, config, ...where, ...extra } });
      setEv(event); setDirty(false);
      const done = extra.published === true ? "Invito pubblicato." : extra.published === false ? "Invito tornato in bozza." : "Modifiche salvate.";
      setMsg([done, maps.error, shareError].filter(Boolean).join(" "));
    } catch (x) {
      fail(x, x instanceof ApiError && x.status === 413 ? "Troppi contenuti: accorcia qualche testo."
        : x instanceof ApiError && x.body?.fields?.external_domain ? "Il dominio esterno non è valido (es. sofiaegiulio.it)."
        : x instanceof ApiError && x.code === "db_migration_needed" ? "Il database online va aggiornato: lancia una volta «npm run db:migrate:remote» e riprova."
        : "Salvataggio non riuscito. Riprova.");
    }
    finally { setBusy(false); }
  };

  const geocodePlace = async (p) => {
    const q = [p.name, p.address].filter(Boolean).join(", ");
    if (!q) throw new Error("Scrivi prima il nome o l'indirizzo del luogo.");
    try { return await api(`/api/admin/geocode?q=${encodeURIComponent(q)}&lang=${c.lang}`, { token }); }
    catch (x) {
      if (x instanceof ApiError && x.status === 401) { onAuthError(); throw new Error(""); }
      if (x instanceof ApiError && x.code === "map_not_configured") throw new Error("Ricerca non disponibile: manca il token Mapbox. Incolla le coordinate a mano.");
      if (x instanceof ApiError && x.status === 404) throw new Error("Luogo non trovato: controlla l'indirizzo o incolla le coordinate a mano.");
      throw new Error("Ricerca non riuscita. Riprova.");
    }
  };

  const upload = async (path, file, prepare = prepareImage) => {
    setMsg("Caricamento immagine…");
    try {
      const blob = await prepare(file);
      const { url } = await uploadBlob(`/api/admin/events/${slug}/assets`, blob, token);
      set(path, url); setMsg("");
    } catch (x) { fail(x, x.message && !(x instanceof ApiError) ? x.message : "Caricamento non riuscito."); }
  };

  const resetPassword = async () => {
    if (!confirm("Generare una nuova password per l'area riservata? Se la wedding planner ne ha già una, smetterà di funzionare.")) return;
    try { setPassword((await api(`/api/admin/events/${slug}/password`, { method: "POST", token })).password); }
    catch (x) { fail(x, "Non è stato possibile generare la password."); }
  };

  const [deleting, setDeleting] = useState(false);

  if (!c) return <main className="adm-main">{msg ? <p className="adm-error">{msg}</p> : <p className="adm-muted">Caricamento…</p>}</main>;

  const external = ev.hosting === "external";        // com'è salvato (il pacchetto usa la versione salvata)
  const link = publicUrl(ev);
  const ctx = { c, set, upload };
  // flag "Su misura": spento = nessuna scelta su misura visibile (una forma "custom" salvata si mostra come la sua riserva)
  const flag = customOn(c);
  const sealSel = flag ? c.design.seal : effectiveSeal(c);
  const cardSel = flag ? c.design.card : effectiveCard(c);
  const garlandSel = flag ? garlandId(c.design.garland) : effectiveGarland(c);   // la ghirlanda si sceglie solo con "Senza bigliettino"

  return (
    <div className="ed">
      <main className="ed-form">
        <button className="adm-ghost adm-back" onClick={() => (!dirty || confirm("Ci sono modifiche non salvate. Uscire comunque?")) && onBack()}>‹ Tutti gli eventi</button>
        <EventTabs active="edit" invite onTab={(v) => (!dirty || confirm("Ci sono modifiche non salvate. Uscire comunque?")) && onTab(v)} />
        <header className="ed-head">
          <h1>{coupleTitle(c) || ev.title}</h1>
          <p className="adm-muted">
            <span className={`adm-pill ${ev.published ? "yes" : "draft"}`}>{ev.published ? "Online" : "Bozza"}</span>{" "}
            <a href={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, "")}</a>
            {external && <span className="adm-muted"> · dominio esterno</span>}
          </p>
          <div className="ed-row">
            <button className="adm-secondary ed-preview-btn" onClick={() => setShowPreview(true)}>Anteprima</button>
            <button className="adm-del ed-delete" onClick={() => setDeleting(true)}>Elimina invito</button>
          </div>
        </header>

        <Section title="Sposi e data" open>
          <div className="ed-2">
            <Text label="Nome 1" value={c.couple.name1} onChange={(v) => set("couple.name1", v)} />
            <Text label="Nome 2" value={c.couple.name2} onChange={(v) => set("couple.name2", v)} />
          </div>
          <div className="ed-2">
            <Text label="Data e ora" type="datetime-local" value={c.date} onChange={(v) => set("date", v)} />
            <Text label="Iniziali sul sigillo" value={c.couple.initials} placeholder="automatiche" maxLength={4} onChange={(v) => set("couple.initials", v)} />
          </div>
          <Text label="Luogo (scritto sul biglietto)" value={c.venue_short} placeholder="es. Borgo Stomennano" onChange={(v) => set("venue_short", v)} />
          <Select label="Lingua dell'invito" value={c.lang} onChange={(v) => set("lang", v)} options={[["it", "Italiano"], ["en", "English"]]} />
          <AccentField value={c.accent} onChange={(v) => set("accent", v)} />
          <ImageField label="Favicon: logo degli sposi (PNG)" path="favicon" {...ctx} accept="image/png" prepare={prepareFavicon}
            hint="L'icona nella scheda del browser. Meglio un PNG quadrato con sfondo trasparente e un segno semplice, es. le iniziali: si vede molto piccola. Se manca, resta quella di The Sisi Lab." />
        </Section>

        <Section title="Stile del biglietto" open>
          <CustomDesign {...ctx} />
          {!flag && <>
          <StyleChoice title="Apertura della busta" options={OPENINGS} value={c.design.opening} onChange={(v) => set("design.opening", v)}
            thumb={(v) => <EnvelopeThumb config={c} opening={v} />} />
          <ColorChoice label="Colore della busta" value={c.design.envelope_color} presets={PAPER_PRESETS} onChange={(v) => set("design.envelope_color", v)} />
          </>}

          {(!flag || c.design.custom.seal) && <>
          <StyleChoice title="Ceralacca" options={flag ? SEALS : SEALS.filter(([v]) => v !== "custom")} value={sealSel} onChange={(v) => set("design.seal", v)}
            thumb={(v) => <SealThumb config={c} shape={v} />} />
          {sealSel === "custom" && <CustomSeal {...ctx} />}
          {sealSel === "custom" && !c.design.seal_custom_initials ? null : sealSel !== "pearl"
            ? <StyleChoice title="Font delle iniziali" options={SEAL_FONTS} value={c.design.seal_font || "garamond"} onChange={(v) => set("design.seal_font", v)}
                thumb={(v) => <SealFontThumb config={c} font={v} />} />
            : <p className="adm-muted adm-small">La ceralacca con perla non ha iniziali.</p>}
          {(sealSel === "custom" ? c.design.seal_custom_initials : sealSel !== "pearl") &&
            <Range label="Dimensione delle iniziali" min={TEXT_SIZE_MIN} max={TEXT_SIZE_MAX} step={5} unit="%" value={c.design.seal_text_size ?? 100} onChange={(v) => set("design.seal_text_size", v)} />}
          <Range label="Dimensione della ceralacca" min={SEAL_SIZE_MIN} max={SEAL_SIZE_MAX} step={5} unit="%"
            value={c.design.seal_size ?? 100} onChange={(v) => set("design.seal_size", v)}
            hint={c.intro.enabled ? "100% è la misura originale. Mentre la regoli, l'anteprima mostra la busta chiusa." : "Si vede solo con «Busta con sigillo all'apertura» attiva (sezione Copertina e apertura)."} />
          {sealSel === "custom"
            ? c.design.seal_custom_initials && <ColorChoice label="Colore delle iniziali" value={c.design.seal_text_color} presets={[["#f7f1e8", "Avorio"], ["#c9a227", "Oro"], ...INK_PRESETS]} autoLabel="Avorio" onChange={(v) => set("design.seal_text_color", v)} />
            : <ColorChoice label="Colore della ceralacca" value={c.design.seal_color} presets={INK_PRESETS} onChange={(v) => set("design.seal_color", v)} />}
          </>}

          <StyleChoice title="Bigliettino" options={flag ? CARDS : CARDS.filter(([v]) => v !== "custom")} value={cardSel} onChange={(v) => set("design.card", v)}
            thumb={(v) => <CardThumb config={c} patch={{ card: v }} />} />
          {cardSel === "custom" ? <CustomCard {...ctx} /> : <>
          {cardSel !== "none" && <ColorChoice label="Colore del bigliettino" value={c.design.card_color} presets={PAPER_PRESETS} onChange={(v) => set("design.card_color", v)} />}

          {cardSel === "none" && <>
          <StyleChoice title="Ghirlanda sul bigliettino" options={[...GARLANDS.map((g) => [g.id, g.label]), ...(flag ? [["custom", "Su misura"]] : [])]}
            value={garlandSel} onChange={(v) => set("design.garland", v)}
            thumb={(v) => <CardThumb config={c} patch={{ garland: v }} />} />
          {garlandSel === "custom" && <CustomGarland {...ctx} />}
          {garlandSel !== "none" && <>
            <p className="adm-muted adm-small">Con una ghirlanda, sotto c'è un cartoncino rettangolare liscio.</p>
            <ColorChoice label="Colore del cartoncino" value={c.design.card_color} presets={PAPER_PRESETS} autoLabel="Carta avorio"
              fix={lightBackground} fixNote="Colore troppo scuro per leggere i testi: l'abbiamo schiarito" onChange={(v) => set("design.card_color", v)} />
          </>}
          {garlandSel !== "none" && (garlandSel !== "custom" || c.design.garland_recolor) && <ColorChoice label="Colore della ghirlanda" value={c.design.garland_color} presets={INK_PRESETS} autoLabel="Come la pagina" onChange={(v) => set("design.garland_color", v)} />}
          </>}
          </>}

          <h3 className="ed-sub">Font dei testi</h3>
          <TextStyle title="Nomi degli sposi" kind="names" fallback="script" sample="Sofia" c={c} set={set} />
          <TextStyle title="Titoli delle sezioni" kind="titles" fallback="script" sample="Dove" c={c} set={set} />

          <h3 className="ed-sub">Sfondo</h3>
          <div className="ed-bgrow">
            <BackgroundThumb color={c.design.background_color} />
            <ColorChoice label="Colore dello sfondo (la texture della carta resta)" value={c.design.background_color} presets={PAPER_PRESETS} autoLabel="Carta avorio"
              fix={lightBackground} fixNote="Colore troppo scuro per leggere i testi: l'abbiamo schiarito" onChange={(v) => set("design.background_color", v)} />
          </div>
          {c.cover.image && cardSel !== "custom" && <p className="ed-warn">Hai caricato un biglietto illustrato: sostituisce il bigliettino, quindi forma, colore e ghirlanda del bigliettino non si vedono.</p>}
        </Section>

        <Section title="Copertina e apertura">
          <Text label="Frase sotto i nomi" value={c.cover.invite_line} placeholder={c.lang === "en" ? "are glad to invite you to celebrate their love" : "sono felici di invitarvi a celebrare il loro amore"} onChange={(v) => set("cover.invite_line", v)} />
          {cardSel === "custom"
            ? <p className="adm-muted adm-small">Il biglietto è quello «Su misura» scelto in Stile del biglietto → Bigliettino.</p>
            : <ImageField label="Biglietto illustrato (facoltativo)" hint="Se lo carichi, sostituisce il biglietto in rilievo con i testi." path="cover.image" {...ctx} />}
          <Toggle label="Busta con sigillo all'apertura" checked={c.intro.enabled} onChange={(v) => set("intro.enabled", v)} />
          <Toggle label="Musica di sottofondo (parte al tocco del sigillo)" checked={c.intro.music} onChange={(v) => set("intro.music", v)} disabled={!c.intro.enabled} />
          {c.intro.enabled && c.intro.music && <>
            {TRACKS.length > 1 && <>
              <Select label="Brano" value={trackOf(c.intro.track).id} onChange={(v) => set("intro.track", v)} options={TRACKS.map((t) => [t.id, t.label])} />
              <audio controls preload="none" src={`${base}/audio/${trackOf(c.intro.track).file}`} style={{ width: "100%" }} aria-label="Ascolta il brano scelto" />
            </>}
            <StyleChoice title="Icona della musica" options={MUSIC_ICONS} value={c.design.music_icon || "note"} onChange={(v) => set("design.music_icon", v)}
              thumb={(v) => <MusicIconThumb config={c} kind={v} />} />
            <p className="adm-muted adm-small">Le icone animate stanno in basso a sinistra e si muovono a ritmo della musica; al tocco gli ospiti la mettono in pausa. "Nota" è il pulsante fermo in basso a destra.</p>
          </>}
          <Toggle label="Conto alla rovescia" checked={c.countdown.enabled} onChange={(v) => set("countdown.enabled", v)} />
        </Section>

        <Section title="Programma" enabled={c.schedule.enabled} onToggle={(v) => set("schedule.enabled", v)}>
          <Text label="Titolo" value={c.schedule.title} placeholder={c.lang === "en" ? "The programme" : "Il programma"} onChange={(v) => set("schedule.title", v)} />
          <List items={c.schedule.items} onChange={(v) => set("schedule.items", v)} empty={{ time: "", title: "" }} addLabel="Aggiungi momento"
            render={(it, up) => (<div className="ed-2 ed-2--narrow">
              <Text label="Ora" value={it.time} placeholder="17:00" onChange={(v) => up({ time: v })} />
              <Text label="Momento" value={it.title} placeholder="Cerimonia" onChange={(v) => up({ title: v })} />
            </div>)} />
        </Section>

        <Section title="Luoghi e indicazioni" enabled={c.places.enabled} onToggle={(v) => set("places.enabled", v)}>
          <List items={c.places.items} onChange={(v) => set("places.items", v)} empty={{ label: "", name: "", address: "", time: "", maps_url: "", coords: "" }} addLabel="Aggiungi luogo"
            render={(it, up) => (<>
              <div className="ed-2">
                <Text label="Che cosa" value={it.label} placeholder="Cerimonia / Ricevimento" onChange={(v) => up({ label: v })} />
                <Text label="Ora" value={it.time} placeholder="17:00" onChange={(v) => up({ time: v })} />
              </div>
              <Text label="Nome del luogo" value={it.name} onChange={(v) => up({ name: v })} />
              <Text label="Indirizzo" value={it.address} onChange={(v) => up({ address: v })} />
              <MapsField value={it.maps_url} onChange={(v) => up({ maps_url: v })} />
              <CoordsField place={it} onChange={(v) => up({ coords: v })} geocode={geocodePlace} />
            </>)} />
          <Select label="Mappa" value={mapMode(c)} onChange={(v) => set("places.map_mode", v)} options={MAP_MODES} />
          {mapMode(c) === "combined" && locatedPlaces(c).length > 1 && <>
            <Toggle label="Disegna il percorso in auto tra i luoghi (con distanza e tempo)" checked={c.places.route !== false} onChange={(v) => set("places.route", v)} />
            {c.places.route !== false && <p className="adm-muted adm-small">Il percorso segue l'ordine dei luoghi qui sopra (1 → 2 → 3). Si calcola da solo quando salvi.</p>}
          </>}
          <MapPanel c={c} busy={mapBusy} onMake={makeMaps} />
        </Section>

        <Section title="Immagine del luogo" enabled={c.venue_image.enabled} onToggle={(v) => set("venue_image.enabled", v)}>
          <ImageField label="Illustrazione o foto" path="venue_image.image" {...ctx} />
          <Text label="Descrizione per chi non vede l'immagine" value={c.venue_image.alt} onChange={(v) => set("venue_image.alt", v)} />
        </Section>

        <Section title="Dress code" enabled={c.dress.enabled} onToggle={(v) => set("dress.enabled", v)}>
          <Area label="Indicazioni" value={c.dress.text} onChange={(v) => set("dress.text", v)} />
          <DressColors colors={c.dress.colors || []} onChange={(v) => set("dress.colors", v)} />
          <ImageField label="Illustrazione (facoltativa)" path="dress.image" {...ctx} />
        </Section>

        <Section title="Informazioni utili" hint="Hotel, navetta, lista nozze, IBAN…" enabled={c.info.enabled} onToggle={(v) => set("info.enabled", v)}>
          <List items={c.info.items} onChange={(v) => set("info.items", v)} empty={{ title: "", text: "" }} addLabel="Aggiungi informazione"
            render={(it, up) => (<>
              <Text label="Titolo" value={it.title} onChange={(v) => up({ title: v })} />
              <Area label="Testo" value={it.text} onChange={(v) => up({ text: v })} />
            </>)} />
        </Section>

        <Section title="Modulo RSVP" open>
          <div className="ed-2">
            <Text label="Rispondere entro" type="date" hint="Vuoto = sempre aperto" value={deadline} onChange={(v) => { setDeadline(v); setDirty(true); }} />
            <Text label="Persone max per risposta" type="number" min={1} max={20} value={c.rsvp.guests_max} onChange={(v) => set("rsvp.guests_max", Number(v) || 1)} />
          </div>
          <Toggle label="Chiedi gli allergeni di ogni persona (i 14 della normativa UE, da toccare)" checked={c.rsvp.allergens} onChange={(v) => set("rsvp.allergens", v)} />
          <Toggle label="Chiedi menu speciale (vegetariano, vegano, bambino) e altre esigenze di ogni persona" checked={c.rsvp.diet} onChange={(v) => set("rsvp.diet", v)} />
          <Toggle label="Spazio per un messaggio agli sposi" checked={c.rsvp.message} onChange={(v) => set("rsvp.message", v)} />
          <Text label="Link all'informativa privacy" value={c.rsvp.privacy_url} placeholder="https://…" onChange={(v) => set("rsvp.privacy_url", v)} />
          <h3 className="ed-sub">Domande in più</h3>
          <List items={c.rsvp.questions} onChange={(v) => set("rsvp.questions", v)} empty={() => ({ id: newId(), label: "", type: "yesno", options: [], only_if_attending: true, required: false })} addLabel="Aggiungi domanda"
            render={(it, up) => (<>
              <Text label="Domanda" value={it.label} placeholder="es. Userai la navetta?" onChange={(v) => up({ label: v })} />
              <Select label="Tipo di risposta" value={it.type} onChange={(v) => up({ type: v })}
                options={[["yesno", "Sì / No"], ["choice", "Scelta tra opzioni"], ["text", "Testo libero"]]} />
              {it.type === "choice" && (
                <Text label="Opzioni (separate da virgola)" value={(it.options || []).join(", ")} onChange={(v) => up({ options: v.split(",").map((s) => s.trim()).filter(Boolean) })} />
              )}
              <Toggle label="Solo per chi partecipa" checked={it.only_if_attending} onChange={(v) => up({ only_if_attending: v })} />
              <Toggle label="Obbligatoria" checked={it.required} onChange={(v) => up({ required: v })} />
            </>)} />
        </Section>

        <Section title="Messaggio finale">
          <Area label="Testo" value={c.closing.text} placeholder={c.lang === "en" ? "We can't wait to celebrate with you." : "Non vediamo l'ora di festeggiare con voi."} onChange={(v) => set("closing.text", v)} />
        </Section>

        <Section title="Pubblicazione" open={!ev.published}>
          <HostingChoice hosting={hosting} domain={domain} slug={slug}
            onHosting={(v) => { setHosting(v); setDirty(true); setMsg(""); }}
            onDomain={(v) => { setDomain(v); setDirty(true); setMsg(""); }} />
          {hosting !== (ev.hosting || "thesisilab") || (hosting === "external" && normalizeDomain(domain) !== ev.external_domain)
            ? <p className="ed-warn">Salva per applicare la modifica{hosting === "external" ? ", poi scarica il pacchetto" : ""}.</p>
            : external
              ? <>
                  <p className="adm-muted">Carica il contenuto del pacchetto nella cartella principale di <strong>{ev.external_domain}</strong> (istruzioni nel file LEGGIMI.txt).
                    Testi, foto e "Pubblica / Rimetti in bozza" si aggiornano da soli anche lì: il pacchetto va riscaricato solo se cambia il dominio o se aggiorniamo il modello.
                    L'invito resta visibile anche su <a href={`${location.origin}${base}/i/${slug}`} target="_blank" rel="noreferrer">{location.host}{base}/i/{slug}</a>, comodo per le prove.</p>
                  <PackageButton ev={ev} />
                </>
              : <p className="adm-muted">Il link da mandare agli invitati è <strong>{link.replace(/^https?:\/\//, "")}</strong>.</p>}
          {hosting === (ev.hosting || "thesisilab") && (hosting !== "external" || normalizeDomain(domain) === ev.external_domain) &&
            <QrCode link={link} slug={slug} accent={readableAccent(c.accent).color} published={ev.published} />}
          <h3 className="ed-sub">Anteprima su WhatsApp</h3>
          {c.share.image
            ? <figure className="ed-share"><img src={assetUrl(c.share.image)} alt="Anteprima del link con i nomi degli sposi" />
                <figcaption className="adm-muted adm-small">Si aggiorna da sola quando salvi.{external ? " Sul dominio esterno va riscaricato e ricaricato il pacchetto." : ""} Manda il link solo dopo la pubblicazione: WhatsApp può ricordare a lungo la prima anteprima.</figcaption></figure>
            : <p className="adm-muted">L'immagine con i nomi degli sposi si crea al prossimo salvataggio.</p>}
        </Section>

        <Section title="Wedding planner e area riservata" open={!ev.published}>
          <p className="adm-muted">La wedding planner vede presenti e CSV, e dispone i tavoli, su <strong>{location.host}{base}/risposte/{slug}</strong> con codice evento <strong>{slug}</strong> e password. Nome ed email restano qui: non compaiono nell'invito.</p>
          <div className="ed-2">
            <Text label="Nome della wedding planner" value={c.private.planner_name} onChange={(v) => set("private.planner_name", v)} />
            <Text label="Email della wedding planner" type="email" value={c.private.planner_email} onChange={(v) => set("private.planner_email", v)} autoComplete="off" />
          </div>
          {password
            ? <PlannerEmail title={coupleTitle(c) || ev.title} slug={slug} password={password} plannerName={c.private.planner_name} plannerEmail={c.private.planner_email} published={ev.published} invite={link} />
            : <button type="button" className="adm-primary ed-start" onClick={resetPassword}>Genera la password e prepara l'email</button>}
        </Section>

        <div className="ed-bar">
          <span className="ed-status" role="status">{msg || (dirty ? "Modifiche non salvate" : "")}</span>
          <button className="adm-primary" onClick={() => save()} disabled={busy || (!dirty && !shareWanted(c))}>{busy ? "Salvataggio…" : "Salva"}</button>
          {ev.published
            ? <button className="adm-secondary" onClick={() => save({ published: false })} disabled={busy}>Rimetti in bozza</button>
            : <button className="adm-secondary" onClick={() => save({ published: true })} disabled={busy}>Salva e pubblica</button>}
          {ev.published && <button className="adm-ghost" onClick={() => { navigator.clipboard?.writeText(link); setMsg("Link copiato."); }}>Copia link</button>}
        </div>
      </main>

      <Preview config={c} template={ev.template} open={showPreview} onClose={() => setShowPreview(false)} />
      {deleting && <DeleteDialog event={{ ...ev, title: coupleTitle(c) || ev.title }} token={token} onAuthError={onAuthError}
        onClose={() => setDeleting(false)} onDeleted={() => { setDirty(false); onBack(); }} />}
    </div>
  );
}

/* ---------- anteprima in un "telefono" ---------- */

function Preview({ config, template, open, onClose }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    const h = (e) => { if (e.origin === location.origin && e.data?.type === "sisilab-preview-ready") setReady(true); };
    addEventListener("message", h);
    return () => removeEventListener("message", h);
  }, []);
  // quando cambia la dimensione della ceralacca, l'anteprima torna alla busta chiusa per farla vedere
  const sealSize = `${config.design?.seal_size}|${config.design?.seal_text_size}`;
  const firstSize = useRef(true);
  useEffect(() => {
    if (firstSize.current) { firstSize.current = false; return; }
    if (config.intro.enabled) setReplay((n) => n + 1);
  }, [sealSize]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => ref.current?.contentWindow?.postMessage({ type: "sisilab-preview", template, config, replay }, location.origin), 150);
    return () => clearTimeout(id);
  }, [ready, config, template, replay]);
  return (
    <aside className={`ed-preview ${open ? "open" : ""}`} aria-label="Anteprima">
      <div className="ed-preview-bar">
        <button type="button" className="adm-ghost" onClick={() => setReplay((n) => n + 1)} disabled={!config.intro.enabled}>Rivedi l'apertura</button>
        <button type="button" className="adm-ghost ed-preview-close" onClick={onClose}>Chiudi anteprima</button>
      </div>
      <div className="ed-phone"><iframe ref={ref} title="Anteprima dell'invito" src={`${base}/admin/preview`} /></div>
    </aside>
  );
}

/* ---------- busta e bigliettino su misura ---------- */

const CUSTOM_HINTS = {
  flaps: {
    top: "Solo il lembo in alto, lasciato nella sua posizione sulla tavola (il resto trasparente). Si apre ruotando sul bordo superiore della busta.",
    bot: "Solo il lembo in basso, nella sua posizione sulla tavola. Si apre ruotando sul bordo inferiore della busta.",
    l: "Solo il lembo sinistro, nella sua posizione sulla tavola. Si apre ruotando sul bordo sinistro della busta.",
    r: "Solo il lembo destro, nella sua posizione sulla tavola. Si apre ruotando sul bordo destro della busta.",
  },
  doors: {
    l: "Solo l'anta sinistra, nella sua posizione sulla tavola (la metà destra resta trasparente). Si apre ruotando sul bordo sinistro della busta.",
    r: "Solo l'anta destra, nella sua posizione sulla tavola (la metà sinistra resta trasparente). Si apre ruotando sul bordo destro della busta.",
  },
  single: {
    flap: "Solo il lembo, chiuso, con la punta verso il basso e nella sua posizione sulla tavola (il resto trasparente). Si alza ruotando sul bordo in alto della busta. La punta va a circa il 60% dell'altezza: lì si appoggia la ceralacca.",
    pocket: "La busta vista da dietro senza il lembo: i due lembi laterali e quello in basso già incollati, con l'apertura in alto trasparente. Sta davanti al bigliettino, che si vede entrare e uscire da qui.",
  },
};

/** Proporzioni della tavola: 9:16 per 4 e 2 lembi (tutto schermo), 162:114 (busta C6 orizzontale) per un lembo. */
const BOARD = { flaps: [9 / 16, "9:16"], doors: [9 / 16, "9:16"], single: [162 / 114, "162:114"] };

/**
 * Flag "su misura": spento = aperture e bigliettini del template (sezione qui sotto).
 * Acceso = The Sisi Lab carica i lembi (4 o 2), l'interno della busta e il bigliettino.
 */
function CustomDesign({ c, set, upload }) {
  const k = c.design.custom;
  const state = customOpening(c);
  const p = (x) => `design.custom.${x}`;
  return (
    <div className="ed-custom">
      <Toggle label="Su misura (busta, ceralacca e bigliettino caricati da noi)" checked={k.enabled} onChange={(v) => set(p("enabled"), v)} />
      {!k.enabled
        ? <p className="adm-muted adm-small">Spento: solo buste, ceralacche e bigliettini pronti. Acceso: qui carichi i lembi della busta, e tra le ceralacche e i bigliettini qui sotto compare anche «Su misura».</p>
        : <>
          <details className="ed-guide" open={!state.active}>
            <summary>Come preparare i file</summary>
            {k.structure === "single" ? <ol>
              <li><b>Una sola tavola orizzontale 162:114</b> (le proporzioni di una busta C6), per esempio 1620 × 1140 px. La busta chiusa riempie tutta la tavola: sullo schermo sta al centro, appoggiata sulla carta.</li>
              <li><b>Tre pezzi, ognuno su un livello a sé</b> ed esportati dalla stessa tavola: il lembo, la tasca (la busta senza il lembo) e l'interno della busta. Facoltativo un quarto: l'interno del lembo.</li>
              <li><b>Non ritagliate e non spostate i pezzi</b>: ognuno resta nella sua posizione e tutto il resto della tavola è trasparente.</li>
              <li><b>Lembo e tasca in PNG con sfondo trasparente</b> (va bene anche WebP): nella tasca l'apertura in alto deve restare trasparente, altrimenti il bigliettino non si vede uscire.</li>
              <li><b>Niente ombre disegnate</b>: le aggiunge l'invito.</li>
              <li><b>Il bigliettino non si carica qui</b>: è quello scelto in «Bigliettino» qui sotto, coricato dentro la busta. Esce, si raddrizza e diventa la copertina dell'invito.</li>
            </ol> : <ol>
              <li><b>Una sola tavola verticale 9:16</b>, per esempio 1080 × 1920 px: è la forma dello schermo del telefono. La busta chiusa deve riempire tutta la tavola.</li>
              <li><b>Ogni pezzo su un livello a sé</b> ed esportato dalla stessa tavola, con le stesse misure: un file per ogni lembo, uno per l'interno della busta.</li>
              <li><b>Non ritagliate e non spostate i lembi</b>: ognuno resta nella sua posizione e tutto il resto della tavola è trasparente. Così i pezzi si ricompongono da soli.</li>
              <li><b>Lembi in PNG con sfondo trasparente</b> (va bene anche WebP). Il JPG non ha trasparenza e coprirebbe la busta di bianco.</li>
              <li><b>Niente ombre disegnate</b> sotto i lembi: le aggiunge l'invito mentre si aprono.</li>
              <li><b>Dettagli lontani dai bordi</b> (sigillo, iniziali, decorazioni): su alcuni telefoni i lati della tavola vengono tagliati di qualche millimetro.</li>
            </ol>}
          </details>

          <StyleChoice title="Struttura della busta" options={CUSTOM_STRUCTURES} value={k.structure} onChange={(v) => set(p("structure"), v)}
            thumb={(v) => <StructureThumb kind={v} />} />
          {k.structure === "flaps" &&
            <Select label="Quale lembo sta sopra (si apre per primo, come nella busta vera)" value={k.order} onChange={(v) => set(p("order"), v)} options={CUSTOM_ORDERS} />}

          <h3 className="ed-sub">{{ flaps: "I quattro lembi", doors: "I due lembi", single: "Il lembo e la tasca" }[k.structure]}</h3>
          {state.missing.length > 0 &&
            <p className="ed-warn">Mancano: {state.missing.join(", ")}. Finché non ci sono tutti, gli ospiti vedono l'apertura del template.</p>}
          <div className="ed-custom-grid">
            {CUSTOM_PARTS[k.structure].map(([id, label]) => (
              <CustomImageField key={k.structure + id} label={`${label} *`} hint={CUSTOM_HINTS[k.structure][id]}
                path={p(`${k.structure}.${id}`)} alpha board={BOARD[k.structure]} c={c} set={set} upload={upload} />
            ))}
            {k.structure === "single" &&
              <CustomImageField label="Interno del lembo (facoltativo)" path={p("single.flap_in")} alpha board={BOARD.single} c={c} set={set} upload={upload}
                hint="Quello che si vede del lembo quando si alza (fodera, carta interna). Disegnatelo nella stessa posizione del lembo chiuso, con la punta in basso: l'invito lo capovolge da solo. Se manca, si vede il lembo un po' più scuro." />}
          </div>

          <h3 className="ed-sub">Interno della busta</h3>
          <CustomImageField label={k.structure === "single" ? "Fondo della busta" : "Busta aperta, senza lembi"} path={p("envelope")} board={BOARD[k.structure]} c={c} set={set} upload={upload}
            hint={k.structure === "single"
              ? "La parete interna della busta, dietro al bigliettino (fodera o carta liscia): si vede dall'apertura quando il lembo si alza. Stessa tavola degli altri file; qui va bene anche il JPG. Se non la carichi, il fondo è in tinta con la busta."
              : "La busta vista da dentro (fondo ed eventuale fodera), senza i lembi: è quello che si vede dietro ai lembi mentre si aprono. Stessa tavola degli altri file; qui va bene anche il JPG. Se non la carichi, il fondo è in tinta con la pagina."} />

          <h3 className="ed-sub">Ceralacca</h3>
          <Toggle label="Metti una ceralacca sopra la busta" checked={k.seal} onChange={(v) => set(p("seal"), v)} />
          <p className="adm-muted adm-small">
            {k.seal
              ? "Gli ospiti toccano la ceralacca per aprire. Si sceglie qui sotto: una forma pronta oppure «Su misura»."
              : "Nessuna ceralacca aggiunta: gli ospiti toccano la busta per aprirla. Usatela così se il sigillo è già disegnato sui lembi."}
            {k.structure === "doors" && !k.seal && " Se il sigillo sta a cavallo delle due ante, all'apertura si divide a metà, come un sigillo che si rompe."}
          </p>
          {state.active && <p className="adm-muted adm-small">Busta completa: premi «Rivedi l'apertura» nell'anteprima per provarla.</p>}
        </>}
    </div>
  );
}

/** Ceralacca su misura: immagine caricata da The Sisi Lab al posto delle forme pronte. */
function CustomSeal({ c, set, upload }) {
  return (
    <div className="ed-custom">
      {!c.design.seal_image && <p className="ed-warn">Carica l'immagine: finché manca, gli ospiti vedono la ceralacca tonda.</p>}
      <details className="ed-guide" open={!c.design.seal_image}>
        <summary>Come preparare la ceralacca</summary>
        <ol>
          <li><b>Fotografia o scansione dall'alto</b>, con luce morbida e uniforme: niente ombra della ceralacca sul fondo (la aggiunge l'invito).</li>
          <li><b>Ritagliata a filo, PNG con sfondo trasparente</b> (va bene anche WebP). Il JPG avrebbe un riquadro bianco attorno.</li>
          <li><b>Almeno 800 × 800 px</b>, centrata in un'immagine quadrata con pochissimo margine: sul telefono è larga circa 4 cm e deve restare nitida.</li>
          <li><b>Il colore è quello della foto</b>: qui non si ricolora. Per un altro colore, caricate un'altra immagine.</li>
          <li>Se il monogramma è già impresso nella cera, lasciate spento «Scrivi le iniziali sopra».</li>
        </ol>
      </details>
      <CustomImageField label="Immagine della ceralacca" path="design.seal_image" alpha c={c} set={set} upload={upload}
        hint="Si vede al centro della busta chiusa; gli ospiti la toccano per aprire. La misura si regola con «Dimensione della ceralacca» qui sotto." />
      <Toggle label="Scrivi le iniziali sopra" checked={!!c.design.seal_custom_initials} onChange={(v) => set("design.seal_custom_initials", v)} />
      <p className="adm-muted adm-small">Acceso solo se la ceralacca è liscia al centro: le iniziali degli sposi si scrivono sopra, nel font e nel colore scelti qui sotto.</p>
    </div>
  );
}

/** Bigliettino su misura: immagine caricata da The Sisi Lab al posto dei bigliettini pronti. */
function CustomCard({ c, set, upload }) {
  return (
    <div className="ed-custom">
      {!c.design.card_image && <p className="ed-warn">Carica l'immagine: finché manca, gli ospiti vedono il bigliettino ovale.</p>}
      <details className="ed-guide" open={!c.design.card_image}>
        <summary>Come preparare il bigliettino</summary>
        <ol>
          <li><b>Solo il fronte, intero</b>, con i suoi bordi: scansione o file di stampa esportato, senza fondo e senza ombre.</li>
          <li><b>PNG con sfondo trasparente</b> se ha una forma sagomata o gli angoli arrotondati; se è un rettangolo pieno va bene anche il JPG.</li>
          <li><b>Lato lungo di almeno 1500 px</b>, così i testi restano nitidi.</li>
          <li><b>Testi grandi</b>: sul telefono il bigliettino è largo circa 8 cm. Data, luoghi e orari compaiono comunque scritti sotto, dalle altre sezioni.</li>
        </ol>
      </details>
      <CustomImageField label="Fronte del bigliettino" path="design.card_image" c={c} set={set} upload={upload}
        hint="Compare dentro la busta mentre si apre e poi in cima all'invito, al posto del bigliettino con i testi." />
    </div>
  );
}

/** Ghirlanda su misura: immagine caricata da The Sisi Lab, disegnata sopra il bigliettino scelto. */
function CustomGarland({ c, set, upload }) {
  return (
    <div className="ed-custom">
      {!c.design.garland_image && <p className="ed-warn">Carica l'immagine: finché manca, il bigliettino resta senza ghirlanda.</p>}
      <details className="ed-guide" open={!c.design.garland_image}>
        <summary>Come preparare la ghirlanda</summary>
        <ol>
          <li><b>Tavola verticale 2:3</b>, per esempio 1000 × 1500 px: le stesse proporzioni del bigliettino. La ghirlanda si adatta da sola alla cornice di ogni bigliettino.</li>
          <li><b>PNG con sfondo trasparente</b> (va bene anche WebP): solo la ghirlanda, niente carta sotto.</li>
          <li><b>Centro libero</b>: lasciate vuota più o meno la fascia tra un terzo e tre quarti dell'altezza, dove vanno nomi, frase e data.</li>
          <li><b>Se volete ricolorarla dall'Admin</b>, disegnatela in un solo colore pieno: con «Usa il colore della ghirlanda» conta solo la forma, i toni si perdono. Per un acquerello o più colori, lasciatelo spento.</li>
        </ol>
      </details>
      <CustomImageField label="Immagine della ghirlanda" path="design.garland_image" alpha c={c} set={set} upload={upload}
        hint="Si vede sul bigliettino, dentro la busta e in cima all'invito. Funziona con tutti i bigliettini pronti (non con quello «Su misura», che ha già il suo disegno)." />
      <Toggle label="Usa il colore della ghirlanda" checked={!!c.design.garland_recolor} onChange={(v) => set("design.garland_recolor", v)} />
      <p className="adm-muted adm-small">{c.design.garland_recolor
        ? "La ghirlanda prende il colore scelto qui sotto: conta solo la sua forma."
        : "Spento: la ghirlanda si vede con i suoi colori, così com'è."}</p>
    </div>
  );
}

/** Schema della struttura: 4 lembi a triangolo o 2 ante. */
function StructureThumb({ kind }) {
  return (
    <svg width="58" height="100" viewBox="0 0 58 100" aria-hidden="true" style={{ display: "block" }}>
      <rect x="1" y="1" width="56" height="98" rx="2" fill="#f3e6e4" stroke="#b8878b" />
      {kind === "single" ? <>
        <rect x="1" y="1" width="56" height="98" fill="#f7f1e8" stroke="none" />
        <rect x="3" y="30" width="52" height="37" rx="1.5" fill="#f3e6e4" stroke="#b8878b" />
        <path d="M3 30 L29 52 L55 30 M3 67 L29 47 L55 67" fill="none" stroke="#b8878b" strokeWidth="1.2" />
        <circle cx="29" cy="52" r="5" fill="#8B001A" opacity=".8" />
      </> : <>
        {kind === "flaps"
          ? <path d="M1 1 L29 50 L57 1 M1 99 L29 50 L57 99" fill="none" stroke="#b8878b" strokeWidth="1.2" />
          : <path d="M29 1 V99" stroke="#b8878b" strokeWidth="1.2" />}
        <circle cx="29" cy="50" r="7" fill="#8B001A" opacity=".8" />
      </>}
    </svg>
  );
}

/** Proporzioni del file (senza caricarlo): serve solo per avvisare se la tavola non è 9:16. */
async function sizeOf(file) {
  try { const b = await createImageBitmap(file); const r = { w: b.width, h: b.height }; b.close?.(); return r; } catch { return null; }
}

function CustomImageField({ label, hint, path, c, set, upload, alpha = false, board = false }) {
  const id = useId();
  const value = path.split(".").reduce((o, k) => o?.[k], c);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const pick = async (f) => {
    setNote("");
    if (alpha && (/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(f.name))) {
      setNote("Serve un PNG (o WebP) con sfondo trasparente: il JPG non ha trasparenza e coprirebbe la busta di bianco.");
      return;
    }
    if (board) {
      const [ratio, name] = Array.isArray(board) ? board : [9 / 16, "9:16"];
      const s = await sizeOf(f);
      if (s && Math.abs(s.w / s.h - ratio) > 0.03 * Math.max(1, ratio))
        setNote(`Questa tavola è ${s.w} × ${s.h}, non ${name}. Funziona lo stesso se tutti i file della busta hanno queste stesse misure; altrimenti i pezzi non combaciano.`);
    }
    setBusy(true); await upload(path, f); setBusy(false);
  };
  return (
    <div className="ed-field ed-image ed-cu-image">
      <label htmlFor={id}>{label}</label>
      {value && <img src={assetUrl(value)} alt="" />}
      <div className="ed-row">
        <input id={id} type="file" accept={alpha ? "image/png,image/webp" : "image/jpeg,image/png,image/webp"} disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} />
        {value && <button type="button" className="adm-ghost" onClick={() => set(path, "")}>Rimuovi</button>}
      </div>
      {busy && <small className="adm-muted">Caricamento…</small>}
      {note && <small className="ed-warn">{note}</small>}
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

/* ---------- stile del biglietto: opzioni con miniatura ---------- */

function StyleChoice({ title, options, value, onChange, thumb }) {
  return (
    <fieldset className="ed-field ed-style">
      <legend>{title}</legend>
      <div className="ed-tiles">
        {options.map(([v, label]) => (
          <button key={v} type="button" className="ed-tile" aria-pressed={value === v} onClick={() => onChange(v)}>
            <span className="ed-tile-thumb">{thumb(v)}</span>
            <span className="ed-tile-label">{label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Font e dimensione di un gruppo di testi (design.<kind>_font, design.<kind>_size). */
function TextStyle({ title, kind, fallback, sample, c, set }) {
  return <>
    <StyleChoice title={title} options={[["", "Del modello"], ...FONTS.map((f) => [f.id, f.label])]} value={c.design[`${kind}_font`] || ""}
      onChange={(v) => set(`design.${kind}_font`, v)} thumb={(v) => <FontThumb font={v} fallback={fallback} text={sample} />} />
    <Range label={`Dimensione: ${title.toLowerCase()}`} min={TEXT_SIZE_MIN} max={TEXT_SIZE_MAX} step={5} unit="%"
      value={c.design[`${kind}_size`] ?? 100} onChange={(v) => set(`design.${kind}_size`, v)} />
  </>;
}

/** Colore di un elemento: "Automatico" (segue il colore della pagina), toni pronti, selettore libero, codice. */
function ColorChoice({ label, value, presets, onChange, autoLabel = "Automatico", fix, fixNote }) {
  const [note, setNote] = useState("");
  const cur = (value || "").toLowerCase();
  const choose = (hex) => {
    if (!hex) { setNote(""); return onChange(""); }
    const r = fix ? fix(hex) : { color: hex, changed: false };
    setNote(r.changed ? `${fixNote} (${r.color.toUpperCase()}).` : "");
    onChange(r.color);
  };
  const custom = cur && !presets.some(([h]) => h.toLowerCase() === cur);
  return (
    <div className="ed-field ed-color">
      <span className="ed-color-label">{label}</span>
      <div className="ed-swatches">
        <button type="button" className="ed-auto" aria-pressed={!cur} onClick={() => choose("")}>{autoLabel}</button>
        {presets.map(([hex, name]) => (
          <button key={hex} type="button" title={name} aria-label={name} aria-pressed={cur === hex.toLowerCase()} style={{ background: hex }} onClick={() => choose(hex)} />
        ))}
        {custom && <button type="button" title="Personalizzato" aria-label={`Personalizzato ${value}`} aria-pressed="true" style={{ background: value }} />}
        <input type="color" className="ed-color-pick" value={parseHex(value) || "#cccccc"} aria-label={`${label}: scegli qualsiasi colore`} onChange={(e) => choose(e.target.value)} />
      </div>
      <HexInput label="Codice colore" button="Usa" onAdd={choose} />
      {note && <small className="ed-warn" role="status">{note}</small>}
    </div>
  );
}

/* ---------- colori e link ---------- */

function HexInput({ label, button, onAdd, disabled }) {
  const id = useId();
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const go = () => {
    const hex = parseHex(v);
    if (!hex) return setErr("Scrivi un codice di 6 caratteri dopo #, es. #A3B18A.");
    setErr(""); setV(""); onAdd(hex);
  };
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <div className="ed-hex">
        <input id={id} value={v} placeholder="#A3B18A" autoCapitalize="none" spellCheck="false" disabled={disabled}
          onChange={(e) => { setV(e.target.value); setErr(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }} />
        <button type="button" className="adm-secondary" onClick={go} disabled={disabled}>{button}</button>
      </div>
      {err && <small className="ed-bad" role="alert">{err}</small>}
    </div>
  );
}

/** Colore della pagina: toni pronti, selettore libero, codice. Se troppo chiaro viene scurito per restare leggibile. */
function AccentField({ value, onChange }) {
  const [note, setNote] = useState("");
  const current = (value || "").toLowerCase();
  const custom = current && !ACCENT_PRESETS.some(([h]) => h.toLowerCase() === current);
  const choose = (hex) => {
    const r = readableAccent(hex);
    setNote(r.changed ? `Colore troppo chiaro per testi e pulsanti: l'abbiamo scurito per renderlo leggibile (${r.color.toUpperCase()}).` : "");
    onChange(r.color.toUpperCase() === "#8B001A" ? "#8B001A" : r.color);
  };
  return (
    <fieldset className="ed-field">
      <legend>Colore della pagina</legend>
      <small className="adm-muted">Colora tutto l'invito: busta, sigillo, biglietto, fasce, pulsanti e testi.</small>
      <div className="ed-swatches">
        {ACCENT_PRESETS.map(([hex, name]) => (
          <button key={hex} type="button" title={name} aria-label={name} aria-pressed={current === hex.toLowerCase()} style={{ background: hex }} onClick={() => choose(hex)} />
        ))}
        {custom && <button type="button" title="Personalizzato" aria-label={`Colore personalizzato ${value}`} aria-pressed="true" style={{ background: value }} />}
      </div>
      <div className="ed-2 ed-2--color">
        <label className="ed-field ed-picker">Altro colore
          <input type="color" value={parseHex(value) || "#8b001a"} onChange={(e) => choose(e.target.value)} aria-label="Scegli qualsiasi colore per la pagina" />
        </label>
        <HexInput label="Codice colore" button="Usa" onAdd={choose} />
      </div>
      {note && <small className="ed-warn" role="status">{note}</small>}
    </fieldset>
  );
}

/** Colori suggeriti del dress code: fino a 8. */
function DressColors({ colors, onChange }) {
  const full = colors.length >= MAX_DRESS_COLORS;
  const add = (hex) => !full && onChange([...colors, hex]);
  return (
    <fieldset className="ed-field">
      <legend>Colori suggeriti ({colors.length}/{MAX_DRESS_COLORS})</legend>
      <div className="ed-dress">
        {colors.map((hex, i) => (
          <span key={i} className="ed-dress-item">
            <input type="color" value={parseHex(hex) || "#cccccc"} aria-label={`Colore ${i + 1}: tocca per cambiarlo`}
              onChange={(e) => onChange(colors.map((x, j) => (j === i ? e.target.value : x)))} />
            <button type="button" aria-label={`Togli colore ${i + 1}`} onClick={() => onChange(colors.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        {!colors.length && <small className="adm-muted">Nessun colore: la sezione mostra solo il testo.</small>}
      </div>
      <small className="adm-muted">Tocca un cerchio per cambiarlo, oppure aggiungi un tono pronto:</small>
      <div className="ed-swatches ed-swatches--sm">
        {DRESS_PRESETS.map(([hex, name]) => (
          <button key={hex} type="button" title={name} aria-label={`Aggiungi ${name}`} style={{ background: hex }} disabled={full} onClick={() => add(hex)} />
        ))}
      </div>
      <HexInput label="Codice colore" button="Aggiungi" onAdd={add} disabled={full} />
    </fieldset>
  );
}

/** Link Google Maps di un luogo, con controllo e istruzioni. */
function MapsField({ value, onChange }) {
  const id = useId();
  const st = mapsLinkStatus(value);
  const msg = {
    "": ["", "Se vuoto, «Indicazioni» cerca nome e indirizzo su Google Maps."],
    invalid: ["ed-bad", "Non sembra un link: incolla l'indirizzo che inizia con https://"],
    google: ["ed-ok", "Link Google Maps ok: «Indicazioni» apre esattamente questo punto."],
    other: ["", "Link ok (non è di Google Maps, ma funziona lo stesso)."],
  }[st];
  return (
    <div className="ed-field">
      <label htmlFor={id}>Link Google Maps</label>
      <input id={id} type="url" inputMode="url" value={value ?? ""} placeholder="https://maps.app.goo.gl/…" autoCapitalize="none" spellCheck="false"
        aria-invalid={st === "invalid" || undefined} onChange={(e) => onChange(e.target.value)} />
      <small className={msg[0] || "adm-muted"} role={st === "invalid" ? "alert" : undefined}>{msg[1]}</small>
      <small className="adm-muted">Su Google Maps: cerca il luogo → Condividi → Copia link, poi incollalo qui.</small>
    </div>
  );
}

/** Coordinate del luogo: incollate da Google Maps, trovate dall'indirizzo o lette dal link lungo. */
function CoordsField({ place, onChange, geocode }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(["", ""]);
  const typed = (place.coords || "").trim();
  const parsed = parseCoords(typed);
  const fromLink = !typed && coordsFromMapsUrl(place.maps_url);
  const status = typed && !parsed ? ["ed-bad", "Coordinate non valide: scrivi latitudine e longitudine, es. 43.4703, 11.2394"]
    : parsed ? ["ed-ok", "Coordinate ok: il segnaposto cade esattamente qui."]
    : fromLink ? ["adm-muted", `Uso le coordinate del link Google Maps (${coordsText(fromLink)}).`]
    : ["adm-muted", "Senza coordinate il luogo non compare sulla mappa (i pulsanti dei navigatori funzionano lo stesso)."];
  const find = async () => {
    setBusy(true); setNote(["", ""]);
    try {
      const r = await geocode(place);
      onChange(coordsText({ lat: Math.round(r.lat * 1e6) / 1e6, lng: Math.round(r.lng * 1e6) / 1e6 }));
      setNote(["adm-muted", r.label ? `Trovato: ${r.label}. Controlla che sia il punto giusto nell'anteprima.` : ""]);
    } catch (x) { setNote(["ed-bad", x.message]); }
    finally { setBusy(false); }
  };
  return (
    <div className="ed-field">
      <label htmlFor={id}>Coordinate per la mappa</label>
      <div className="ed-row">
        <input id={id} value={place.coords ?? ""} placeholder="43.4703, 11.2394" inputMode="decimal" autoCapitalize="none" spellCheck="false" style={{ flex: "1 1 12rem" }}
          aria-invalid={(typed && !parsed) || undefined} onChange={(e) => { onChange(e.target.value); setNote(["", ""]); }} />
        <button type="button" className="adm-secondary" disabled={busy} onClick={find}>{busy ? "Cerco…" : "Trova dall'indirizzo"}</button>
      </div>
      <small className={status[0]}>{status[1]}</small>
      {note[1] && <small className={note[0]} role={note[0] === "ed-bad" ? "alert" : "status"}>{note[1]}</small>}
      <small className="adm-muted">Su Google Maps: tieni premuto (o clic destro) sul punto esatto → tocca i numeri in alto per copiarli, poi incollali qui.</small>
    </div>
  );
}

/** Stato delle immagini delle mappe, con anteprima e pulsante per crearle. */
function MapPanel({ c, busy, onMake }) {
  const mode = mapMode(c);
  if (mode === "none") return <p className="adm-muted adm-small">Gli ospiti vedono solo i pulsanti Google Maps, Apple Maps e Waze sotto ogni luogo.</p>;
  const maps = wantedMaps(c);
  const named = c.places.items.filter((p) => p.name || p.address).length;
  if (!maps.length) return <p className="ed-warn">{named ? "Aggiungi le coordinate di almeno un luogo per creare la mappa." : "Aggiungi un luogo per creare la mappa."}</p>;
  const stale = maps.filter((m) => !m.fresh).length + (routeWanted(c) && !savedRoute(c) ? 1 : 0);
  return (
    <div className="ed-field ed-maps">
      <div className="ed-maps-row">
        {maps.map((m) => m.image?.url && <img key={m.path} src={assetUrl(m.image.url)} alt="" className={m.fresh ? "" : "is-stale"} />)}
      </div>
      <small className={stale ? "ed-warn" : "ed-ok"}>
        {stale ? `${stale === maps.length && !maps.some((m) => m.image?.url) ? "Mappa da creare" : "Mappa da aggiornare: i luoghi sono cambiati"}. Si crea da sola quando salvi, oppure premi il pulsante per vederla subito nell'anteprima.`
          : "Mappa pronta e aggiornata."}
      </small>
      <div className="ed-row">
        <button type="button" className="adm-secondary" disabled={busy} onClick={() => onMake(!stale)}>{busy ? "Creo la mappa…" : stale ? "Crea la mappa ora" : "Rifai la mappa"}</button>
      </div>
      {!stale && <small className="adm-muted">«Rifai la mappa» serve solo se avete cambiato lo stile in Mapbox Studio.</small>}
    </div>
  );
}

/* ---------- campi del modulo ---------- */

function Section({ title, hint, open, enabled, onToggle, children }) {
  const toggled = onToggle !== undefined;
  return (
    <details className="ed-sec" open={open}>
      <summary>
        <span>{title}{hint && <small> · {hint}</small>}</span>
        {toggled && <span className={`adm-pill ${enabled ? "yes" : "off"}`}>{enabled ? "Visibile" : "Nascosta"}</span>}
      </summary>
      <div className="ed-sec-body">
        {toggled && <Toggle label="Mostra questa sezione" checked={enabled} onChange={onToggle} />}
        <div className={toggled && !enabled ? "ed-dim" : ""}>{children}</div>
      </div>
    </details>
  );
}

let uid = 0;
const useId = () => useMemo(() => `ed-${++uid}`, []);

function Text({ label, hint, value, onChange, type = "text", ...rest }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

function Area({ label, value, onChange, ...rest }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

function Range({ label, hint, value, onChange, min, max, step = 1, unit = "" }) {
  const id = useId();
  return (
    <div className="ed-field ed-range">
      <label htmlFor={id}>{label} <output htmlFor={id}>{value}{unit}</output></label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="ed-range-ends adm-muted adm-small" aria-hidden="true"><span>{min}{unit}</span><span>{max}{unit}</span></span>
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="ed-toggle">
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function ImageField({ label, hint, path, c, set, upload, accept = "image/jpeg,image/png,image/webp", prepare }) {
  const id = useId();
  const value = path.split(".").reduce((o, k) => o?.[k], c);
  const [busy, setBusy] = useState(false);
  return (
    <div className="ed-field ed-image">
      <label htmlFor={id}>{label}</label>
      {value && <img src={assetUrl(value)} alt="" />}
      <div className="ed-row">
        <input id={id} type="file" accept={accept} disabled={busy}
          onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setBusy(true); await upload(path, f, prepare); setBusy(false); }} />
        {value && <button type="button" className="adm-ghost" onClick={() => set(path, "")}>Rimuovi</button>}
      </div>
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

function List({ items, onChange, render, empty, addLabel }) {
  const mk = () => (typeof empty === "function" ? empty() : { ...empty });
  const up = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i, d) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  return (
    <div className="ed-list">
      {items.map((it, i) => (
        <div className="ed-item" key={it.id || i}>
          {render(it, (p) => up(i, p))}
          <div className="ed-item-actions">
            <button type="button" className="adm-ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Sposta su">↑</button>
            <button type="button" className="adm-ghost" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Sposta giù">↓</button>
            <button type="button" className="adm-del" onClick={() => onChange(items.filter((_, j) => j !== i))}>Togli</button>
          </div>
        </div>
      ))}
      <button type="button" className="adm-secondary" onClick={() => onChange([...items, mk()])}>+ {addLabel}</button>
    </div>
  );
}
