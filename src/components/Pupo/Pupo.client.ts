/*
 * Caricamento progressivo: three.js (~160 KB gzip) viene scaricato solo quando
 * il pupo sta per entrare nel viewport, e solo se il browser ha WebGL2.
 * Fino ad allora (e per sempre, senza WebGL) si vede il poster SVG.
 */
export function setupClientPupo() {
  const root = document.querySelector<HTMLElement>(".Pupo");
  const canvas = root?.querySelector<HTMLCanvasElement>(".Pupo__Canvas");
  if (!root || !canvas) return;

  if (!hasWebGL2()) return;

  const io = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const { createPupoScene } = await import("./Pupo.scene");
      const scene = createPupoScene(canvas, root);
      // due frame: il primo render è avvenuto, poi dissolvenza dal poster
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("is-ready")));
      // utile per il profiling da console
      (window as unknown as { pupo?: typeof scene }).pupo = scene;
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
