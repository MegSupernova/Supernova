/**
 * Fa comparire gli elementi `[data-reveal]` dentro `root` quando entrano nello schermo
 * (aggiunge `is-visible`; la transizione è nel CSS). Con prefers-reduced-motion
 * li mostra subito.
 */
export function revealOnScroll(root: ParentNode) {
  const items = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
  if (!items.length) return;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const el of items) el.classList.add("is-visible");
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        io.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  for (const el of items) io.observe(el);
}
