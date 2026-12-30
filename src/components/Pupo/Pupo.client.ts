import { loadTask, withLimit } from "../../scripts/loading";
import { createPupoEntrance } from "./Pupo.entrance";
import { createPupoFall } from "./Pupo.fall";
import { canDraw3D } from "./Pupo.graphics";
import Probe from "./Pupo.probe?worker&inline";

const CONTEXT_LIMIT = 5000;

export async function setupClientPupo() {
  const root = document.querySelector<HTMLElement>(".Pupo");
  const canvas = root?.querySelector<HTMLCanvasElement>(".Pupo__Canvas");
  if (!root || !canvas) return;
  // arrivato oltre il limite: al suo posto ci sono già il disegno e i testi
  if (root.classList.contains("is-fallback")) return;

  const stage = root.closest<HTMLElement>("[data-pupo-stage]");
  const fall = stage
    ? "pupoEntrance" in stage.dataset
      ? createPupoEntrance(stage)
      : createPupoFall(stage)
    : null;
  (window as unknown as { pupoFall?: typeof fall }).pupoFall = fall;

  const loading = loadTask("pupo", 5);

  const fallback = () => {
    root.classList.add("is-fallback");
    loading.done();
    window.dispatchEvent(new CustomEvent("pupo:skip"));
  };
  if (!(await askGraphics())) {
    fallback();
    return;
  }
  if (root.classList.contains("is-fallback")) return;

  const io = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting) {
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
        const scene = await createPupoScene(canvas, root, fall);
        let gone = false;
        whenContextIsGone(canvas, () => {
          gone = true;
          root.classList.remove("is-ready");
          fallback();
          scene.dispose();
        });
        loading.progress(0.8);
        scene.firstFrame.then(() =>
          requestAnimationFrame(() => {
            if (gone) return;
            root.classList.add("is-ready");
            loading.done();
            window.dispatchEvent(new CustomEvent("pupo:ready"));
          }),
        );
        (window as unknown as { pupo?: typeof scene }).pupo = scene;
      } catch (error) {
        console.error(error);
        fallback();
      }
    },
    { rootMargin: "300px 0px" },
  );
  io.observe(root);
}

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

/** Quanto si aspetta la risposta sulla scheda grafica (ms) prima di provare comunque */
const PROBE_LIMIT = 6000;

/** La domanda si fa in un worker: dove la scheda grafica non c'è, la risposta costa secondi, e
 *  sulla pagina la bloccherebbe. Dove il worker non può (browser più vecchi), si chiede qui. */
function askGraphics() {
  if (typeof OffscreenCanvas === "undefined")
    return Promise.resolve(canDraw3D(document.createElement("canvas")));
  return new Promise<boolean>((resolve) => {
    const probe = new Probe();
    const timer = window.setTimeout(() => end(true), PROBE_LIMIT);
    const end = (yes: boolean) => {
      window.clearTimeout(timer);
      probe.terminate();
      resolve(yes);
    };
    probe.onmessage = ({ data }: MessageEvent<boolean | null>) =>
      end(data ?? canDraw3D(document.createElement("canvas")));
    probe.onerror = () => end(canDraw3D(document.createElement("canvas")));
  });
}
