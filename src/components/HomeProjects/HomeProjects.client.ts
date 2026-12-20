import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
gsap.registerPlugin(ScrollTrigger);

export function setupClientHomeProjects() {
  const section = document.querySelector(".HomeProjects") as HTMLElement;
  const container = section.querySelector(
    ".HomeProjects__Container ul"
  ) as HTMLUListElement;

  const totalWidth = container.scrollWidth;
  const viewportWidth = window.innerWidth;
  const scrollDistance = totalWidth - viewportWidth;

  gsap.to(container, {
    x: () => -scrollDistance,
    ease: "none",
    scrollTrigger: {
      trigger: section,
      start: "top top",
      end: () => `+=${scrollDistance}`,
      scrub: true,
      pin: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    },
  });

  const media = section.querySelectorAll(".HomeProjects__Media img");

  for (const img of media) {
    gsap.fromTo(
      img,
      { scaleX: 0, transformOrigin: "0% 50%" },
      {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: img,
          scrub: true,
        },
      }
    );
  }

  ScrollTrigger.addEventListener("refreshInit", () => {
    gsap.set(container, { x: 0 });
  });
}
