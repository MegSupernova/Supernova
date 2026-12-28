import gsap from "gsap";
import { revealLine, waveTitle } from "../../../../scripts/reveal";

/*
 * Sotto casa: da ciao!, scorrendo, la stanza sale e sotto al pavimento ci sono i testi su Meg
 * (HTML vero, componente About, dati in src/data/about.ts). Il movimento è una transizione CSS (World.scss,
 * `.is-under`), qui c'è lo stato: aperto, in movimento, chiuso.
 */

const TIME = 1100; // ms, come --under-time in World.scss

export function createUnderHouse(
  layer: HTMLElement,
  ui: HTMLElement,
  still: () => boolean,
  redraw: () => void,
) {
  const root = layer.parentElement as HTMLElement;
  const panel = ui.querySelector<HTMLElement>("[data-world-under]");
  const scroll = ui.querySelector<HTMLElement>("[data-world-scroll]");
  const title = panel?.querySelector<HTMLElement>("[data-title]");
  const rows = [...(panel?.querySelectorAll<HTMLElement>("[data-rise]") ?? [])];
  if (!panel || !scroll) throw new Error("World: manca la parte sotto casa");
  panel.inert = true;

  let open = false;
  let moving = false;
  let covers = false;
  let timer = 0;
  let line: gsap.core.Timeline | null = null;
  let undo: (() => void) | null = null;

  const clean = () => {
    window.clearTimeout(timer);
    scroll.style.overflowY = "";
    line?.kill();
    line = null;
    undo?.();
    undo = null;
    gsap.set(rows, { clearProps: "transform,opacity" });
  };
  const enter = () => {
    if (still() || !title) return;
    const wave = waveTitle(title);
    undo = wave.restore;
    line = gsap.timeline().add(wave.tween.timeScale(1.3), 0.5);
    rows.forEach((row, i) => {
      line?.add(revealLine(row), 0.75 + i * 0.12);
    });
  };

  /** chiuso, senza movimento */
  const reset = () => {
    clean();
    open = moving = covers = false;
    panel.inert = true;
    root.classList.remove("is-under");
    void root.offsetWidth; // gli stili nuovi valgono prima che tornino le transizioni
  };

  return {
    panel,
    scroll,
    get open() {
      return open;
    },
    get moving() {
      return moving;
    },
    /** copre tutto lo schermo: la stanza non si disegna */
    get covers() {
      return covers;
    },
    toggle(on: boolean) {
      if (on === open) return;
      clean();
      open = on;
      moving = true;
      covers = false;
      redraw();
      // chi naviga da tastiera passa al titolo di sotto, e torna al bottone risalendo
      const { activeElement: active } = document;
      const had = on ? ui.contains(active) : panel.contains(active);
      if (on) scroll.scrollTop = 0;
      // lo slancio del gesto non deve scorrere i testi mentre arrivano
      scroll.style.overflowY = on ? "hidden" : "";
      panel.inert = !on;
      root.classList.toggle("is-under", on);
      if (had)
        (on
          ? title
          : ui.querySelector<HTMLElement>("[data-world-next] button")
        )?.focus({ preventScroll: true });
      if (on) enter();
      timer = window.setTimeout(
        () => {
          moving = false;
          covers = on;
          scroll.style.overflowY = "";
        },
        still() ? 250 : TIME,
      );
    },
    /** la stanza sotto sta per arrivare: la tela torna a disegnare */
    release() {
      covers = false;
      if (open) panel.inert = true;
    },
    /** Già aperto. In fondo ai testi, se ci si torna risalendo dalla stanza che viene dopo */
    show(end = true) {
      clean();
      open = covers = true;
      moving = false;
      const had = ui.contains(document.activeElement);
      panel.inert = false;
      root.classList.add("is-under");
      scroll.scrollTop = end ? scroll.scrollHeight : 0;
      if (had) title?.focus({ preventScroll: true });
    },
    reset,
    /** senza 3D i testi stanno nella pagina, e si devono poter usare */
    dispose() {
      reset();
      panel.inert = false;
    },
  };
}
