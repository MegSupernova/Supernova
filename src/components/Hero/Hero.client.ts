import gsap from "gsap";
import { setAmbience } from "../../scripts/ambience";
import { isStill } from "../../scripts/motion";
import { AWAY, waveTitle } from "../../scripts/reveal";

const OPENING = 0.45;
/** Tornando dal prato: prima si ritira un po' lui */
const RETURN = 0.8;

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

  let texts: { line: gsap.core.Timeline; finish: () => void } | null = null;
  const build = () => {
    title.setAttribute("aria-label", title.textContent?.trim() ?? "");
    const line = gsap.timeline();
    // prima il nome, poi il titolo, con la stessa onda
    let at = 0;
    const waves = [
      name,
      ...title.querySelectorAll<HTMLElement>(".Hero__Line"),
    ].map((el) => {
      const aria = el === name ? "auto" : "hidden";
      const wave = waveTitle(el, { aria, keep: true });
      line.add(wave.tween, at);
      at += wave.length;
      return wave;
    });
    const finish = () => {
      line.kill();
      for (const { restore } of waves) restore();
      title.removeAttribute("aria-label");
      html.classList.remove("is-hero-leaving");
      texts = null;
    };
    line.eventCallback("onComplete", finish);
    line.eventCallback("onReverseComplete", finish);
    texts = { line, finish };
    return texts;
  };
  const play = (delay: number) => {
    html.classList.remove("is-hero-leaving");
    // stavano uscendo: tornano da dove sono
    if (texts) texts.line.timeScale(1);
    else if (isStill()) return;
    else build().line.delay(delay);
  };
  const leave = () => {
    if (texts?.line.progress() === 0) return texts.finish();
    const line = texts?.line ?? build().line.progress(1, true);
    html.classList.add("is-hero-leaving");
    line.timeScale(AWAY);
  };
  window.addEventListener("hero:texts", (e) => {
    const { show, now } = (e as CustomEvent<{ show: boolean; now: boolean }>)
      .detail;
    if (now || isStill()) texts?.finish();
    else if (show) play(RETURN);
    else leave();
  });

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
