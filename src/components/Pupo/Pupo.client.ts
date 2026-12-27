import { loadTask, withLimit } from "../../scripts/loading";
import { createPupoFall } from "./Pupo.fall";

/** Contesto WebGL perso: di solito torna subito, oltre questo tempo (ms) non lo si aspetta più */
const CONTEXT_LIMIT = 5000;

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

  // dentro lo Stage il pupo cade nella sezione sotto (anche col disegno piatto di riserva)
  const stage = root.closest<HTMLElement>("[data-pupo-stage]");
  const fall = stage ? createPupoFall(stage) : null;
  // utile per provare la caduta da console
  (window as unknown as { pupoFall?: typeof fall }).pupoFall = fall;

  // il pupo fa parte della prima schermata: il preloader aspetta il suo primo frame
  // (three.js scaricato, scena creata, shader compilati e disegnati)
  const loading = loadTask("pupo", 5);

  const fallback = () => {
    root.classList.add("is-fallback");
    loading.done();
    window.dispatchEvent(new CustomEvent("pupo:skip"));
  };
  if (!hasWebGL2()) {
    fallback();
    return;
  }

  const io = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting) {
        // fuori dalla prima schermata: non si aspetta
        loading.done();
        window.dispatchEvent(new CustomEvent("pupo:skip"));
        return;
      }
      io.disconnect();
      loading.progress(0.1);
      try {
        const { createPupoScene } = await withLimit(
          import("./Pupo.scene"),
          "pupo 3D",
        );
        loading.progress(0.6);
        const scene = createPupoScene(canvas, root, fall);
        let gone = false;
        whenContextIsGone(canvas, () => {
          gone = true;
          root.classList.remove("is-ready");
          fallback(); // il mondo si smonta qui, prima della scena che lo ospita
          scene.dispose();
        });
        loading.progress(0.8);
        // primo frame disegnato (shader compilati in parallelo), poi il 3D compare
        scene.firstFrame.then(() =>
          requestAnimationFrame(() => {
            if (gone) return;
            root.classList.add("is-ready");
            loading.done();
            // il prato (World) si costruisce da qui in poi
            window.dispatchEvent(new CustomEvent("pupo:ready"));
          }),
        );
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

/** Il contesto è perso e non torna. A scheda nascosta il browser può restituirlo solo quando la
 *  si riapre: il tempo si conta da lì */
function whenContextIsGone(canvas: HTMLCanvasElement, then: () => void) {
  const abort = new AbortController();
  const { signal } = abort;
  let timer = 0;
  const wait = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (document.hidden) return;
      abort.abort();
      then();
    }, CONTEXT_LIMIT);
  };
  let lost = false;
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      lost = true;
      wait();
    },
    { signal },
  );
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      lost = false;
      window.clearTimeout(timer);
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (lost && !document.hidden) wait();
    },
    { signal },
  );
}

function hasWebGL2() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}
