import { waveTitle } from "../../scripts/reveal";

/*
 * Il titolo entra a onda, da lavanda a inchiostro, una riga dopo l'altra: mentre il preloader
 * si apre o, se non c'è, appena i caratteri sono pronti. Con il movimento ridotto è già lì.
 */

const OPENING = 0.45; // secondi: le due metà del preloader hanno scoperto il titolo

export function setupClientHero() {
  const title = document.querySelector<HTMLElement>(".Hero__Title");
  if (!title) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const play = (delay: number) => {
    const lines = [...title.querySelectorAll<HTMLElement>(".Hero__Line")];
    // finché è diviso in lettere, chi usa lo screen reader sente il titolo intero
    title.setAttribute("aria-label", title.textContent?.trim() ?? "");
    let at = delay;
    let left = lines.length;
    for (const line of lines) {
      const wave = waveTitle(line, { delay: at, aria: "hidden" });
      at += wave.length;
      wave.tween.then(() => {
        if (!--left) title.removeAttribute("aria-label");
      });
    }
  };

  if (document.documentElement.classList.contains("is-preloading"))
    window.addEventListener("site:enter", () => play(OPENING), { once: true });
  else {
    title.style.visibility = "hidden";
    document.fonts.ready.then(() => {
      title.style.visibility = "";
      play(0.2);
    });
  }
}
