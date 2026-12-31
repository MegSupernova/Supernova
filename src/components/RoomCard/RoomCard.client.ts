import gsap from "gsap";
import { cardIn, cardOut, rowsOut } from "../../scripts/card";
import { fadeIn, isStill } from "../../scripts/motion";
import { revealLine, waveTitle } from "../../scripts/reveal";

const GAP = 16;
const NAVBAR = 80;

export function setupClientRoomCard(card: HTMLDialogElement) {
  const title = card.querySelector<HTMLElement>("[data-title]");
  const rows = [...card.querySelectorAll<HTMLElement>("[data-rise]")];
  const full = window.matchMedia("(width < 768px), (height <= 560px)");
  const abort = new AbortController();
  const { signal } = abort;

  let anchor: HTMLElement | null = null;
  let line: gsap.core.Timeline | null = null;
  let restore: (() => void) | null = null;
  let leaving = false;

  const clean = () => {
    line?.kill();
    line = null;
    restore?.();
    restore = null;
    gsap.set([card, title, ...rows], {
      clearProps: "transform,transformOrigin,opacity,clipPath",
    });
  };

  const place = () => {
    card.style.left = card.style.top = "";
    if (full.matches || !anchor) return "50% 100%";
    const at = anchor.getBoundingClientRect();
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const right = at.right + GAP + w <= window.innerWidth - GAP;
    const left = at.left - GAP - w >= GAP;
    const x = right
      ? at.right + GAP
      : left
        ? at.left - GAP - w
        : (window.innerWidth - w) / 2;
    const middle = at.top + at.height / 2;
    const y = Math.max(
      NAVBAR,
      Math.min(middle - h / 2, window.innerHeight - h - GAP),
    );
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
    const from = right ? 0 : left ? w : w / 2;
    return `${from}px ${Math.max(0, Math.min(h, middle - y))}px`;
  };

  const shut = () => {
    leaving = false;
    if (card.open) card.close();
    clean();
  };

  const close = () => {
    if (!card.open || leaving) return;
    leaving = true;
    if (isStill()) {
      card
        .animate([{ opacity: 1 }, { opacity: 0 }], 200)
        .finished.then(shut, () => {});
      return;
    }
    line?.progress(1);
    const origin = place();
    line = gsap.timeline({ onComplete: shut });
    rowsOut(line, [title, ...rows]);
    if (full.matches)
      line.fromTo(
        card,
        { clipPath: "inset(0% 0% 0% 0%)" },
        {
          clipPath: "inset(100% 0% 0% 0%)",
          duration: 0.5,
          ease: "power3.inOut",
        },
        0.15,
      );
    else cardOut(line, card, origin);
  };

  card.addEventListener(
    "cancel",
    (e) => {
      e.preventDefault();
      close();
    },
    { signal },
  );
  card.addEventListener("close", () => shut(), { signal });
  card.addEventListener(
    "click",
    (e) => {
      const target = e.target as Element;
      if (target === card || target.closest("[data-close]")) close();
    },
    { signal },
  );
  card.addEventListener("keydown", (e) => e.stopPropagation(), { signal });
  let settle = 0;
  window.addEventListener(
    "resize",
    () => {
      window.clearTimeout(settle);
      if (card.open)
        settle = window.setTimeout(() => card.open && place(), 150);
    },
    { signal },
  );

  return {
    get open() {
      return card.open;
    },
    show(by: HTMLElement) {
      if (card.open) return;
      clean();
      anchor = by;
      card.showModal();
      // sulla modale e non sulla X: aprendo col dito Safari le mostrerebbe il bordo. Da tastiera il
      // primo TAB va alla X
      card.focus({ preventScroll: true });
      card.scrollTop = 0;
      const origin = place();
      if (isStill()) return fadeIn(card);
      line = gsap.timeline();
      if (full.matches)
        line.fromTo(
          card,
          { clipPath: "inset(100% 0% 0% 0%)" },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 0.65,
            ease: "power3.inOut",
            clearProps: "clipPath",
          },
        );
      else cardIn(line, card, origin);
      const start = full.matches ? 0.35 : 0.15;
      if (title) {
        const wave = waveTitle(title);
        restore = wave.restore;
        line.add(wave.tween.timeScale(1.6), start);
      }
      rows.forEach((row, i) => {
        line?.add(revealLine(row).timeScale(1.5), start + 0.15 + i * 0.05);
      });
    },
    close,
    shut,
    dispose() {
      shut();
      abort.abort();
    },
  };
}

export type RoomCard = ReturnType<typeof setupClientRoomCard>;
