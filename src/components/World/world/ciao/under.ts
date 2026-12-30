import gsap from "gsap";
import { revealLine, waveTitle } from "../../../../scripts/reveal";
import {
  createSkillSlides,
  TURN,
} from "../../../SkillSlides/SkillSlides.client";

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
  const skills = panel?.querySelector<HTMLElement>("[data-slides]");
  if (!panel || !scroll || !skills)
    throw new Error("World: manca la parte sotto casa");
  panel.inert = true;

  let open = false;
  let moving = false;
  let covers = false;
  let timer = 0;
  let line: gsap.core.Timeline | null = null;
  let undo: (() => void) | null = null;
  /** 0 il testo, poi le skill, una per schermo */
  let at = 0;
  const go = (i: number) => {
    at = i;
    panel.classList.toggle("is-skills", i > 0);
  };
  const slides = createSkillSlides(skills, panel, scroll, (fits) => {
    if (fits || !at) return;
    // girando il telefono non ci stanno più: si continua a leggere da lì, scorrendo
    go(0);
    scroll.scrollTop = skills.offsetTop;
  });

  const clean = () => {
    window.clearTimeout(timer);
    scroll.style.overflowY = "";
    line?.kill();
    line = null;
    slides.halt();
    undo?.();
    undo = null;
    gsap.set(rows, { clearProps: "transform,opacity" });
  };
  const enter = () => {
    if (still() || !title) return;
    const wave = waveTitle(title);
    undo = wave.restore;
    line = gsap.timeline().add(wave.tween.timeScale(1.3), 0.1);
    rows.forEach((row, i) => {
      line?.add(revealLine(row), 0.6 + i * 0.12);
    });
  };

  const reset = () => {
    clean();
    open = moving = covers = false;
    go(0);
    slides.show(0);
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
    /** C'è una sezione a passi, e se ora si è lì */
    get steps() {
      return open && slides.fits;
    },
    get stepped() {
      return open && at > 0;
    },
    /** Dal testo alle skill e da una all'altra; falso se da quella parte sono finite */
    step(down: boolean) {
      const next = at + (down ? 1 : -1);
      if (!slides.fits || next < 0 || next > slides.count) return false;
      clean();
      const from = at;
      const had = panel.contains(document.activeElement);
      go(next);
      moving = true;
      scroll.style.overflowY = "hidden";
      if (from && next) slides.turn(next - 1);
      else if (next) slides.enter(0, 0.45, true);
      else slides.leave(0);
      if (had) {
        if (next) slides.focus(next - 1);
        else title?.focus({ preventScroll: true });
      }
      timer = window.setTimeout(
        () => {
          moving = false;
          scroll.style.overflowY = "";
        },
        from && next ? TURN * 1000 : TIME,
      );
      return true;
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
      if (on) {
        scroll.scrollTop = 0;
        go(0);
        slides.show(0);
      }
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
      if (!open) return;
      panel.inert = true;
      if (at) slides.leave(at - 1);
    },
    show(end = true) {
      clean();
      open = covers = true;
      moving = false;
      const had = ui.contains(document.activeElement);
      panel.inert = false;
      root.classList.add("is-under");
      scroll.scrollTop = end ? scroll.scrollHeight : 0;
      const last = end && slides.fits ? slides.count : 0;
      go(last);
      slides.show(Math.max(0, last - 1));
      if (had) title?.focus({ preventScroll: true });
    },
    reset,
    dispose() {
      reset();
      slides.dispose();
      panel.inert = false;
    },
  };
}
