import { useEffect, useState } from "react";

/** Scrive --p (0→1, con easing) sul palcoscenico (.stage): il CSS muove il cartoncino senza re-render React e senza ricalcolare tutta la pagina. Ritorna true a estrazione completa.
 *  split < 1 aggiunge una seconda fase di scroll: la prima parte (0→split) estrae il cartoncino (--p), il resto scrive --z (0→1), usato dallo zoom a tutto schermo della giostra.
 *  zoomFrom = a che punto dell'estrazione parte lo zoom (1 = dopo, 0.5 = a metà del movimento del cartoncino). A ogni aggiornamento emette l'evento "scrollprogress" sul palcoscenico. */
export default function useScrollProgress(threshold = 0.97, split = 1, zoomFrom = 1) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const target = document.querySelector(".stage") || document.documentElement;
    let ticking = false;
    let max = 0;
    const update = () => {
      ticking = false;
      const all = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      const raw = Math.min(1, all / split);
      target.style.setProperty("--p", (1 - Math.pow(1 - raw, 1.6)).toFixed(4));
      const z0 = split * zoomFrom;
      const zr = split < 1 ? Math.min(1, Math.max(0, (all - z0) / (1 - z0))) : 0;
      const pe = 1 - Math.pow(1 - raw, 1.6), ze = zr * zr * (3 - 2 * zr);
      target.style.setProperty("--z", ze.toFixed(4));
      target.dispatchEvent(new CustomEvent("scrollprogress", { detail: { p: pe, z: ze } }));
      setDone(raw > threshold);
    };
    const measure = () => {          // misura lo scroll disponibile solo al resize, non a ogni frame
      max = document.documentElement.scrollHeight - innerHeight;
      update();
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    measure();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", measure);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", measure); };
  }, [threshold, split, zoomFrom]);
  return done;
}
