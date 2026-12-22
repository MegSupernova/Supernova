/*
 * Pausa dei movimenti che partono da soli (WCAG 2.2.2): erba, mare, nuvole, uccelli,
 * respiro e sguardo del pupo. Quello che muove chi visita (carezze, frecce, scroll,
 * caduta) continua a funzionare. La scelta resta salvata.
 *
 * Chi anima legge isMotionPaused() a ogni frame e ascolta "motion:change" su window;
 * per il CSS c'è la classe `is-motion-paused` su <html>.
 */

const STORAGE_KEY = "motion";

let paused = false;

/** I movimenti spontanei sono in pausa? */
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
  } catch {
    // archiviazione non disponibile (navigazione privata): vale solo per questa visita
  }
}

/** Riprende la scelta salvata. La chiama l'interruttore: senza, niente resta in pausa. */
export function restoreMotion() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === "paused") apply(true);
  } catch {
    // archiviazione non disponibile
  }
}
