import gsap from "gsap";
import { revealLine, waveTitle } from "../../../../scripts/reveal";

const OPEN = 1.5;
const CLOSE = 1;
const PACE = 1.35;
const TITLE_AT = 0.65;
const LINES_AT = TITLE_AT + 0.45;
const LINE_GAP = 0.14;
const SOCIAL_WAIT = 0.24;
const SOCIAL_GAP = 0.1;

export function createContactPanel(panel: HTMLElement) {
  const title = panel.querySelector<HTMLElement>("[data-title]");
  const rows = [...panel.querySelectorAll<HTMLElement>("[data-rise]")];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const upright = window.matchMedia("(orientation: portrait)");
  const OPENED = "inset(0% 0% 0% 0%)";
  const closed = () =>
    upright.matches ? "inset(100% 0% 0% 0%)" : "inset(0% 0% 0% 100%)";

  let line: gsap.core.Timeline | null = null;
  let undo: (() => void)[] = [];
  let shut: (() => void) | null = null;
  const isShut = () => {
    shut?.();
    shut = null;
  };
  const reset = () => {
    isShut();
    line?.kill();
    line = null;
    for (const back of undo) back();
    undo = [];
    gsap.set([panel, ...rows], { clearProps: "clipPath,transform,opacity" });
  };
  panel.addEventListener("focusin", (e) => {
    if ((e.target as Element).closest("a, button")) line?.progress(1);
  });

  return {
    open(quick = false) {
      reset();
      if (still.matches) return;
      line = gsap.timeline().fromTo(
        panel,
        { clipPath: closed() },
        {
          clipPath: OPENED,
          duration: OPEN,
          ease: "power2.inOut",
          clearProps: "clipPath",
        },
      );
      if (title) {
        const wave = waveTitle(title);
        undo.push(wave.restore);
        line.add(wave.tween.timeScale(PACE), TITLE_AT);
      }
      let at = LINES_AT;
      let social = false;
      rows.forEach((row, i) => {
        const next = row.dataset.rise === "next";
        if (i) at += !next ? LINE_GAP : social ? SOCIAL_GAP : SOCIAL_WAIT;
        social = next;
        line?.add(revealLine(row).timeScale(PACE), at);
      });
      if (quick) line.timeScale(1.5);
    },
    close() {
      line?.kill();
      if (still.matches) {
        reset();
        return Promise.resolve();
      }
      line = gsap
        .timeline({ onComplete: isShut })
        .fromTo(
          panel,
          { clipPath: panel.style.clipPath || OPENED },
          { clipPath: closed(), duration: CLOSE, ease: "power2.inOut" },
        );
      return new Promise<void>((resolve) => {
        shut = resolve;
      });
    },
    reset,
  };
}
