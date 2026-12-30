import { setAmbience } from "../../scripts/ambience";
import { waveTitle } from "../../scripts/reveal";

const OPENING = 0.45;

export function setupClientHero() {
  const name = document.querySelector<HTMLElement>(".Hero__Name");
  const title = document.querySelector<HTMLElement>(".Hero__Title");
  if (!name || !title) return;
  const html = document.documentElement;

  // col mondo 3D la pagina non scorre: lo dice l'entrata
  new IntersectionObserver(
    ([entry]) => {
      if (!html.classList.contains("is-one-screen"))
        html.classList.toggle("is-past-hero", !entry.isIntersecting);
    },
    { rootMargin: "-48px 0px 0px" },
  ).observe(name);

  if (html.classList.contains("is-preloading"))
    window.addEventListener("site:enter", () => setAmbience(1), { once: true });
  else setAmbience(1);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const play = (delay: number) => {
    const lines = [...title.querySelectorAll<HTMLElement>(".Hero__Line")];
    title.setAttribute("aria-label", title.textContent?.trim() ?? "");
    // prima il nome, poi il titolo, con la stessa onda
    let at = delay + waveTitle(name, { delay }).length;
    let left = lines.length;
    for (const line of lines) {
      const wave = waveTitle(line, { delay: at, aria: "hidden" });
      at += wave.length;
      wave.tween.then(() => {
        if (!--left) title.removeAttribute("aria-label");
      });
    }
  };

  if (html.classList.contains("is-preloading"))
    window.addEventListener("site:enter", () => play(OPENING), { once: true });
  else {
    title.style.visibility = name.style.visibility = "hidden";
    document.fonts.ready.then(() => {
      title.style.visibility = name.style.visibility = "";
      play(0.2);
    });
  }
}
