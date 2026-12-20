/*
 * Caricamento progressivo: three.js (~160 KB gzip) viene scaricato solo quando
 * il pupo sta per entrare nel viewport, e solo se il browser ha WebGL2.
 * Durante il caricamento non si vede niente (poi il 3D compare con una dissolvenza):
 * il poster SVG piatto si mostra solo come riserva, se il 3D non può partire.
 */
export function setupClientPupo() {
  const root = document.querySelector<HTMLElement>(".Pupo");
  const canvas = root?.querySelector<HTMLCanvasElement>(".Pupo__Canvas");
  if (!root || !canvas) return;

  const fallback = () => root.classList.add("is-fallback");
  if (!hasWebGL2()) {
    fallback();
    return;
  }

  const io = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      try {
        const { createPupoScene } = await import("./Pupo.scene");
        const scene = createPupoScene(canvas, root);
        // due frame: il primo render è avvenuto, poi il 3D compare
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("is-ready")));
        // utile per il profiling da console
        (window as unknown as { pupo?: typeof scene }).pupo = scene;
      } catch (error) {
        // rete assente, contesto WebGL perso, ecc.: resta il disegno piatto
        console.error(error);
        fallback();
      }
    },
    { rootMargin: "300px 0px" },
  );
  io.observe(root);
}

function hasWebGL2() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}
