import { isSoundOn, toggleSound } from "../../scripts/sound";

/** Collega ogni interruttore allo stato dell'audio (anche più di uno nella pagina). */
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

  // l'onda si muove solo mentre si sente qualcosa (nella hero, prima del prato, resta ferma)
  window.addEventListener("sound:playing", (e) => {
    const { playing } = (e as CustomEvent<{ playing: boolean }>).detail;
    for (const button of buttons)
      button.classList.toggle("is-playing", playing);
  });
}
