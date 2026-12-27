/*
 * Entrata e uscita di un riquadro bianco: cresce dal punto `origin` con un piccolo rimbalzo ed
 * esce rimpicciolendo. Lo usano le modaline di ciao! e la presentazione dei progetti.
 */

export const cardIn = (
  line: gsap.core.Timeline,
  card: HTMLElement,
  origin: string,
  at: gsap.Position = 0,
) =>
  line.fromTo(
    card,
    { scale: 0.8, opacity: 0, transformOrigin: origin },
    {
      scale: 1,
      opacity: 1,
      duration: 0.45,
      ease: "back.out(1.5)",
      clearProps: "transform,transformOrigin,opacity",
    },
    at,
  );

/** I testi se ne vanno per primi, dall'ultimo */
export const rowsOut = (
  line: gsap.core.Timeline,
  rows: (HTMLElement | null)[],
  at: gsap.Position = 0,
) =>
  line.to(
    rows,
    {
      y: -10,
      opacity: 0,
      duration: 0.2,
      ease: "power2.in",
      stagger: { amount: 0.08, from: "end" },
    },
    at,
  );

export const cardOut = (
  line: gsap.core.Timeline,
  card: HTMLElement,
  origin: string,
  at: gsap.Position = 0.18,
) =>
  line.to(
    card,
    {
      scale: 0.85,
      opacity: 0,
      transformOrigin: origin,
      duration: 0.28,
      ease: "power2.in",
    },
    at,
  );
