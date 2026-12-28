import { loadTask, withLimit } from "../../scripts/loading";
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
 * Il mondo intero (prato, portali, stanze) si prepara subito dopo il pupo e fa parte del
 * caricamento: il preloader lo aspetta, così il pupo atterra dove c'è già tutto. Se si entra
 * prima (senza preloader, o passato il suo limite) `is-growing` tiene fermo lo scroll.
 * Senza 3D (non parte, non arriva, si rompe) i bottoni aprono i testi delle stanze.
 */
export function setupClientWorld() {
  const root = document.querySelector<HTMLElement>("[data-world]");
  const layer = root?.querySelector<HTMLElement>("[data-world-layer]");
  const ui = root?.querySelector<HTMLElement>("[data-world-ui]");
  if (!root || !layer || !ui) return;

  // le voci del menu portano alle stanze (anche prima che il mondo sia pronto)
  const asked = new URLSearchParams(location.search).get("vai");
  // Portfolio è lo studio (`studio`) e, sotto, l'elenco dei progetti (`portfolio`): dentro al
  // codice la stanza si chiama ancora "lavori"
  const toList = asked === "portfolio";
  let pending: Destination | null =
    toList || asked === "studio"
      ? "lavori"
      : isDestination(asked)
        ? asked
        : null;
  let here: Destination | null = null; // la stanza segnata nel menu
  let live = false; // il prato c'è
  let open = false; // e anche le stanze
  let flat = false; // niente mondo 3D: restano i testi
  let homing = false; // si sta tornando alla hero
  let afterHome: Destination | null = null; // scelta fatta intanto
  const showFlat = (d: Destination) => {
    window.dispatchEvent(new CustomEvent("pupo:drop"));
    openFlat(ui, d);
  };
  const go = (d: Destination) => {
    if (homing) {
      afterHome = d;
      window.dispatchEvent(new CustomEvent("world:place", { detail: d }));
    } else if (open) {
      here = d; // se il 3D si rompe per strada, si apre il testo di questa
      try {
        director?.goStraight(d);
      } catch (error) {
        console.error(error);
        giveUp();
      }
    } else {
      // ci si va appena le stanze sono pronte; intanto il menu segna già la scelta
      pending = d;
      window.dispatchEvent(new CustomEvent("world:place", { detail: d }));
      if (flat) showFlat(d);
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
  for (const b of ui.querySelectorAll("[data-world-continue]"))
    b.addEventListener("click", () => {
      if (!live) openFlat(ui, "lavori");
    });
  for (const b of ui.querySelectorAll("[data-world-back]"))
    b.addEventListener("click", () => {
      if (!live) openFlat(ui, null);
    });

  // il menu segna la stanza in cui si è
  window.addEventListener("world:place", (e) => {
    const { detail } = e as CustomEvent<Destination | null>;
    here = detail;
    for (const link of document.querySelectorAll<HTMLElement>(
      "[data-world-link]",
    ))
      if (link.dataset.worldLink === detail)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
  });

  const html = document.documentElement;
  html.classList.add("is-growing");
  const loading = loadTask("mondo", 5);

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
    loading.done();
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
  const toHero = async (from: WorldDirector, main: HTMLElement) => {
    homing = true;
    afterHome = null;
    await from.close();
    const veil = main.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_OUT,
      easing: "ease-in-out",
      fill: "forwards",
    });
    await veil.finished;
    window.dispatchEvent(new CustomEvent("pupo:home"));
    // il pupo è tornato nel suo riquadro: si riappare quando è ridisegnato
    await wait(100);
    // il nome nella navbar sta per sparire: chi usa la tastiera riparte dal titolo
    if (document.activeElement === brand)
      document
        .querySelector<HTMLElement>(".Hero__Name")
        ?.focus({ preventScroll: true });
    const shown = main.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: FADE_IN,
      easing: "ease-out",
    });
    veil.cancel();
    if (afterHome) await shown.finished;
    homing = false;
    if (afterHome) go(afterHome);
  };
  brand?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!live || !director || !page) return;
    e.preventDefault();
    if (homing) {
      // ripensamento: si resta nella hero
      afterHome = null;
      window.dispatchEvent(new CustomEvent("world:place", { detail: null }));
    } else toHero(director, page);
  });

  const scene = () => (window as unknown as { pupo?: PupoScene }).pupo;
  /** Il mondo 3D non c'è, o non c'è più: si smonta quello che era pronto e restano i bottoni
   *  normali e i testi, a partire dalla scelta in sospeso o dalla stanza in cui si era */
  const giveUp = () => {
    if (flat) return;
    flat = true;
    live = open = false;
    const was = here;
    scene()?.setDirector(null);
    director?.dispose();
    director = null;
    ui.classList.remove("is-live");
    grown();
    entered.then(() => {
      const d = pending ?? was;
      pending = null;
      if (d) showFlat(d);
    });
  };

  const start = async () => {
    const pupo = scene();
    if (!pupo) return giveUp();
    // dopo ogni attesa: se intanto si è rinunciato al 3D, quello che arriva si scarta
    try {
      const { createWorldDirector } = await withLimit(
        import("./world/WorldDirector"),
        "mondo 3D",
      );
      if (flat) return;
      loading.progress(0.15);
      director = createWorldDirector(pupo.stage, layer, ui);
      pupo.setDirector(director);
      // utile per le prove da console
      (window as unknown as { world?: typeof director }).world = director;
      await director.meadow;
      if (flat) return;
      live = true;
      loading.progress(0.5);
      await director.openPortals();
      if (flat) return;
      grown();
      await entered;
      if (flat) return;
      open = true;
      if (pending) director.goStraight(pending, toList && pending === "lavori");
      else if (reopen === "prato")
        window.dispatchEvent(
          new CustomEvent("pupo:drop", { detail: { now: true } }),
        );
      else if (reopen) director.reopen(reopen);
      pending = null;
    } catch (error) {
      // rete caduta, scheda grafica in difficoltà: restano i bottoni normali e i testi
      console.error(error);
      giveUp();
    }
  };
  window.addEventListener("pupo:ready", start, { once: true });
  // il pupo 3D non parte (o è fuori schermo): il prato non si aspetta
  window.addEventListener("pupo:skip", () => {
    if (document.querySelector(".Pupo.is-fallback")) giveUp();
    else grown();
  });
  if (document.querySelector(".Pupo.is-fallback")) giveUp();
  // rete di sicurezza: lo scroll non resta mai bloccato
  window.setTimeout(grown, 15_000);
}

function openFlat(ui: HTMLElement, d: Destination | null) {
  for (const p of ui.querySelectorAll<HTMLElement>("[data-world-panel]")) {
    // i progetti sono già a tutto schermo: la descrizione dello studio, che non c'è, non serve
    p.hidden = p.dataset.worldPanel !== d || d === "lavori";
    if (!p.hidden)
      p.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  }
  const under = ui.querySelector<HTMLElement>("[data-world-under]");
  under?.classList.toggle("is-flat", d === "ciao");
  const works = ui.querySelector<HTMLElement>("[data-works]");
  works?.classList.toggle("is-flat", d === "lavori");
  if (d === "lavori")
    works?.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  // il testo della stanza scorre insieme agli altri
  const about = ui.querySelector<HTMLElement>('[data-world-panel="ciao"]');
  if (about) under?.querySelector("[data-world-scroll]")?.prepend(about);
  const nav = ui.querySelector<HTMLElement>("[data-world-nav]");
  const back = ui.querySelector<HTMLElement>("[data-world-out]");
  if (nav) nav.hidden = !!d;
  if (back) back.hidden = !d;
  window.dispatchEvent(new CustomEvent("world:place", { detail: d }));
  if (!d) nav?.querySelector("button")?.focus();
}
