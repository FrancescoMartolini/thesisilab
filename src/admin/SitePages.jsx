import { useRef, useState } from "react";
import { Area, ColorChoice, DressColors, List, MapsField, Select, Text, Toggle, useId } from "./fields.jsx";
import { PAPER_PRESETS } from "../templates/classic/defaults.js";
import { GARLANDS } from "../templates/classic/garlands.js";
import {
  ANIMS, BLOCKS, ENTRANCES, GALLERY_MAX, ILLUSTRATIONS, MAX_BLOCKS, MAX_PAGES, PAGE_KINDS, SHAPES, SITE_TEXTS,
  makeBlock, pageColor, pageFrom, siteId, siteImage,
} from "../templates/site/model.js";
import "./sitePages.css";

/**
 * Editor delle pagine di un "Sito a più pagine": elenco (home e RSVP fisse, in mezzo quelle aggiunte) e modifica di una pagina.
 *   setSite(fn)      aggiorna config.site partendo dall'ultima versione
 *   uploadImage(file) -> indirizzo dell'immagine ("" se non riesce)
 *   onShow(id)       mostra la pagina nell'anteprima
 */
const PAGE_COLORS = [...PAPER_PRESETS.slice(0, 6), ["#7a1424", "Bordeaux"], ["#3d4f73", "Blu notte"], ["#2f5233", "Verde bosco"], ["#5e3a6e", "Prugna"]];
const swap = (a, i, j) => { const n = [...a]; [n[i], n[j]] = [n[j], n[i]]; return n; };

export default function SitePages({ c, setSite, uploadImage, onShow, onPreview }) {
  const { site } = c;
  const [sel, setSel] = useState(null);      // null = elenco | "home" | "rsvp" | id di una pagina
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState(null);
  const top = useRef(null);

  const open = (id) => { setSel(id); setAdding(false); setUndo(null); if (id) onShow(id); top.current?.scrollIntoView({ block: "nearest" }); };
  const setPages = (fn) => setSite((s) => ({ ...s, pages: fn(s.pages) }));
  const setPage = (id, fn) => setPages((ps) => ps.map((p) => (p.id === id ? fn(p) : p)));
  const page = site.pages.find((p) => p.id === sel);
  const t = SITE_TEXTS[c.lang] || SITE_TEXTS.it;
  const full = site.pages.length >= MAX_PAGES;

  const add = (kind) => { const p = pageFrom(kind, c.lang); setPages((ps) => [...ps, p]); open(p.id); };
  const copy = () => {
    const p = { ...structuredClone(page), id: siteId(), name: `${page.name} (copia)`, blocks: page.blocks.map((b) => ({ ...structuredClone(b), id: siteId() })) };
    setPages((ps) => ps.toSpliced(ps.findIndex((x) => x.id === page.id) + 1, 0, p));
    open(p.id);
  };
  const remove = () => {
    const i = site.pages.indexOf(page);
    setPages((ps) => ps.filter((x) => x.id !== page.id));
    open(null); onShow("home"); setUndo({ page, i });
  };

  const back = (
    <div className="ed-row">
      <button type="button" className="adm-ghost" onClick={() => open(null)}>‹ Tutte le pagine</button>
      <button type="button" className="adm-secondary ed-preview-btn" onClick={() => { onShow(sel); onPreview(); }}>Anteprima di questa pagina</button>
    </div>
  );

  return (
    <div className="sp" ref={top}>
      {!sel && <>
        <p className="adm-muted">Ogni riga è una pagina del sito e una voce del menu. Home e RSVP ci sono sempre, le altre le aggiungete voi.</p>
        <ul className="sp-list">
          <Row fixed bg={site.home.bg} name={t.home} note="Nomi, conto alla rovescia, benvenuto" onOpen={() => open("home")} />
          {site.pages.map((p, i) => (
            <Row key={p.id} bg={p.bg} name={p.name || t.untitled} note={p.blocks.map((b) => BLOCKS[b.type].label.toLowerCase()).join(", ") || "pagina vuota"} onOpen={() => open(p.id)}
              up={i > 0 && (() => setPages((ps) => swap(ps, i, i - 1)))} down={i < site.pages.length - 1 && (() => setPages((ps) => swap(ps, i, i + 1)))} />
          ))}
          <Row fixed bg={site.rsvp_bg} name="RSVP" note="Il modulo si imposta in «Modulo RSVP» qui sotto" onOpen={() => open("rsvp")} />
        </ul>
        {undo && <p className="ed-row" role="status">Pagina «{undo.page.name}» eliminata.
          <button type="button" className="adm-secondary" onClick={() => { setPages((ps) => ps.toSpliced(undo.i, 0, undo.page)); setUndo(null); }}>Annulla</button></p>}
        {adding
          ? <div className="sp-kinds" role="group" aria-label="Modello della nuova pagina">
              {PAGE_KINDS.map((k) => <button key={k.id} type="button" onClick={() => add(k.id)}><b>{k.label}</b><small>{k.note}</small></button>)}
              <button type="button" className="adm-ghost" onClick={() => setAdding(false)}>Annulla</button>
            </div>
          : <button type="button" className="sp-add" disabled={full} onClick={() => setAdding(true)}>{full ? `Massimo ${MAX_PAGES} pagine` : "+ Aggiungi pagina"}</button>}
      </>}

      {sel === "home" && <>
        {back}
        <h3 className="ed-sub">Home</h3>
        <p className="adm-muted adm-small">Nomi, data e luogo si scrivono in «Sposi e data».</p>
        <Background bg={site.home.bg} uploadImage={uploadImage} onChange={(bg) => setSite((s) => ({ ...s, home: { ...s.home, bg } }))} />
        <Select label="Decoro sopra i nomi" value={site.home.garland} onChange={(garland) => setSite((s) => ({ ...s, home: { ...s.home, garland } }))}
          options={GARLANDS.filter((g) => ["none", "ramo", "limoni", "ortensie"].includes(g.id)).map((g) => [g.id, g.label])} />
        <Text label="Titolo del benvenuto" value={site.home.title} placeholder="es. Vi aspettiamo in Toscana" onChange={(title) => setSite((s) => ({ ...s, home: { ...s.home, title } }))} />
        <Area label="Testo del benvenuto" rows={5} value={site.home.text} onChange={(text) => setSite((s) => ({ ...s, home: { ...s.home, text } }))} />
      </>}

      {sel === "rsvp" && <>
        {back}
        <h3 className="ed-sub">RSVP</h3>
        <p className="adm-muted adm-small">Domande, allergeni e scadenza sono in «Modulo RSVP», il saluto in «Messaggio finale».</p>
        <Background bg={site.rsvp_bg} noPhoto onChange={(rsvp_bg) => setSite((s) => ({ ...s, rsvp_bg }))} />
      </>}

      {page && <PageForm key={page.id} page={page} back={back} setPage={(fn) => setPage(page.id, fn)} uploadImage={uploadImage} onCopy={full ? null : copy} onRemove={remove} />}
    </div>
  );
}

function Row({ fixed, bg, name, note, onOpen, up, down }) {
  const photo = bg.type === "photo" ? siteImage(bg.image) : "";
  const color = bg.type === "color" ? pageColor(bg.color).color : "";
  return (
    <li className={fixed ? "is-fixed" : ""}>
      <button type="button" className="sp-open" onClick={onOpen}>
        <span className="sp-mini" aria-hidden="true" style={photo ? { backgroundImage: `url("${photo}")` } : color ? { backgroundColor: color } : undefined} />
        <span><b>{name}</b><small>{note}</small></span>
      </button>
      {!fixed && <>
        <button type="button" className="sp-move" aria-label={`Sposta su ${name}`} disabled={!up} onClick={up || undefined}>↑</button>
        <button type="button" className="sp-move" aria-label={`Sposta giù ${name}`} disabled={!down} onClick={down || undefined}>↓</button>
      </>}
    </li>
  );
}

function PageForm({ page, back, setPage, uploadImage, onCopy, onRemove }) {
  const up = (patch) => setPage((p) => ({ ...p, ...patch }));
  const setBlocks = (fn) => setPage((p) => ({ ...p, blocks: fn(p.blocks) }));
  // patch può essere una funzione: la galleria aggiunge una foto alla volta mentre le altre si caricano
  const upBlock = (id, patch) => setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...(typeof patch === "function" ? patch(b) : patch) } : b)));
  return <>
    {back}
    <div className="ed-2">
      <Text label="Voce del menu" value={page.name} maxLength={40} onChange={(name) => up({ name })} />
      <Text label="Titolo grande nella pagina" value={page.title} placeholder={page.name || "come il menu"} onChange={(title) => up({ title })} />
    </div>
    <div className="ed-list">
      {page.blocks.map((b, i) => (
        <section key={b.id} className="ed-item" aria-label={BLOCKS[b.type].label}>
          <h3 className="ed-sub">{BLOCKS[b.type].label}</h3>
          <BlockFields b={b} up={(patch) => upBlock(b.id, patch)} uploadImage={uploadImage} />
          <div className="ed-item-actions">
            <button type="button" className="adm-ghost" aria-label="Sposta su" disabled={!i} onClick={() => setBlocks((bs) => swap(bs, i, i - 1))}>↑</button>
            <button type="button" className="adm-ghost" aria-label="Sposta giù" disabled={i === page.blocks.length - 1} onClick={() => setBlocks((bs) => swap(bs, i, i + 1))}>↓</button>
            <button type="button" className="adm-del" onClick={() => setBlocks((bs) => bs.filter((x) => x.id !== b.id))}>Togli</button>
          </div>
        </section>
      ))}
    </div>
    <div className="sp-blocks" role="group" aria-label="Aggiungi alla pagina">
      <span className="adm-muted">Aggiungi alla pagina</span>
      <div className="ed-row">{Object.entries(BLOCKS).map(([k, x]) => <button key={k} type="button" className="adm-ghost" disabled={page.blocks.length >= MAX_BLOCKS} onClick={() => setBlocks((bs) => [...bs, makeBlock(k)])}>+ {x.label}</button>)}</div>
    </div>
    <h3 className="ed-sub">Aspetto della pagina</h3>
    <Background bg={page.bg} uploadImage={uploadImage} onChange={(bg) => up({ bg })} />
    <Select label="Come entrano i contenuti" value={page.entrance} onChange={(entrance) => up({ entrance })} options={ENTRANCES} />
    <div className="ed-row">
      {onCopy && <button type="button" className="adm-secondary" onClick={onCopy}>Duplica pagina</button>}
      <button type="button" className="adm-del" onClick={onRemove}>Elimina pagina</button>
    </div>
  </>;
}

function BlockFields({ b, up, uploadImage }) {
  switch (b.type) {
    case "scene": return <>
      <ImagePick value={b.image} onChange={(image) => up({ image })} uploadImage={uploadImage} />
      <Select label="Forma dell'immagine" value={b.shape} onChange={(shape) => up({ shape })} options={SHAPES} />
      <Text label="Titolo" value={b.title} placeholder="es. La cerimonia" onChange={(title) => up({ title })} />
      <Area label="Testo" value={b.text} onChange={(text) => up({ text })} />
      <div className="ed-2">
        <Text label="Quando" value={b.when} placeholder="es. Sabato 12 giugno, ore 17:00" onChange={(when) => up({ when })} />
        <Text label="Luogo" value={b.name} onChange={(name) => up({ name })} />
      </div>
      <Text label="Indirizzo" hint="Se c'è, sotto compaiono i pulsanti dei navigatori." value={b.address} onChange={(address) => up({ address })} />
      {b.address && <MapsField value={b.maps_url} onChange={(maps_url) => up({ maps_url })} />}
    </>;
    case "title": return <Text label="Titoletto" value={b.text} onChange={(text) => up({ text })} />;
    case "text": return <>
      <Area label="Testo" rows={4} value={b.text} onChange={(text) => up({ text })} />
      <Toggle label="Dentro una cornice di pizzo" checked={b.frame} onChange={(frame) => up({ frame })} />
    </>;
    case "photo": return <>
      <ImagePick value={b.image} onChange={(image) => up({ image })} uploadImage={uploadImage} />
      <Select label="Forma" value={b.shape} onChange={(shape) => up({ shape })} options={SHAPES} />
      <Text label="Didascalia" value={b.caption} onChange={(caption) => up({ caption })} />
    </>;
    case "gallery": return <Gallery images={b.images} up={up} uploadImage={uploadImage} />;
    case "anim": return <Select label="Quale" value={b.kind} onChange={(kind) => up({ kind })} options={ANIMS} />;
    case "schedule": return <List items={b.items} onChange={(items) => up({ items })} empty={{ time: "", title: "" }} addLabel="Aggiungi momento"
      render={(it, set) => <div className="ed-2 ed-2--narrow"><Text label="Ora" value={it.time} placeholder="17:00" onChange={(time) => set({ time })} /><Text label="Momento" value={it.title} placeholder="Cerimonia" onChange={(title) => set({ title })} /></div>} />;
    case "places": return <p className="adm-muted">Mostra i luoghi, la mappa e i navigatori della sezione «Luoghi e indicazioni» qui sotto.</p>;
    case "faq": return <List items={b.items} onChange={(items) => up({ items })} empty={{ q: "", a: "" }} addLabel="Aggiungi domanda"
      render={(it, set) => <><Text label="Domanda" value={it.q} placeholder="es. Posso portare i bambini?" onChange={(q) => set({ q })} /><Area label="Risposta" value={it.a} onChange={(a) => set({ a })} /></>} />;
    case "colors": return <DressColors colors={b.colors} onChange={(colors) => up({ colors })} />;
    case "button": return <div className="ed-2">
      <Text label="Scritta" value={b.text} placeholder="es. Vai alla lista nozze" onChange={(text) => up({ text })} />
      <Text label="Link" type="url" value={b.href} placeholder="https://…" autoCapitalize="none" spellCheck="false" onChange={(href) => up({ href })} />
    </div>;
    default: return null;
  }
}

function Background({ bg, onChange, uploadImage, noPhoto }) {
  const up = (p) => onChange({ ...bg, ...p });
  const fixed = bg.type === "color" && bg.color && pageColor(bg.color).color.toLowerCase() !== bg.color.toLowerCase();
  return <>
    <Select label="Sfondo" value={bg.type} onChange={(type) => up({ type, color: bg.color || "#d9e0cf" })} options={[["paper", "Carta"], ["color", "Colore"], ...(noPhoto ? [] : [["photo", "Foto in testata"]])]} />
    {bg.type === "color" && <>
      <ColorChoice label="Colore dello sfondo" value={bg.color} presets={PAGE_COLORS} autoLabel="Nessuno" onChange={(color) => up({ color })} />
      {fixed && <small className="ed-warn">Tono di mezzo: nel sito lo aggiustiamo un po' perché i testi si leggano.</small>}
    </>}
    {bg.type === "photo" && <ImagePick value={bg.image} onChange={(image) => up({ image })} uploadImage={uploadImage} />}
  </>;
}

/* ---------- immagini ---------- */

const ACCEPT = "image/jpeg,image/png,image/webp";

/** Una foto caricata oppure un'illustrazione pronta. */
function ImagePick({ value, onChange, uploadImage }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const pick = async (f) => { setBusy(true); const url = await uploadImage(f); setBusy(false); if (url) onChange(url); };
  return (
    <div className="ed-field ed-image">
      <label htmlFor={id}>Immagine</label>
      {value && <img src={siteImage(value)} alt="" />}
      <div className="ed-row">
        <input id={id} type="file" accept={ACCEPT} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} />
        {value && <button type="button" className="adm-ghost" onClick={() => onChange("")}>Rimuovi</button>}
      </div>
      {busy && <small className="adm-muted">Caricamento…</small>}
      <small className="adm-muted">Oppure un'illustrazione pronta:</small>
      <div className="sp-ills">
        {ILLUSTRATIONS.map(([k, label]) => <button key={k} type="button" title={label} aria-label={label} aria-pressed={value === `ill:${k}`} style={{ backgroundImage: `url("${siteImage(`ill:${k}`)}")` }} onClick={() => onChange(`ill:${k}`)} />)}
      </div>
    </div>
  );
}

function Gallery({ images, up, uploadImage }) {
  const id = useId();
  const [busy, setBusy] = useState(0);
  const pick = async (files) => {
    const list = files.slice(0, GALLERY_MAX - images.length);
    setBusy(list.length);
    for (const f of list) {   // una alla volta: compaiono man mano, nell'ordine scelto
      const url = await uploadImage(f);
      if (url) up((b) => ({ images: [...b.images, url] }));
      setBusy((n) => n - 1);
    }
  };
  return (
    <div className="ed-field ed-image">
      <label htmlFor={id}>Foto ({images.length}/{GALLERY_MAX})</label>
      {images.length > 0 && <ul className="sp-gallery">{images.map((src, i) => (
        <li key={src + i}><img src={siteImage(src)} alt={`Foto ${i + 1}`} />
          <button type="button" aria-label={`Sposta prima la foto ${i + 1}`} disabled={!i} onClick={() => up({ images: swap(images, i, i - 1) })}>‹</button>
          <button type="button" aria-label={`Togli la foto ${i + 1}`} onClick={() => up({ images: images.filter((_, j) => j !== i) })}>×</button></li>
      ))}</ul>}
      <input id={id} type="file" multiple accept={ACCEPT} disabled={busy > 0 || images.length >= GALLERY_MAX} onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) pick(f); }} />
      <small className="adm-muted" role="status">{busy > 0 ? `Caricamento: ancora ${busy}…` : "Puoi sceglierne più di una insieme."}</small>
    </div>
  );
}
