import Lenis from "lenis";
import "lenis/dist/lenis.css";

// l'istanza sta sulla finestra: script diversi (anche in chunk diversi) vedono la stessa
declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

/**
 * Scroll fluido per tutto il sito.
 * autoRaf gestisce già il loop: non aggiungere un requestAnimationFrame manuale.
 * Con prefers-reduced-motion resta lo scroll nativo.
 */
export function setupLenis() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.__lenis = new Lenis({
    duration: 1,
    touchMultiplier: 2,
    anchors: true,
    autoRaf: true,
  });
  // il preloader copre il sito: lo scroll parte quando si entra
  if (document.documentElement.classList.contains("is-preloading"))
    window.__lenis.stop();
  return window.__lenis;
}

/** L'istanza di Lenis, se c'è (serve a chi deve guidare o fermare lo scroll) */
export const getLenis = () => window.__lenis;
