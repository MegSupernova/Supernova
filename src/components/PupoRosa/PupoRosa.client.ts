/*
 * Caricamento progressivo: three.js (~160 KB gzip) viene scaricato solo quando
 * la sezione sta per entrare nel viewport, e solo se il browser ha WebGL2.
 * Fino ad allora (e per sempre, senza WebGL) si vede il poster SVG.
 */
export function setupClientPupoRosa() {
  const section = document.querySelector<HTMLElement>(".PupoRosa");
  const canvas = section?.querySelector<HTMLCanvasElement>(".PupoRosa__Canvas");
  if (!section || !canvas) return;

  if (!hasWebGL2()) return;

  const io = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const { createPupoScene } = await import("./PupoRosa.scene");
      const scene = createPupoScene(canvas, section);
      // due frame: il primo render è avvenuto, poi dissolvenza dal poster
      requestAnimationFrame(() => requestAnimationFrame(() => section.classList.add("is-ready")));
      // utile per il profiling da console
      (window as unknown as { pupoRosa?: typeof scene }).pupoRosa = scene;
    },
    { rootMargin: "300px 0px" },
  );
  io.observe(section);
}

function hasWebGL2() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}
