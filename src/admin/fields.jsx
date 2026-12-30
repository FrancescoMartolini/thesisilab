import { useMemo, useState } from "react";
import { assetUrl, DRESS_PRESETS, MAX_DRESS_COLORS, mapsLinkStatus, parseHex } from "../templates/classic/defaults.js";

/** Campi dei moduli dell'Admin, usati da EventEditor.jsx e SitePages.jsx. */

export function Section({ title, hint, open, enabled, onToggle, children }) {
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
export const useId = () => useMemo(() => `ed-${++uid}`, []);

export function Text({ label, hint, value, onChange, type = "text", ...rest }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <small className="adm-muted">{hint}</small>}
    </div>
  );
}

export function Area({ label, value, onChange, ...rest }) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}

export function Select({ label, value, onChange, options }) {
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

export function Range({ label, hint, value, onChange, min, max, step = 1, unit = "" }) {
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

export function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="ed-toggle">
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function ImageField({ label, hint, path, c, set, upload, accept = "image/jpeg,image/png,image/webp", prepare }) {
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

export function List({ items, onChange, render, empty, addLabel }) {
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

/* ---------- scelte, colori e link ---------- */

export function StyleChoice({ title, options, value, onChange, thumb }) {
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

/** Colore di un elemento: "Automatico" (segue il colore della pagina), toni pronti, selettore libero, codice. */
export function ColorChoice({ label, value, presets, onChange, autoLabel = "Automatico", fix, fixNote }) {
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

export function HexInput({ label, button, onAdd, disabled }) {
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

/** Colori suggeriti del dress code: fino a 8. */
export function DressColors({ colors, onChange }) {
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
export function MapsField({ value, onChange }) {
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
