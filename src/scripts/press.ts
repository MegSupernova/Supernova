/*
 * Il bottone si preme davvero: al click si schiaccia in fretta e torna su con un piccolo
 * rimbalzo (tempi e misure di meg-supernova-ui). Vale per mouse, dito e tastiera.
 * Un solo ascoltatore per tutta la pagina; con il movimento ridotto non succede niente.
 */

/** Quanto si schiaccia ogni famiglia di bottoni */
const DEPTH: [selector: string, scale: number][] = [
  [".PillButton", 0.92],
  [".Toggle", 0.85],
  [".RoomCard__Close", 0.85],
  [".Button", 0.88],
];
const DOWN = 120; // ms
const UP = 400;

export function setupPress() {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  document.addEventListener(
    "click",
    (e) => {
      if (still.matches || !(e.target instanceof Element)) return;
      for (const [selector, depth] of DEPTH) {
        const button = e.target.closest<HTMLElement>(selector);
        if (!button) continue;
        // premuto di nuovo mentre risale: riparte da dov'è
        const from = getComputedStyle(button).scale;
        button.animate(
          [
            {
              scale: from === "none" ? "1" : from,
              easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
            },
            {
              scale: String(depth),
              offset: DOWN / (DOWN + UP),
              easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
            },
            { scale: "1" },
          ],
          DOWN + UP,
        );
        return;
      }
    },
    true,
  );
}
