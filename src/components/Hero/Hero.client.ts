import { revealLine, waveTitle } from "../../scripts/reveal";

/*
 * Il titolo entra a onda, da lavanda a inchiostro, una riga dopo l'altra: mentre il preloader
 * si apre o, se non c'è, appena i caratteri sono pronti. Con il movimento ridotto è già lì.
 */

const OPENING = 0.45; // secondi: le due metà del preloader hanno scoperto il titolo

export function setupClientHero() {
  const name = document.querySelector<HTMLElement>(".Hero__Name");
  const title = document.querySelector<HTMLElement>(".Hero__Title");
  if (!name || !title) return;

  // il nome sta in un posto solo: quando qui passa sotto la navbar, compare lì
  new IntersectionObserver(
    ([entry]) =>
      document.documentElement.classList.toggle(
        "is-past-hero",
        !entry.isIntersecting,
      ),
    { rootMargin: "-48px 0px 0px" },
  ).observe(name);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const play = (delay: number) => {
    revealLine(name).delay(delay);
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
    title.style.visibility = name.style.visibility = "hidden";
    document.fonts.ready.then(() => {
      title.style.visibility = name.style.visibility = "";
      play(0.2);
    });
  }
}
