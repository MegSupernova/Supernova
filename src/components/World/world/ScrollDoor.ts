/*
 * Lo scroll continua oltre il prato: ancora verso il basso si entra in Lavori, verso l'alto,
 * da dentro una stanza, si esce. Chi si ferma sul prato resta libero di andare dove vuole.
 *
 * La pagina lì è già in fondo e non si muove: si legge il gesto (rotella, trackpad, dito).
 * Conta solo un gesto deciso; lo slancio di quello che ha portato fin qui non vale.
 */

const WHEEL = 160; // px di rotella, sommati, per decidere
const SWIPE = 70; // px di dito
const PAUSE = 350; // ms senza rotella: il gesto è finito, si ricomincia a contare

export type ScrollPlace = "meadow" | "room" | null;

export function createScrollDoor(events: {
  /** dove siamo adesso; null: in viaggio, in caduta, nella hero */
  place: () => ScrollPlace;
  onForward: () => void;
  onBack: () => void;
  /** movimento ridotto: si arriva senza viaggio, quindi serve un gesto nuovo */
  strict: () => boolean;
}) {
  const abort = new AbortController();
  const options = { signal: abort.signal, passive: true } as const;

  /** Un pannello che scorre ancora in quella direzione ha la precedenza */
  const scrolls = (target: EventTarget | null, down: boolean) => {
    const panel = (target as HTMLElement | null)?.closest?.(
      "[data-world-panel]",
    );
    if (!panel) return false;
    return down
      ? panel.scrollTop + panel.clientHeight < panel.scrollHeight - 1
      : panel.scrollTop > 0;
  };
  const decide = (place: ScrollPlace, down: boolean) => {
    if (place === "meadow" && down) events.onForward();
    else if (place === "room" && !down) events.onBack();
    else return false;
    return true;
  };

  let sum = 0;
  let last = 0;
  let was: ScrollPlace = null;
  let stale = false; // il gesto era già in corso quando si è arrivati qui
  window.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey) return; // zoom
      const now = performance.now();
      const fresh = now - last > PAUSE;
      last = now;
      const place = events.place();
      if (fresh) {
        sum = 0;
        stale = false;
      }
      if (place !== was) {
        sum = 0;
        // in una stanza ci si arriva da un viaggio: il gesto di prima non la fa lasciare
        stale = !fresh && (events.strict() || place === "room");
        was = place;
      }
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const delta = e.deltaY * unit;
      if (!place || stale || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (scrolls(e.target, delta > 0)) {
        sum = 0;
        return;
      }
      if (sum * delta < 0) sum = 0;
      sum += delta;
      if (Math.abs(sum) > WHEEL && decide(place, sum > 0)) sum = 0;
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
      const moved = startY - y; // dito in su = si scende
      if (scrolls(e.target, moved > 0)) startY = y;
      else if (Math.abs(moved) > SWIPE && events.place() === from) {
        if (decide(from, moved > 0)) startY = null;
      }
    },
    options,
  );

  return { dispose: () => abort.abort() };
}
