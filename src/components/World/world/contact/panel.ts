import gsap from "gsap";
import { revealLine, waveTitle } from "../../../../scripts/reveal";

/*
 * Entrata del pannello dei contatti: lo sfondo si scopre da destra verso sinistra (dal basso
 * sugli schermi verticali); a metà strada entra il titolo, a onda ([data-title]), poi le righe
 * una dopo l'altra ([data-rise]) e, dopo l'email, i social uno per volta ([data-rise="next"]).
 * Con il movimento ridotto compare tutto e basta.
 */

const OPEN = 1.5; // secondi
const CLOSE = 1;
const PACE = 1.35; // i testi vanno più svelti del loro passo normale
const TITLE_AT = 0.65;
const LINES_AT = TITLE_AT + 0.45;
const LINE_GAP = 0.14; // tra una riga e la successiva
const SOCIAL_WAIT = 0.24; // dall'email al primo social
const SOCIAL_GAP = 0.1; // tra un social e il successivo

export function createContactPanel(panel: HTMLElement) {
  const title = panel.querySelector<HTMLElement>("[data-title]");
  const rows = [...panel.querySelectorAll<HTMLElement>("[data-rise]")];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const upright = window.matchMedia("(orientation: portrait)");
  const OPENED = "inset(0% 0% 0% 0%)";
  const closed = () =>
    upright.matches ? "inset(100% 0% 0% 0%)" : "inset(0% 0% 0% 100%)";

  let line: gsap.core.Timeline | null = null;
  let undo: (() => void)[] = [];
  let shut: (() => void) | null = null; // chi aspetta che il pannello sia chiuso
  const isShut = () => {
    shut?.();
    shut = null;
  };
  const reset = () => {
    isShut();
    line?.kill();
    line = null;
    for (const back of undo) back();
    undo = [];
    gsap.set([panel, ...rows], { clearProps: "clipPath,transform,opacity" });
  };
  // chi arriva con il TAB su un link non aspetta la fine
  panel.addEventListener("focusin", (e) => {
    if ((e.target as Element).closest("a, button")) line?.progress(1);
  });

  return {
    /** `quick`: dal menu, un po' più svelto */
    open(quick = false) {
      reset();
      if (still.matches) return;
      line = gsap.timeline().fromTo(
        panel,
        { clipPath: closed() },
        {
          clipPath: OPENED,
          duration: OPEN,
          ease: "power2.inOut",
          clearProps: "clipPath",
        },
      );
      if (title) {
        const wave = waveTitle(title);
        undo.push(wave.restore);
        line.add(wave.tween.timeScale(PACE), TITLE_AT);
      }
      let at = LINES_AT;
      let social = false;
      rows.forEach((row, i) => {
        const next = row.dataset.rise === "next";
        if (i) at += !next ? LINE_GAP : social ? SOCIAL_GAP : SOCIAL_WAIT;
        social = next;
        line?.add(revealLine(row).timeScale(PACE), at);
      });
      if (quick) line.timeScale(1.5);
    },
    /** Si richiude come si è aperto; la promessa si compie a pannello chiuso */
    close() {
      line?.kill();
      if (still.matches) {
        reset();
        return Promise.resolve();
      }
      line = gsap
        .timeline({ onComplete: isShut })
        .fromTo(
          panel,
          { clipPath: panel.style.clipPath || OPENED },
          { clipPath: closed(), duration: CLOSE, ease: "power2.inOut" },
        );
      return new Promise<void>((resolve) => {
        shut = resolve;
      });
    },
    reset,
  };
}
