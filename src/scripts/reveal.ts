import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

const EACH = 0.04;

/** Velocità con cui una scritta esce: la stessa timeline dell'entrata, all'indietro e più svelta */
export const AWAY = -2;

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

export function waveTitle(
  el: HTMLElement,
  {
    delay = 0,
    aria = "auto" as "auto" | "hidden" | "none",
    /** alla fine le lettere restano divise: le ricompone chi chiama, così si può anche tornare indietro */
    keep = false,
  } = {},
) {
  gsap.registerPlugin(SplitText);
  const lefts = letterLefts(el);
  const split = SplitText.create(el, { type: "lines,words,chars", aria });
  const now = split.chars.map((c) => c.getBoundingClientRect().left);
  gsap.set(split.chars, { x: (i: number) => (lefts[i] ?? now[i]) - now[i] });
  const lilac = getComputedStyle(el).getPropertyValue("--clr-lilac").trim();
  const restore = () => split.revert();
  const tween = gsap.from(split.chars, {
    y: "0.5em",
    color: lilac,
    opacity: 0,
    duration: 0.6,
    delay,
    ease: "sine.out",
    stagger: EACH,
    onComplete: keep ? undefined : restore,
  });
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
