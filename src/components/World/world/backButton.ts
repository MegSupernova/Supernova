import gsap from "gsap";

export type Side = 1 | -1;
const FAR = 48;

export function createBackButton(ui: HTMLElement, still: () => boolean) {
  const box = ui.querySelector<HTMLElement>("[data-world-out]");
  const button = box?.querySelector<HTMLElement>(".Button");
  const toList = box?.querySelector<HTMLElement>("[data-back-list]");
  const status = ui.querySelector("[data-world-status]");
  let shown = false;

  return {
    swap(on: boolean) {
      if (!button || !toList) return;
      button.hidden = on;
      toList.hidden = !on;
      if (status) status.textContent = on ? "Esc per tornare ai progetti." : "";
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
      gsap.set(box, { clearProps: "all" });
    },
  };
}
