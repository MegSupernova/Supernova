import { revealLine } from "../../scripts/reveal";

export interface ListParts {
  dot: HTMLElement;
  line: HTMLElement;
  rows: HTMLElement[];
}

/** Pallino, linea e poi le voci, una dopo l'altra. Il segno sopra alla linea entra a onda, lo fa chi chiama */
export function drawList(
  play: gsap.core.Timeline,
  { dot, line, rows }: ListParts,
) {
  play
    .from(dot, { scale: 0, duration: 0.6, ease: "back.out(2.2)" }, 0.25)
    .from(line, { scaleX: 0, duration: 1.1, ease: "power2.inOut" }, 0.45);
  rows.forEach((row, k) => {
    play.add(revealLine(row), 1 + k * 0.1);
  });
}
