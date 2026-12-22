import {
  isMotionPaused,
  restoreMotion,
  toggleMotion,
} from "../../scripts/motion";

export function setupClientMotionToggle() {
  const button = document.querySelector<HTMLButtonElement>(".MotionToggle");
  const label = button?.querySelector("[data-motion-label]");
  if (!button || !label) return;

  const render = () => {
    label.textContent = isMotionPaused()
      ? "Riprendi le animazioni"
      : "Ferma le animazioni";
  };

  button.addEventListener("click", toggleMotion);
  window.addEventListener("motion:change", render);
  restoreMotion();
}
