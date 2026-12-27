import gsap from "gsap";

/*
 * "Torna sul prato", nell'angolo di ogni stanza: entra ed esce muovendosi con la stanza.
 * `side` dice da che parte: 1 da sotto, -1 da sopra. Rosa in ciao!, lavanda altrove.
 */

export type Side = 1 | -1;
const FAR = 48; // px

export function createBackButton(ui: HTMLElement, still: () => boolean) {
  const box = ui.querySelector<HTMLElement>("[data-world-out]");
  const button = box?.querySelector<HTMLElement>(".Button");
  // da un progetto si torna all'elenco, non sul prato
  const toList = box?.querySelector<HTMLElement>("[data-back-list]");
  let shown = false;

  return {
    /** dentro a un progetto il bottone porta ai lavori */
    swap(on: boolean) {
      if (!button || !toList) return;
      button.hidden = on;
      toList.hidden = !on;
    },
    show(side: Side, pink: boolean, delay = 0) {
      if (!box || shown) return;
      shown = true;
      box.hidden = false;
      button?.classList.toggle("Button--Pink", pink);
      button?.classList.toggle("Button--Lilac", !pink);
      gsap.killTweensOf(box);
      if (still()) {
        gsap.set(box, { y: 0, scale: 1, rotation: 0 });
        gsap.to(box, { autoAlpha: 1, duration: 0.25 });
        return;
      }
      gsap.fromTo(
        box,
        { y: side * FAR, scale: 0.4, rotation: side * 50, autoAlpha: 0 },
        {
          y: 0,
          scale: 1,
          rotation: 0,
          autoAlpha: 1,
          duration: 0.8,
          delay,
          ease: "back.out(1.6)",
        },
      );
    },
    hide(side: Side) {
      if (!box || !shown) return;
      shown = false;
      // sta per sparire: chi usa la tastiera passa al titolo della stanza
      if (box.contains(document.activeElement))
        ui.querySelector<HTMLElement>(
          "[data-world-panel]:not([hidden]) h3",
        )?.focus({ preventScroll: true });
      gsap.killTweensOf(box);
      gsap.to(box, {
        ...(still() ? {} : { y: side * FAR, scale: 0.4, rotation: side * 50 }),
        autoAlpha: 0,
        duration: still() ? 0.2 : 0.4,
        ease: "back.in(1.4)",
      });
    },
    dispose() {
      if (!box) return;
      gsap.killTweensOf(box);
      gsap.set(box, { clearProps: "all" }); // senza 3D è un bottone normale
    },
  };
}
