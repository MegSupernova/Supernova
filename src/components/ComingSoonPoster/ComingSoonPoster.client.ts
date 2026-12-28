let frame: Promise<HTMLCanvasElement | null> | undefined;

async function renderPoster(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>("canvas");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  frame ??= import("./PosterFrame").then(({ createPosterFrame }) =>
    createPosterFrame(),
  );
  const image = await frame;
  if (!image || !root.isConnected) return;
  canvas.width = image.width;
  canvas.height = image.height;
  context.drawImage(image, 0, 0);
  root.classList.add("is-rendered");
}

export function setupComingSoonPosters() {
  const posters = document.querySelectorAll<HTMLElement>(".ComingSoonPoster");
  if (!posters.length || !("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (entry.target instanceof HTMLElement) {
        // Senza WebGL resta visibile il disegno di riserva.
        void renderPoster(entry.target).catch(() => {});
      }
    }
  });
  for (const poster of posters) observer.observe(poster);
  window.addEventListener("pagehide", () => observer.disconnect(), {
    once: true,
  });
}
