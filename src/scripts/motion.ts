/*
 * Motion on/off. Spento vale come il movimento ridotto del sistema: si ferma ciò che si muove da
 * solo (WCAG 2.2.2) e niente vola, ruota, ingrandisce o va a velocità diverse. Lo scorrimento resta: si
 * sale e si scende tra le stanze, tutto insieme. Menu, progetti e finestre sfumano, sempre sopra a quello
 * che c'era: passare dal vuoto fa un lampo, pericoloso per chi ha un'epilessia fotosensibile. In più il paesaggio resta com'è in quel momento, invece di raddrizzarsi. La
 * scelta resta salvata.
 *
 * Lo stato è la classe `is-motion-paused` su <html>: la mette `BaseHead` prima del primo disegno, in
 * ogni pagina. Il CSS lo calma `global.scss` (e `_still.scss` nei componenti); chi anima da script legge `isStill()` ogni
 * volta che parte, non una volta sola, e se serve ascolta "motion:change" su window.
 */

const CLASS = "is-motion-paused";
let system: MediaQueryList | null = null;

export const isMotionPaused = () =>
  document.documentElement.classList.contains(CLASS);

export function isStill() {
  system ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  return system.matches || isMotionPaused();
}

/** Con meno movimento, chi arriva sfuma e basta, in fretta. Altrimenti non fa niente */
export function fadeIn(el: Element) {
  if (isStill())
    el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 250,
      easing: "ease-out",
    });
}

export function toggleMotion() {
  const paused = document.documentElement.classList.toggle(CLASS);
  window.dispatchEvent(new CustomEvent("motion:change"));
  try {
    localStorage.setItem("motion", paused ? "paused" : "running");
  } catch {}
}
