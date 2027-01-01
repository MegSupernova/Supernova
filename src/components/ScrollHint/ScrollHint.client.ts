const IDLE = 2000;
/** Quanto vicino deve arrivare il mouse perché il pavimento si sollevi, in rem */
const NEAR = 2;

export function setupClientScrollHint() {
  const hint = document.querySelector<HTMLElement>(".ScrollHint");
  if (!hint) return;

  // Il clic fa quello che fa "pagina giù": ogni posto del sito la sa già ascoltare
  hint.addEventListener("click", () => {
    if (document.documentElement.classList.contains("is-one-screen"))
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "PageDown",
          bubbles: true,
          cancelable: true,
        }),
      );
    else window.scrollBy({ top: window.innerHeight });
  });

  // fermi da un po' resta solo la freccia
  let timer = 0;
  const wake = () => {
    hint.classList.remove("is-idle");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      // col mouse sopra la scritta serve ancora
      if (hint.matches(":hover")) wake();
      else hint.classList.add("is-idle");
    }, IDLE);
  };
  // da telefono accanto al bottone del motion esce la sua scritta: toccandolo questa resta chiusa
  const phone = window.matchMedia("(width < 768px)");
  const onMotion = (e: Event) =>
    phone.matches &&
    e.target instanceof Element &&
    !!e.target.closest(".MotionToggle");
  for (const name of ["pointermove", "pointerdown", "wheel", "keydown"])
    window.addEventListener(
      name,
      (e) => {
        if (!onMotion(e)) wake();
      },
      { passive: true },
    );
  window.addEventListener("motion:change", () => {
    if (phone.matches) hint.classList.add("is-idle");
  });
  if (document.documentElement.classList.contains("is-preloading"))
    window.addEventListener("site:enter", wake, { once: true });
  else wake();

  // dove c'è un pavimento da sollevare lo decide il CSS; col dito non c'è un avvicinarsi
  let rem = 16;
  const measure = () => {
    rem = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
  };
  measure();
  window.addEventListener("resize", measure);
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const { left, right, top } = hint.getBoundingClientRect();
      const near = NEAR * rem;
      hint.classList.toggle(
        "is-near",
        e.clientX > left - near &&
          e.clientX < right + near &&
          e.clientY > top - near,
      );
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () =>
    hint.classList.remove("is-near"),
  );

  // arrivati in un'altra schermata la scritta si rilegge, anche se il viaggio è stato lungo
  const places = document.querySelectorAll("[data-world], [data-world-ui]");
  const where = () => [...places].map((e) => e.className).join();
  let was = where();
  const watch = new MutationObserver(() => {
    const now = where();
    if (now !== was) wake();
    was = now;
  });
  for (const el of places)
    watch.observe(el, { attributes: true, attributeFilter: ["class"] });
}
