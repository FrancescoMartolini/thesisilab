import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * QR code del link dell'invito, da scaricare per la partecipazione stampata: SVG (vettoriale) e PNG 2000 px.
 * Punta direttamente all'indirizzo dell'invito: nessun servizio esterno e nessuna scadenza.
 */
const OPTS = { errorCorrectionLevel: "Q", margin: 4 };   // 4 moduli di bordo chiaro: servono per la lettura

export default function QrCode({ link, slug, accent, published }) {
  const [tinted, setTinted] = useState(false);
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");
  const color = { dark: tinted ? accent : "#000000", light: "#ffffff" };

  useEffect(() => {
    let on = true;
    QRCode.toString(link, { ...OPTS, type: "svg", color })
      .then((s) => on && (setSvg(s), setErr("")), () => on && setErr("QR code non creato: controlla il link."));
    return () => { on = false; };
  }, [link, color.dark]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = (href, ext) => {
    const a = Object.assign(document.createElement("a"), { href, download: `qr-${slug}.${ext}` });
    document.body.append(a); a.click(); a.remove();
  };
  const png = async () => {
    try { download(await QRCode.toDataURL(link, { ...OPTS, width: 2000, color }), "png"); }
    catch { setErr("Download non riuscito. Riprova."); }
  };
  const vector = () => {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    download(url, "svg");
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="ed-qr">
      {svg && <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={`QR code di ${link}`} width="180" height="180" />}
      <div className="ed-qr-side">
        <h3 className="ed-sub">QR code per la stampa</h3>
        <label className="ed-toggle"><input type="checkbox" checked={tinted} onChange={(e) => setTinted(e.target.checked)} /><span>Usa il colore dell'invito</span></label>
        <div className="ed-row">
          <button type="button" className="adm-primary" onClick={vector} disabled={!svg}>SVG per la tipografia</button>
          <button type="button" className="adm-secondary" onClick={png} disabled={!svg}>PNG</button>
        </div>
        <small className="adm-muted">Stampalo ad almeno 2,5 cm di lato, su fondo chiaro, senza tagliare il bordo bianco. Fai una prova con due telefoni prima di andare in stampa.</small>
        {!published && <p className="ed-warn">L'invito è in bozza: il QR code funzionerà per gli ospiti dopo la pubblicazione.</p>}
        {err && <p className="adm-error" role="alert">{err}</p>}
      </div>
    </div>
  );
}
