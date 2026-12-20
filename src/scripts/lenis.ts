import Lenis from "lenis";
import "lenis/dist/lenis.css";

/**
 * Scroll fluido per tutto il sito.
 * autoRaf gestisce già il loop: non aggiungere un requestAnimationFrame manuale.
 * Con prefers-reduced-motion resta lo scroll nativo.
 */
export function setupLenis() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  return new Lenis({ duration: 1, touchMultiplier: 2, anchors: true, autoRaf: true });
}
