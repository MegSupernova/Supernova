import { loadTask, withLimit } from "../../scripts/loading";
import { createPupoFall } from "./Pupo.fall";

const CONTEXT_LIMIT = 5000;

export function setupClientPupo() {
  const root = document.querySelector<HTMLElement>(".Pupo");
  const canvas = root?.querySelector<HTMLCanvasElement>(".Pupo__Canvas");
  if (!root || !canvas) return;
  // arrivato oltre il limite: al suo posto ci sono già il disegno e i testi
  if (root.classList.contains("is-fallback")) return;

  const stage = root.closest<HTMLElement>("[data-pupo-stage]");
  const fall = stage ? createPupoFall(stage) : null;
  (window as unknown as { pupoFall?: typeof fall }).pupoFall = fall;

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

function hasWebGL2() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}
