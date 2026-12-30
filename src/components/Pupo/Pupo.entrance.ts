import type { FallState, PupoFall } from "./Pupo.fall";

const TIME = 3.4;
const BACK = 1.7;
const WHEEL = 20;
const SWIPE = 30;
const FLOOR = -1.05;
const DOWN = new Set(["ArrowDown", "PageDown", " "]);

/**
 * In prova (`/prova-entrata/`): al posto della caduta. La pagina non scorre; al primo gesto in giù
 * i testi escono e il prato nasce intorno al pupo, che ci rotola dentro. In su si torna alla hero.
 */
export function createPupoEntrance(stage: HTMLElement): PupoFall | null {
  const track = stage.querySelector<HTMLElement>("[data-pupo-track]");
  if (!track) return null;
  const html = document.documentElement;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const abort = new AbortController();
  const { signal } = abort;

  let enter = 0;
  let goal = 0;
  let last = -1;

  const out: FallState = {
    phase: "IDLE",
    busy: false,
    home: true,
    grounded: false,
    speed: 0,
    floor: -100,
    land: { size: 1, y: 0, floor: FLOOR },
    stretch: 1,
    surprise: 0,
    smile: 0,
    roll: 0,
    pitch: 0,
    yaw: 0,
    enter: 0,
  };

  const wake = () =>
    (
      window as unknown as { pupo?: { stage: { invalidate(): void } } }
    ).pupo?.stage.invalidate();
  const aim = (to: number, now = false) => {
    goal = to;
    if (now || still.matches) enter = to;
    html.classList.toggle("is-past-hero", to === 1);
    wake();
  };
  const ready = () =>
    goal === 0 &&
    !html.classList.contains("is-preloading") &&
    !html.classList.contains("is-growing");

  window.addEventListener(
    "pupo:drop",
    (e) => aim(1, !!(e as CustomEvent<{ now?: boolean } | null>).detail?.now),
    { signal },
  );
  window.addEventListener("pupo:home", () => aim(0, true), { signal });
  window.addEventListener("pupo:lift", () => aim(0), { signal });
  window.addEventListener(
    "wheel",
    (e) => {
      if (ready() && !e.ctrlKey && e.deltaY > WHEEL) aim(1);
    },
    { signal, passive: true },
  );
  let startY: number | null = null;
  window.addEventListener(
    "touchstart",
    (e) => {
      startY = e.touches.length === 1 && ready() ? e.touches[0].clientY : null;
    },
    { signal, passive: true },
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      if (startY === null || startY - e.touches[0].clientY < SWIPE) return;
      startY = null;
      if (ready()) aim(1);
    },
    { signal, passive: true },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!ready() || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const onButton = (e.target as Element).closest?.("a, button");
      if (!DOWN.has(e.key) || (e.key === " " && onButton)) return;
      e.preventDefault();
      aim(1);
    },
    { signal },
  );

  return {
    update(now) {
      const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      if (enter < goal) enter = Math.min(goal, enter + dt / TIME);
      else if (enter > goal) enter = Math.max(goal, enter - dt / BACK);
      const box = track.getBoundingClientRect();
      out.enter = enter;
      out.busy = enter !== goal;
      out.home = enter === 0 && goal === 0;
      out.phase = out.home ? "IDLE" : "LANDED";
      out.grounded = !out.home;
      out.floor = out.home ? -100 : FLOOR;
      out.land.size = box.width;
      out.land.y = box.top + window.scrollY + box.height / 2;
      return out;
    },
    dispose: () => abort.abort(),
  };
}
