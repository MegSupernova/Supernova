import type { Push } from "./CharacterController";
import { DESTINATIONS, type Destination } from "./config";
import { createContactPanel } from "./contact/panel";

/*
 * Scelta della porta: bottoni HTML veri, appoggiati sulle aperture 3D.
 * Le frecce, tenute premute, portano il pupo lungo le strade fin dentro la porta. Chi non
 * può tenerle premute ha la stessa cosa in un colpo solo: TAB sceglie la porta (il focus),
 * INVIO e SPAZIO la confermano, e ci sono le voci del menu.
 * Con il movimento ridotto le frecce spostano solo il focus tra le porte.
 */

const KEYS: Record<string, Destination | null> = {
  ArrowLeft: "ciao",
  ArrowUp: "lavori",
  ArrowRight: "contatti",
  ArrowDown: null, // indietro
};
const SCROLL_KEYS = new Set([
  " ",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "ArrowUp",
  "ArrowDown",
]);

export function createPortalNavigation(
  ui: HTMLElement,
  events: {
    onSelect: (d: Destination | null) => void;
    onConfirm: (d: Destination) => void;
    onBack: () => void;
    /** le frecce valgono solo quando i portali sono in scena */
    canChoose: () => boolean;
    /** le frecce guidano il pupo (altrimenti spostano la scelta) */
    canDrive: () => boolean;
    /** è per strada, portato dalle frecce */
    isDriving: () => boolean;
    /** in viaggio o in una stanza: la pagina non scorre */
    isAway: () => boolean;
  },
) {
  const nav = ui.querySelector<HTMLElement>("[data-world-nav]");
  // "Torna sul prato": in Contatti sta dentro il pannello, altrove nell'angolo
  const backs = ui.querySelectorAll<HTMLElement>("[data-world-back]");
  const out = ui.querySelector<HTMLElement>("[data-world-out]");
  const status = ui.querySelector<HTMLElement>("[data-world-status]");
  const buttons = {} as Record<Destination, HTMLButtonElement>;
  const panels = {} as Record<Destination, HTMLElement>;
  for (const d of DESTINATIONS) {
    buttons[d] = ui.querySelector(
      `[data-world-go="${d}"]`,
    ) as HTMLButtonElement;
    panels[d] = ui.querySelector(`[data-world-panel="${d}"]`) as HTMLElement;
  }

  const contact = createContactPanel(panels.contatti);
  /** Dove si è: lo ascolta il menu (World.client.ts) */
  const tell = (d: Destination | null) =>
    window.dispatchEvent(new CustomEvent("world:place", { detail: d }));

  let focused: Destination | null = null;
  let hovered: Destination | null = null;
  let selected: Destination | null = null;
  const refresh = () => {
    // il mouse ha la precedenza; tolto, resta la scelta fatta da tastiera
    const next = hovered ?? focused;
    if (next === selected) return;
    selected = next;
    for (const d of DESTINATIONS)
      buttons[d].classList.toggle("is-selected", d === selected);
    events.onSelect(selected);
  };

  // frecce premute, l'ultima comanda
  const held: string[] = [];
  const letGo = (key?: string) => {
    if (!key) held.length = 0;
    else if (held.includes(key)) held.splice(held.indexOf(key), 1);
  };

  const abort = new AbortController();
  const { signal } = abort;
  for (const d of DESTINATIONS) {
    const b = buttons[d];
    b.addEventListener("click", () => events.onConfirm(d), { signal });
    b.addEventListener(
      "focus",
      () => {
        focused = d;
        refresh();
      },
      { signal },
    );
    b.addEventListener(
      "blur",
      () => {
        if (focused === d) focused = null;
        refresh();
      },
      { signal },
    );
    b.addEventListener(
      "pointerenter",
      (e) => {
        if (e.pointerType === "mouse") api.hover(d);
      },
      { signal },
    );
    b.addEventListener("pointerleave", () => api.hover(null), { signal });
  }
  for (const b of backs)
    b.addEventListener("click", () => events.onBack(), { signal });

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement;
      if (target.closest?.("input, textarea, select, [contenteditable]"))
        return;
      if (events.isAway()) {
        // in una stanza la freccia giù fa uscire
        if (e.key === "Escape" || (e.key === "ArrowDown" && !e.repeat)) {
          e.preventDefault();
          events.onBack();
        } else if (
          SCROLL_KEYS.has(e.key) &&
          !(e.key === " " && target.closest?.("button, a"))
        )
          e.preventDefault();
        return;
      }
      if (e.key === "Escape" && events.isDriving()) {
        e.preventDefault();
        letGo();
        events.onBack();
        return;
      }
      if (e.shiftKey || !(e.key in KEYS) || !events.canChoose()) return;
      const d = KEYS[e.key];
      if (events.canDrive()) {
        // giù, dal centro del prato: resta un normale scorrimento
        if (!d && !events.isDriving()) return;
        e.preventDefault();
        if (!held.includes(e.key)) held.push(e.key);
        return;
      }
      // freccia giù senza una scelta attiva: resta un normale scorrimento
      if (!d && !selected) return;
      e.preventDefault();
      hovered = null;
      if (d) buttons[d].focus({ preventScroll: true });
      else if (focused) buttons[focused].blur();
      refresh();
    },
    { signal },
  );

  window.addEventListener("keyup", (e) => letGo(e.key), { signal });
  // la finestra perde il focus: il tasto rilasciato altrove non si saprebbe
  window.addEventListener("blur", () => letGo(), { signal });
  document.addEventListener("visibilitychange", () => letGo(), { signal });

  const api = {
    buttons,
    /** dove spingono le frecce adesso */
    get push(): Push {
      const key = held[held.length - 1];
      return key ? (KEYS[key] ?? "back") : null;
    },
    get selected() {
      return selected;
    },
    hover(d: Destination | null) {
      if (hovered === d) return;
      hovered = d;
      refresh();
    },
    clear() {
      hovered = focused = null;
      refresh();
    },
    /** In viaggio verso una stanza: spariscono i bottoni, il focus va al titolo della stanza
     *  (sempre, se ci si è arrivati con le frecce) */
    enter(d: Destination, byKeys = false) {
      ui.dataset.place = d;
      tell(d);
      const hadFocus = nav?.contains(document.activeElement) ?? false;
      for (const other of DESTINATIONS) panels[other].hidden = other !== d;
      if (out) out.hidden = d === "contatti";
      if (hadFocus || byKeys)
        panels[d]
          .querySelector<HTMLElement>("h3")
          ?.focus({ preventScroll: true });
      if (nav) nav.hidden = true;
      hovered = focused = null;
      refresh();
    },
    arrived(d: Destination) {
      if (ui.classList.contains("is-arrived")) return;
      ui.classList.add("is-arrived");
      if (d === "contatti") contact.open();
      if (status)
        status.textContent = `Sei nella stanza ${buttons[d].dataset.label}. Esc per tornare sul prato.`;
    },
    /** Si riparte: il pannello esce subito, senza aspettare il ritorno sul prato.
     *  La promessa si compie quando è chiuso */
    async depart() {
      tell(null);
      if (!ui.classList.contains("is-arrived")) return;
      // link e bottone del pannello stanno per sparire: il focus passa al suo titolo
      const panel = document.activeElement?.closest("[data-world-panel]");
      panel?.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
      ui.classList.remove("is-arrived");
      if (ui.dataset.place !== "contatti") return;
      // testi e bottone restano finché lo sfondo si richiude su di loro
      ui.classList.add("is-closing");
      await contact.close();
      ui.classList.remove("is-closing");
    },
    /** Di nuovo sul prato: il focus torna alla porta da cui si è usciti */
    leave(d: Destination | null) {
      api.depart();
      contact.reset();
      delete ui.dataset.place;
      const hadFocus =
        !!document.activeElement &&
        document.activeElement !== document.body &&
        ui.contains(document.activeElement);
      if (nav) nav.hidden = false;
      if (d && hadFocus) buttons[d].focus({ preventScroll: true });
      if (out) out.hidden = true;
      for (const other of DESTINATIONS) panels[other].hidden = true;
      if (status) status.textContent = d ? "Sei di nuovo sul prato." : "";
    },
    dispose: () => abort.abort(),
  };
  return api;
}
