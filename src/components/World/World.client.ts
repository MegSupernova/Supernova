import type { PupoScene } from "../Pupo/Pupo.scene";
import type { Destination } from "./world/config";
import type { createWorldDirector as create } from "./world/WorldDirector";

type WorldDirector = ReturnType<typeof create>;

const FADE_OUT = 550; // ms: la dissolvenza verso la hero
const FADE_IN = 700;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const isDestination = (v: unknown): v is Destination =>
  v === "ciao" || v === "lavori" || v === "contatti";

/**
 * Si parte sempre dalla hero, quindi il preloader non aspetta il prato: si prepara subito dopo
 * il pupo, dietro al preloader. Se non è ancora pronto quando si entra, `is-growing` tiene
 * fermo lo scroll (il pupo deve cadere sul prato, non nel vuoto).
 * Portali e stanze si costruiscono dopo l'ingresso.
 * Senza 3D i bottoni aprono i testi delle stanze.
 */
export function setupClientWorld() {
  const root = document.querySelector<HTMLElement>("[data-world]");
  const layer = root?.querySelector<HTMLElement>("[data-world-layer]");
  const ui = root?.querySelector<HTMLElement>("[data-world-ui]");
  if (!root || !layer || !ui) return;

  // le voci del menu portano alle stanze (anche prima che il mondo sia pronto)
  let pending: Destination | null = null;
  let live = false;
  const go = (d: Destination) => {
    if (live) window.dispatchEvent(new CustomEvent("world:go", { detail: d }));
    else {
      pending = d;
      const drop = () => window.dispatchEvent(new CustomEvent("pupo:drop"));
      if (html.classList.contains("is-growing"))
        window.addEventListener("world:grown", drop, { once: true });
      else drop();
      if (document.querySelector(".Pupo.is-fallback")) openFlat(ui, d);
    }
  };
  for (const link of document.querySelectorAll<HTMLElement>(
    "[data-world-link]",
  ))
    link.addEventListener("click", (e) => {
      const d = link.dataset.worldLink;
      if (!isDestination(d) || link instanceof HTMLAnchorElement) return;
      e.preventDefault();
      go(d);
    });

  // senza 3D: la scelta mostra il testo della stanza
  for (const b of ui.querySelectorAll<HTMLElement>("[data-world-go]"))
    b.addEventListener("click", () => {
      const d = b.dataset.worldGo;
      if (!live && isDestination(d)) openFlat(ui, d);
    });
  for (const b of ui.querySelectorAll("[data-world-back]"))
    b.addEventListener("click", () => {
      if (!live) openFlat(ui, null);
    });

  // il menu segna la stanza in cui si è
  window.addEventListener("world:place", (e) => {
    const { detail } = e as CustomEvent<Destination | null>;
    for (const link of document.querySelectorAll<HTMLElement>(
      "[data-world-link]",
    ))
      if (link.dataset.worldLink === detail)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
  });

  const html = document.documentElement;
  html.classList.add("is-growing");

  // solo in sviluppo: ricaricando si resta dove si era (una stanza o il prato), senza caduta né
  // viaggio. Vale solo per la ricarica: arrivando da un link c'è la hero
  let reopen: Destination | "prato" | null = null;
  if (import.meta.env.DEV) {
    const PLACE = "dev:posto";
    const stored = sessionStorage.getItem(PLACE);
    sessionStorage.removeItem(PLACE);
    const [entry] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    if (entry?.type === "reload" && !html.classList.contains("is-preloading"))
      reopen = isDestination(stored) || stored === "prato" ? stored : null;

    let room: Destination | null = null;
    window.addEventListener("world:place", (e) => {
      room = (e as CustomEvent<Destination | null>).detail;
    });
    window.addEventListener("pagehide", () => {
      const place =
        room ?? (html.classList.contains("is-past-hero") ? "prato" : null);
      if (place) sessionStorage.setItem(PLACE, place);
    });
  }
  const grown = () => {
    if (!html.classList.contains("is-growing")) return;
    html.classList.remove("is-growing");
    window.dispatchEvent(new CustomEvent("world:grown"));
  };
  const entered = new Promise<void>((resolve) => {
    if (!html.classList.contains("is-preloading")) resolve();
    window.addEventListener("site:enter", () => resolve(), { once: true });
  });

  // il nome nella navbar: si torna alla hero senza ricaricare. Prima si chiude il pannello,
  // poi la pagina sfuma e riappare in cima. Senza 3D resta un link normale
  const page = document.querySelector<HTMLElement>("main");
  const brand = document.querySelector<HTMLElement>(".Header__Brand--Home");
  let director: WorldDirector | null = null;
  let homing = false;
  const toHero = async (from: WorldDirector, main: HTMLElement) => {
    homing = true;
    await from.close();
    const veil = main.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_OUT,
      easing: "ease-in-out",
      fill: "forwards",
    });
    await veil.finished;
    window.dispatchEvent(new CustomEvent("pupo:home"));
    // il pupo torna nel suo riquadro al prossimo disegno: si riappare solo dopo
    for (let i = 0; i < 40 && from.active; i++) await wait(25);
    await wait(50);
    // il nome nella navbar sta per sparire: chi usa la tastiera riparte dal titolo
    if (document.activeElement === brand)
      document
        .querySelector<HTMLElement>(".Hero__Name")
        ?.focus({ preventScroll: true });
    main.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: FADE_IN,
      easing: "ease-out",
    });
    veil.cancel();
    homing = false;
  };
  brand?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!live || !director || !page) return;
    e.preventDefault();
    if (!homing) toHero(director, page);
  });

  const start = async () => {
    const pupo = (window as unknown as { pupo?: PupoScene }).pupo;
    if (!pupo) return grown();
    try {
      const { createWorldDirector } = await import("./world/WorldDirector");
      director = createWorldDirector(pupo.stage, layer, ui);
      pupo.setDirector(director);
      // utile per le prove da console
      (window as unknown as { world?: typeof director }).world = director;
      await director.meadow;
      live = true;
      grown();
      await entered;
      // l'apertura del preloader e l'ingresso del pupo non vanno disturbati
      if (!reopen) await new Promise((r) => setTimeout(r, 900));
      await director.openPortals();
      const asked = new URLSearchParams(location.search).get("vai");
      const first = pending ?? (isDestination(asked) ? asked : null);
      if (first) director.go(first);
      else if (reopen === "prato")
        window.dispatchEvent(
          new CustomEvent("pupo:drop", { detail: { now: true } }),
        );
      else if (reopen) director.reopen(reopen);
    } catch (error) {
      console.error(error); // restano i bottoni normali
    } finally {
      grown();
    }
  };
  window.addEventListener("pupo:ready", start, { once: true });
  // il pupo 3D non parte (o è fuori schermo): il prato non si aspetta
  window.addEventListener("pupo:skip", grown);
  if (document.querySelector(".Pupo.is-fallback")) grown();
  // rete di sicurezza: lo scroll non resta mai bloccato
  window.setTimeout(grown, 15_000);
}

function openFlat(ui: HTMLElement, d: Destination | null) {
  for (const p of ui.querySelectorAll<HTMLElement>("[data-world-panel]")) {
    p.hidden = p.dataset.worldPanel !== d;
    if (!p.hidden)
      p.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  }
  const nav = ui.querySelector<HTMLElement>("[data-world-nav]");
  const back = ui.querySelector<HTMLElement>("[data-world-out]");
  if (nav) nav.hidden = !!d;
  if (back) back.hidden = !d || d === "contatti";
  window.dispatchEvent(new CustomEvent("world:place", { detail: d }));
  if (!d) nav?.querySelector("button")?.focus();
}
