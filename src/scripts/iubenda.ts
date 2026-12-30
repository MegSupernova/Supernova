let asked = false;

/**
 * Lo script di iubenda apre le policy in una finestra sopra al sito. Si scarica arrivando ai
 * contatti, dove stanno i link: prima non serve. Se non arriva, i link portano alla pagina su iubenda.
 */
export function loadIubenda() {
  if (asked) return;
  asked = true;
  guardWindow();
  const script = document.createElement("script");
  script.src = "https://cdn.iubenda.com/iubenda.js";
  script.async = true;
  document.head.append(script);
}

/** La finestra è di iubenda e il sito non la conosce: finché è aperta, tasti, rotella e dita non
 *  devono muovere le stanze lì sotto, e il focus resta dentro */
function guardWindow() {
  let opener: HTMLElement | null = null;
  let open: { abort: AbortController; shut: HTMLElement[] } | null = null;

  document.addEventListener(
    "click",
    (e) => {
      const link = (e.target as Element).closest<HTMLElement>(".iubenda-embed");
      if (link) opener = link;
    },
    { capture: true },
  );

  const start = (box: HTMLElement) => {
    const name = opener?.title || "Privacy Policy";
    const close = box.querySelector<HTMLElement>("button");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", name);
    close?.setAttribute("aria-label", "Chiudi");
    box.querySelector("iframe")?.setAttribute("title", name);

    const shut = [...document.body.children].filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && !el.id.startsWith("iubenda") && !el.inert,
    );
    for (const el of shut) el.inert = true;

    const abort = new AbortController();
    const options = { capture: true, signal: abort.signal };
    for (const type of ["wheel", "touchstart", "touchmove"])
      window.addEventListener(type, (e) => e.stopPropagation(), options);
    window.addEventListener(
      "keydown",
      (e) => {
        e.stopPropagation();
        if (e.key === "Escape") close?.click();
      },
      options,
    );
    open = { abort, shut };
  };
  const end = () => {
    open?.abort.abort();
    for (const el of open?.shut ?? []) el.inert = false;
    open = null;
    opener?.focus({ preventScroll: true });
  };

  new MutationObserver(() => {
    const box = document.getElementById("iubenda-pp");
    if (box && !open) start(box);
    else if (!box && open) end();
  }).observe(document.body, { childList: true });
}
