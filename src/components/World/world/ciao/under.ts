import gsap from "gsap";
import { isUnderHeader, solidHeader } from "../../../../scripts/header";
import { revealLine, waveTitle } from "../../../../scripts/reveal";

const TIME = 1100;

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

  const header = () =>
    solidHeader("sotto casa", open && isUnderHeader(scroll.scrollTop));
  scroll.addEventListener("scroll", header, { passive: true });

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

  const reset = () => {
    clean();
    open = moving = covers = false;
    header();
    panel.inert = true;
    root.classList.remove("is-under");
    void root.offsetWidth;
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
      const { activeElement: active } = document;
      const had = on ? ui.contains(active) : panel.contains(active);
      if (on) scroll.scrollTop = 0;
      header();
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
    release() {
      covers = false;
      solidHeader("sotto casa", false);
      if (open) panel.inert = true;
    },
    show(end = true) {
      clean();
      open = covers = true;
      moving = false;
      const had = ui.contains(document.activeElement);
      panel.inert = false;
      root.classList.add("is-under");
      scroll.scrollTop = end ? scroll.scrollHeight : 0;
      header();
      if (had) title?.focus({ preventScroll: true });
    },
    reset,
    dispose() {
      reset();
      scroll.removeEventListener("scroll", header);
      panel.inert = false;
    },
  };
}
