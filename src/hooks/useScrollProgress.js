import { useEffect, useState } from "react";

/** Scrive --p (0→1, con easing) sul palcoscenico (.stage): il CSS muove il cartoncino senza re-render React e senza ricalcolare tutta la pagina. Ritorna true a estrazione completa. */
export default function useScrollProgress(threshold = 0.97) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const target = document.querySelector(".stage") || document.documentElement;
    let ticking = false;
    let max = 0;
    const update = () => {
      ticking = false;
      const raw = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      target.style.setProperty("--p", (1 - Math.pow(1 - raw, 1.6)).toFixed(4));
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
  }, [threshold]);
  return done;
}
