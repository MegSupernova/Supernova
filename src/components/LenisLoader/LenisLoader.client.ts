import Lenis from "lenis";

export function setupClientLenisLoader() {
  // autoRaf gestisce già il loop di animazione e anchors lo scroll verso gli #anchor:
  // un secondo loop requestAnimationFrame chiamerebbe lenis.raf() due volte per frame.
  return new Lenis({
    duration: 1,
    touchMultiplier: 2,
    anchors: true,
    autoRaf: true,
  });
}
