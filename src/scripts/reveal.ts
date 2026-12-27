import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

/*
 * Entrate dei testi, da gsapify.com/gsap-text-animations:
 *   waveTitle  "Wave Color Shift": le lettere salgono una dopo l'altra, da lavanda a inchiostro
 *   revealLine "Line-by-Line Reveal": la riga sale e compare
 * Chi le usa controlla prima prefers-reduced-motion.
 */

const EACH = 0.04; // secondi tra una lettera e la successiva

/** Dove sta ogni lettera nel testo intero */
function letterLefts(el: HTMLElement) {
  const lefts: number[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    for (let i = 0; i < text.length; i++) {
      if (!text[i].trim()) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      lefts.push(range.getBoundingClientRect().left);
    }
  }
  return lefts;
}

/** Titolo a onda. `restore` rimette il testo intero (lo fa da sola alla fine) */
export function waveTitle(
  el: HTMLElement,
  { delay = 0, aria = "auto" as "auto" | "hidden" | "none" } = {},
) {
  gsap.registerPlugin(SplitText);
  const lefts = letterLefts(el);
  const split = SplitText.create(el, { type: "lines,words,chars", aria });
  // divise, le lettere perdono la crenatura: si rimettono dov'erano, così alla fine non scatta
  const now = split.chars.map((c) => c.getBoundingClientRect().left);
  gsap.set(split.chars, { x: (i: number) => (lefts[i] ?? now[i]) - now[i] });
  const lilac = getComputedStyle(el).getPropertyValue("--clr-lilac").trim();
  const restore = () => split.revert();
  const tween = gsap.from(split.chars, {
    y: "0.5em", // i loro 40px, in proporzione al carattere
    color: lilac,
    opacity: 0,
    duration: 0.6,
    delay,
    ease: "sine.out",
    stagger: EACH,
    onComplete: restore,
  });
  /** `length`: secondi prima che possa partire la riga dopo */
  return { tween, restore, length: split.chars.length * EACH };
}

export const revealLine = (el: HTMLElement) =>
  gsap.from(el, {
    y: 30,
    opacity: 0,
    duration: 0.8,
    ease: "power2.out",
    clearProps: "transform,opacity",
  });
