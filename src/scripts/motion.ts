/*
 * Pausa dei movimenti che partono da soli (WCAG 2.2.2): erba, mare, nuvole, uccelli,
 * respiro e sguardo del pupo. Quello che muove chi visita (carezze, frecce, scroll,
 * entrata nel prato) continua a funzionare. La scelta resta salvata.
 *
 * Chi anima legge isMotionPaused() a ogni frame e ascolta "motion:change" su window;
 * per il CSS c'è la classe `is-motion-paused` su <html>.
 */

const STORAGE_KEY = "motion";

let paused = false;

export function isMotionPaused() {
  return paused;
}

function apply(next: boolean) {
  paused = next;
  document.documentElement.classList.toggle("is-motion-paused", next);
  window.dispatchEvent(new CustomEvent("motion:change"));
}

export function toggleMotion() {
  apply(!paused);
  try {
    localStorage.setItem(STORAGE_KEY, paused ? "paused" : "running");
  } catch {}
}

export function restoreMotion() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === "paused") apply(true);
  } catch {}
}
