/*
 * Lo scroll continua oltre il prato: ancora verso il basso si entra in Lavori e poi si passa da
 * una stanza all'altra; verso l'alto si ripassa da dove si è venuti. Dove porta ogni gesto lo decide `WorldDirector`.
 *
 * La pagina lì è già in fondo e non si muove: si legge il gesto (rotella, trackpad, dito).
 * Lo slancio del gesto che ha portato fin qui non vale: serve una spinta nuova. In fondo a un
 * testo invece basta continuare: si passa oltre con lo stesso gesto, dopo un piccolo margine.
 * Fa eccezione Lavori (`holds`): l'elenco è corto e lo slancio lo farebbe attraversare tutto.
 * Non si aspetta che il trackpad si fermi, perché l'inerzia dura anche un secondo: una
 * spinta nuova si riconosce perché cambia verso, riprende dopo una pausa o torna ad accelerare.
 */

const WHEEL = 90; // px di rotella, sommati, per decidere
const SWIPE = 50; // px di dito
/** Meno di così non è testo da leggere: è il margine in fondo, o le righe che stanno entrando */
export const SLACK = 40; // px
const PAUSE = 130; // ms senza rotella: l'inerzia manda eventi più fitti di così
const LULL = 300; // ms: dopo una pausa così la spinta è nuova anche se più debole di prima
const FORGET = 900; // ms: i colpetti di prima non si sommano più
const OVER = 240; // px oltre il bordo di un testo, col gesto che lo stava scorrendo
const RECENT = 300; // ms: una spinta data mentre si arrivava vale già qui

export type ScrollPlace = "meadow" | "room" | "under" | null;

export function createScrollDoor(events: {
  /** il testo che scorre a tutto schermo, dovunque sia il mouse */
  text: () => HTMLElement | null;
  /** in fondo a questo testo ci si ferma: per andare oltre serve una spinta nuova */
  holds: () => boolean;
  /** il testo non scorre: ogni gesto è un passo (l'elenco dei progetti) */
  steps: () => boolean;
  /** dove siamo adesso; null: in viaggio, in caduta, nella hero */
  place: () => ScrollPlace;
  /** un gesto deciso, in giù o in su: falso se da lì non porta da nessuna parte */
  onStep: (down: boolean) => boolean;
  /** movimento ridotto: si arriva senza viaggio, quindi serve un gesto nuovo */
  strict: () => boolean;
}) {
  const abort = new AbortController();
  const options = { signal: abort.signal, passive: true } as const;

  /** Un pannello che scorre ancora in quella direzione ha la precedenza */
  const scrolls = (target: EventTarget | null, down: boolean) => {
    if (events.steps()) return false;
    const panel =
      events.text() ??
      (target as HTMLElement | null)?.closest?.("[data-world-panel]");
    if (!panel) return false;
    return down
      ? panel.scrollTop + panel.clientHeight < panel.scrollHeight - SLACK
      : panel.scrollTop > 2;
  };
  let sum = 0;
  let last = 0;
  let was: ScrollPlace = null;
  let stale = false; // il gesto era già in corso quando si è arrivati qui
  let crossing = false; // il gesto stava scorrendo un testo
  let sign = 0;
  let force = 0; // px dell'ultimo scatto
  let push = 0; // forza della rotella, smussata
  let low = 0; // il punto più basso da quando il gesto si è fatto vecchio
  let steady = 0; // scatti uguali di fila: una rotella a tacche, l'inerzia cala sempre
  let pushed = 0; // quando è cominciata l'ultima spinta nuova
  window.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey) return; // zoom
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const delta = e.deltaY * unit;
      if (!delta) return;
      const now = performance.now();
      const before = force;
      force = Math.abs(delta);
      // se la pagina singhiozza anche l'inerzia arriva a buchi, ma continua a calare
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
        // in una stanza ci si arriva da un viaggio: il gesto di prima non la fa lasciare,
        // a meno che non sia una spinta data mentre si arrivava
        stale =
          (events.strict() || place !== "meadow") && now - pushed > RECENT;
        crossing = false;
        was = place;
      }
      if (!place) return;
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
      const moved = startY - y; // dito in su = si scende
      if (scrolls(e.target, moved > 0)) startY = null;
      else if (Math.abs(moved) > SWIPE && events.place() === from) {
        if (events.onStep(moved > 0)) startY = null;
      }
    },
    options,
  );

  return { dispose: () => abort.abort() };
}
