const WHEEL = 90;
const SWIPE = 50;
export const SLACK = 40;
const PAUSE = 130; // ms senza rotella: l'inerzia manda eventi più fitti di così
const LULL = 300;
const FORGET = 900;
const OVER = 240;
const RECENT = 300;

export type ScrollPlace = "meadow" | "room" | "under" | null;

export function createScrollDoor(events: {
  text: () => HTMLElement | null;
  /** quanto può mancare alla fine del testo perché valga come finito */
  slack: () => number;
  holds: () => boolean;
  steps: () => boolean;
  place: () => ScrollPlace;
  onStep: (down: boolean) => boolean;
  strict: () => boolean;
}) {
  const abort = new AbortController();
  const options = { signal: abort.signal, passive: true } as const;

  const scrolls = (target: EventTarget | null, down: boolean) => {
    if (events.steps()) return false;
    const panel =
      events.text() ??
      (target as HTMLElement | null)?.closest?.("[data-world-panel]");
    if (!panel) return false;
    return down
      ? panel.scrollTop + panel.clientHeight <
          panel.scrollHeight - events.slack()
      : panel.scrollTop > 2;
  };
  let sum = 0;
  let last = 0;
  let was: ScrollPlace = null;
  let stale = false;
  let crossing = false;
  let halted = false;
  let sign = 0;
  let force = 0;
  let push = 0;
  let low = 0;
  let steady = 0;
  let pushed = 0;
  window.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const delta = e.deltaY * unit;
      if (!delta) return;
      const now = performance.now();
      const before = force;
      force = Math.abs(delta);
      const gap = now - last;
      const fresh =
        gap > (force < before ? LULL : PAUSE) || Math.sign(delta) !== sign;
      if (now - last > FORGET || Math.sign(delta) !== sign) sum = 0;
      last = now;
      sign = Math.sign(delta);
      steady =
        force >= 40 && Math.abs(force - before) <= force * 0.02
          ? steady + 1
          : 0;
      push = fresh ? force : push + (force - push) * 0.5;
      low = fresh ? push : Math.min(low, push);
      const again = push > low * 1.5 + 6 || steady > 3;
      if (fresh || again) {
        pushed = now;
        low = push;
      }

      const place = events.place();
      if (place !== was) {
        sum = 0;
        stale =
          (events.strict() || place !== "meadow") && now - pushed > RECENT;
        crossing = false;
        // senza viaggio si arriva mentre la rotella gira ancora: vale solo dopo una pausa
        halted = events.strict() && place === "meadow";
        was = place;
      }
      if (gap > LULL) halted = false;
      if (!place || halted) return;
      if (scrolls(e.target, delta > 0)) {
        sum = 0;
        stale = false;
        crossing = true;
        return;
      }
      if (pushed === now) stale = false;
      if (fresh || (again && events.holds())) crossing = false;
      if (stale || (crossing && events.holds())) return;
      sum += delta;
      const enough = crossing ? OVER : WHEEL;
      if (Math.abs(sum) > enough && events.onStep(sum > 0)) sum = 0;
    },
    options,
  );

  let startY: number | null = null;
  let from: ScrollPlace = null;
  window.addEventListener(
    "touchstart",
    (e) => {
      from = events.place();
      startY = e.touches.length === 1 && from ? e.touches[0].clientY : null;
    },
    options,
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      if (startY === null || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      const moved = startY - y;
      if (scrolls(e.target, moved > 0)) startY = null;
      else if (Math.abs(moved) > SWIPE && events.place() === from) {
        if (events.onStep(moved > 0)) startY = null;
      }
    },
    options,
  );

  return { dispose: () => abort.abort() };
}
