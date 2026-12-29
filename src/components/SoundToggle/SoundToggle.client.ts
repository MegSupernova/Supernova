import { isSoundOn, toggleSound } from "../../scripts/sound";

export function setupClientSoundToggle() {
  const buttons = document.querySelectorAll<HTMLButtonElement>(".SoundToggle");
  if (!buttons.length) return;

  const render = () => {
    const on = isSoundOn();
    for (const button of buttons) {
      button.classList.toggle("is-on", on);
      button.setAttribute("aria-pressed", String(on));
    }
  };

  for (const button of buttons) button.addEventListener("click", toggleSound);
  window.addEventListener("sound:change", render);
  render();

  window.addEventListener("sound:playing", (e) => {
    const { playing } = (e as CustomEvent<{ playing: boolean }>).detail;
    for (const button of buttons)
      button.classList.toggle("is-playing", playing);
  });
}
