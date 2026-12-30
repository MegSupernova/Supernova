import {
  isMotionPaused,
  restoreMotion,
  toggleMotion,
} from "../../scripts/motion";

const TOLD = 2500;

export function setupClientMotionToggle() {
  const button = document.querySelector<HTMLButtonElement>(".MotionToggle");
  if (!button) return;

  const render = () => {
    const on = !isMotionPaused();
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", String(on));
  };

  let timer = 0;
  button.addEventListener("click", () => {
    toggleMotion();
    button.classList.add("is-told");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => button.classList.remove("is-told"), TOLD);
  });
  window.addEventListener("motion:change", render);
  restoreMotion();
  render();
}
