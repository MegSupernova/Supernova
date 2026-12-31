import { loadIubenda } from "../../scripts/iubenda";
import { loadTask, withLimit } from "../../scripts/loading";
import { to } from "../../scripts/paths";
import type { PupoScene } from "../Pupo/Pupo.scene";
import { createVisits } from "./visits";
import type { Destination } from "./world/config";
import type { createWorldDirector as create } from "./world/WorldDirector";

type WorldDirector = ReturnType<typeof create>;

const isDestination = (v: unknown): v is Destination =>
  v === "ciao" || v === "lavori" || v === "contatti";
/** `salotto` e `studio` sono le stanze; `ciao` e `portfolio` quello che c'è sotto, come dal menu */
const ROOMS: Record<string, Destination> = {
  salotto: "ciao",
  studio: "lavori",
  portfolio: "lavori",
};
const roomOf = (name: string): Destination | null =>
  isDestination(name) ? name : (ROOMS[name] ?? null);
const isDeep = (name: string) => name === "ciao" || name === "portfolio";

/**
 * Il mondo intero (prato, portali, stanze) si prepara subito dopo il pupo e fa parte del
 * caricamento: il preloader lo aspetta, così il prato può nascere appena si scende. Se si entra
 * prima (senza preloader, o passato il suo limite) `is-growing` tiene fermo lo scroll.
 * `is-one-screen` c'è solo col mondo in piedi: hero e prato nello stesso schermo. Senza 3D (non
 * parte, non arriva, si rompe) la pagina torna a scorrere e i bottoni aprono i testi delle stanze.
 */
export function setupClientWorld() {
  const root = document.querySelector<HTMLElement>("[data-world]");
  const layer = root?.querySelector<HTMLElement>("[data-world-layer]");
  const ui = root?.querySelector<HTMLElement>("[data-world-ui]");
  if (!root || !layer || !ui) return;
  root.classList.add("is-alive");

  // l'àncora c'è quando una voce del menu si apre in un'altra scheda
  const asked =
    new URLSearchParams(location.search).get("vai") ?? location.hash.slice(1);
  let pending: Destination | null = roomOf(asked);
  /** se si vuole subito quello che sta sotto alla stanza: il testo di ciao!, i progetti */
  let deep = isDeep(asked);
  let here: Destination | null = null;
  let live = false;
  let open = false;
  let flat = false;
  let homing = false;
  let afterHome: Destination | null = null;
  const html = document.documentElement;
  let fromHero = false;
  const visits = createVisits(root, {
    hasty: () => homing || !(open || flat),
    onMeadow: () => !homing && !fromHero,
    async onTravel({ place, below, meadow }) {
      if (place === here && !root.classList.contains("is-sliding")) return;
      if (place) return go(place, below);
      if (flat) {
        openFlat(ui, null);
        if (!meadow) window.scrollTo({ top: 0, behavior: "instant" });
      } else if (homing) afterHome = null;
      else if (!open || !director) pending = null;
      else if (meadow) director.goMeadow();
      else toHero(director);
    },
  });
  // tornando da un altro sito, o dalla pagina di un progetto, si riapre la stanza da cui si era usciti
  const [visit] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  if (visit?.type === "back_forward" && isDestination(history.state?.place)) {
    pending = history.state.place;
    deep = !!history.state.below;
  } else {
    history.replaceState(null, "");
    if (pending) visits.replaceNext();
  }
  const showFlat = (d: Destination) => {
    openFlat(ui, d);
    root.scrollIntoView();
  };
  const go = (d: Destination, below = false) => {
    fromHero = !here && !html.classList.contains("is-past-hero");
    deep = below;
    if (homing) {
      afterHome = d;
      window.dispatchEvent(new CustomEvent("world:place", { detail: d }));
    } else if (open) {
      here = d; // se il 3D si rompe per strada, si apre il testo di questa
      try {
        director?.goStraight(d, below);
      } catch (error) {
        console.error(error);
        giveUp();
      }
    } else {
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
      if (!isDestination(d)) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(d, true);
      land(link);
    });
  /** Il focus segue la scelta del menu: sul titolo di dove si arriva, non sul link lasciato indietro */
  let leaving: HTMLElement | null = null;
  const land = (link: HTMLElement | null) => {
    leaving = link;
    window.setTimeout(() => {
      if (!leaving || document.activeElement !== leaving || !here) return;
      const title = [
        "[data-world-under] [data-title]",
        "[data-works-list] h3",
        `[data-world-panel="${here}"] h3`,
      ]
        .map((what) => ui.querySelector<HTMLElement>(what))
        .find((el) => el && !el.closest("[inert], [hidden]"));
      if (!title) return;
      leaving = null;
      title.focus({ preventScroll: true });
    });
  };

  // un'àncora scritta a mano nell'indirizzo: il browser sposta la pagina, e qui torna al suo posto
  window.addEventListener("hashchange", () => {
    const name = location.hash.slice(1);
    const d = roomOf(name);
    if (!live || !name) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    history.replaceState({ place: here }, "", to("/"));
    if (d) go(d, isDeep(name));
  });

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

  window.addEventListener("world:place", (e) => {
    const { detail } = e as CustomEvent<Destination | null>;
    // il 3D che si spegne lascia la stanza, ma chi guarda no: niente voce nuova, o "avanti" si perde
    if (!(flat && director)) visits.record(detail);
    here = detail;
    fromHero = false;
    land(leaving);
    if (detail === "contatti") loadIubenda();
    for (const link of document.querySelectorAll<HTMLElement>(
      "[data-world-link]",
    ))
      if (link.dataset.worldLink === detail)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
  });

  html.classList.add("is-growing");
  const loading = loadTask("mondo", 5);

  let reopen: Destination | "prato" | null = asked === "prato" ? "prato" : null;
  if (import.meta.env.DEV) {
    const PLACE = "dev:posto";
    const stored = sessionStorage.getItem(PLACE);
    sessionStorage.removeItem(PLACE);
    if (visit?.type === "reload")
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

  const brand = document.querySelector<HTMLElement>(".Header__Brand--Home");
  let director: WorldDirector | null = null;
  const toHero = async (from: WorldDirector) => {
    homing = true;
    afterHome = null;
    if (document.activeElement === brand)
      document
        .querySelector<HTMLElement>(".Hero__Name")
        ?.focus({ preventScroll: true });
    if (!(await from.goHero())) {
      await from.close();
      window.dispatchEvent(new CustomEvent("pupo:home"));
    }
    homing = false;
    if (afterHome) go(afterHome, deep);
  };
  brand?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!live || !director) return;
    e.preventDefault();
    if (homing) {
      afterHome = null;
      window.dispatchEvent(new CustomEvent("world:place", { detail: null }));
    } else toHero(director);
  });

  const scene = () => (window as unknown as { pupo?: PupoScene }).pupo;
  const giveUp = () => {
    if (flat) return;
    flat = true;
    live = open = false;
    const was = here;
    scene()?.setDirector(null);
    director?.dispose();
    director = null;
    ui.classList.remove("is-live");
    const down = html.classList.contains("is-past-hero");
    html.classList.remove("is-one-screen");
    grown();
    entered.then(() => {
      const d = pending ?? was;
      pending = null;
      if (d) showFlat(d);
      else if (down || reopen === "prato") root.scrollIntoView();
      reopen = null;
    });
  };

  const start = async () => {
    const pupo = scene();
    if (!pupo) return giveUp();
    try {
      const { createWorldDirector, prepareProps } = await withLimit(
        import("./world/WorldDirector"),
        "mondo 3D",
      );
      if (flat) return;
      loading.progress(0.15);
      const props = await prepareProps(pupo.stage, ui);
      if (flat) return;
      director = createWorldDirector(pupo.stage, layer, ui, props);
      html.classList.add("is-one-screen");
      pupo.setDirector(director);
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
      if (pending) director.goStraight(pending, deep, true);
      else if (reopen === "prato")
        window.dispatchEvent(
          new CustomEvent("pupo:drop", { detail: { now: true } }),
        );
      else if (reopen) director.reopen(reopen);
      pending = reopen = null;
    } catch (error) {
      console.error(error);
      giveUp();
    }
  };
  window.addEventListener("pupo:ready", start, { once: true });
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
  const about = ui.querySelector<HTMLElement>('[data-world-panel="ciao"]');
  if (about) under?.querySelector("[data-world-scroll]")?.prepend(about);
  const nav = ui.querySelector<HTMLElement>("[data-world-nav]");
  const back = ui.querySelector<HTMLElement>("[data-world-out]");
  if (nav) nav.hidden = !!d;
  if (back) back.hidden = !d;
  window.dispatchEvent(new CustomEvent("world:place", { detail: d }));
  if (!d) nav?.querySelector("button")?.focus();
}
