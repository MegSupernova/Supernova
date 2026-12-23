import {
  isMotionPaused,
  restoreMotion,
  toggleMotion,
} from "../../scripts/motion";

export function setupClientMotionToggle() {
  const button = document.querySelector<HTMLButtonElement>(".MotionToggle");
  if (!button) return;

  const render = () => {
    const on = !isMotionPaused();
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", String(on));
  };

  button.addEventListener("click", toggleMotion);
  window.addEventListener("motion:change", render);
  restoreMotion();
  render();
}
