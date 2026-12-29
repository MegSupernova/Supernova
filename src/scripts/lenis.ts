import Lenis from "lenis";
import "lenis/dist/lenis.css";

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

export function setupLenis() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lenis = new Lenis({
    duration: 1,
    touchMultiplier: 2,
    autoRaf: true,
  });
  window.__lenis = lenis;
  const html = document.documentElement;
  if (!html.classList.contains("is-preloading")) return;
  lenis.stop();
  window.addEventListener(
    "site:enter",
    () => {
      // il prato si sta ancora preparando (dispositivi lenti): si scorre appena c'è,
      // il pupo non deve cadere nel vuoto
      if (html.classList.contains("is-growing"))
        window.addEventListener("world:grown", () => lenis.start(), {
          once: true,
        });
      else lenis.start();
    },
    { once: true },
  );
}

export const getLenis = () => window.__lenis;
