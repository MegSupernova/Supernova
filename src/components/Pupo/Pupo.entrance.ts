import { isStill } from "../../scripts/motion";

const TIME = 3.4;
const BACK = 1.7;
const WHEEL = 20;
const SWIPE = 30;
const DOWN = new Set(["ArrowDown", "PageDown", " "]);

export interface EntranceState {
  /** nella hero, fermo */
  home: boolean;
  busy: boolean;
  /** quanto è nato il prato, da 0 a 1 */
  enter: number;
}

export interface PupoEntrance {
  update: (now: number) => EntranceState;
  dispose: () => void;
}

/**
 * Lo schermo è uno solo: senza questo, su iPhone e iPad il dito solleva tutta la pagina (l'effetto
 * elastico) mentre l'animazione va avanti da ferma. Restano libere le due dita, lo spostamento a
 * pagina ingrandita e ciò che scorre davvero.
 */
function pullsPage(e: TouchEvent) {
  const html = document.documentElement;
  if (!html.classList.contains("is-one-screen") || e.touches.length !== 1)
    return false;
  if ((window.visualViewport?.scale ?? 1) > 1.01) return false;
  if (html.scrollHeight > window.innerHeight + 2) return false;
  for (let el = e.target as Element | null; el && el !== html; ) {
    if (
      el.scrollHeight > el.clientHeight + 1 &&
      /auto|scroll/.test(getComputedStyle(el).overflowY)
    )
      return false;
    el = el.parentElement;
  }
  return true;
}

/**
 * Dalla hero al prato senza scorrere la pagina: al primo gesto in giù i testi escono e il prato
 * nasce intorno al pupo, che ci rotola dentro. In su si torna alla hero. Vale solo col mondo 3D
 * (`html.is-one-screen`): senza, hero e testi stanno uno sotto all'altro e si scorre.
 */
export function createPupoEntrance(): PupoEntrance {
  const html = document.documentElement;
  const abort = new AbortController();
  const { signal } = abort;

  let enter = 0;
  let goal = 0;
  let last = -1;
  const out: EntranceState = { home: true, busy: false, enter: 0 };

  const wake = () =>
    (
      window as unknown as { pupo?: { stage: { invalidate(): void } } }
    ).pupo?.stage.invalidate();
  const aim = (to: number, now = false) => {
    if (!html.classList.contains("is-one-screen")) return;
    const moved = goal !== to;
    goal = to;
    if (now) enter = to;
    // con meno movimento si scorre di uno schermo, testi compresi (`rise` in WorldDirector)
    else if (moved && to && isStill()) html.classList.add("is-wiping");
    html.classList.toggle("is-past-hero", to === 1);
    // le scritte escono e rientrano con la loro onda (`Hero.client.ts`)
    if (moved || now)
      window.dispatchEvent(
        new CustomEvent("hero:texts", { detail: { show: to === 0, now } }),
      );
    window.scrollTo(0, 0);
    wake();
  };
  const ready = () =>
    goal === 0 &&
    html.classList.contains("is-one-screen") &&
    !html.classList.contains("is-preloading") &&
    !html.classList.contains("is-growing");
  /** Con lo zoom alto la hero può essere più lunga dello schermo: prima si legge tutta */
  const atEnd = () =>
    window.scrollY + window.innerHeight >= html.scrollHeight - 2;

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
      if (ready() && atEnd() && !e.ctrlKey && e.deltaY > WHEEL) aim(1);
    },
    { signal, passive: true },
  );
  let startY: number | null = null;
  window.addEventListener(
    "touchstart",
    (e) => {
      const one = e.touches.length === 1 && ready() && atEnd();
      startY = one ? e.touches[0].clientY : null;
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
    "touchmove",
    (e) => {
      if (e.cancelable && pullsPage(e)) e.preventDefault();
    },
    { signal, passive: false },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!ready() || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const onButton = (e.target as Element).closest?.("a, button");
      if (!DOWN.has(e.key) || (e.key === " " && onButton) || !atEnd()) return;
      e.preventDefault();
      aim(1);
    },
    { signal },
  );

  return {
    update(now) {
      const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      if (isStill()) enter = goal;
      else if (enter < goal) enter = Math.min(goal, enter + dt / TIME);
      else if (enter > goal) enter = Math.max(goal, enter - dt / BACK);
      out.enter = enter;
      out.busy = enter !== goal;
      out.home = enter === 0 && goal === 0;
      return out;
    },
    dispose: () => abort.abort(),
  };
}
