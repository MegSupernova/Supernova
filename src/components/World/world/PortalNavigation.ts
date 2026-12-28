import type { Push } from "./CharacterController";
import { DESTINATIONS, type Destination } from "./config";
import { createContactPanel } from "./contact/panel";
import { ARROWS, type ArrowKey } from "./KeyPad";

/*
 * Scelta della porta: bottoni HTML veri, appoggiati sulle aperture 3D.
 * Una freccia manda il pupo alla sua porta; tenuta premuta lo guida lungo la strada.
 * In alternativa TAB sceglie la porta (il focus),
 * INVIO e SPAZIO la confermano, e ci sono le voci del menu.
 * Con il movimento ridotto le frecce spostano solo il focus tra le porte.
 */

const KEYS: Record<string, Destination | null> = {
  ArrowLeft: "ciao",
  ArrowUp: "lavori",
  ArrowRight: "contatti",
  ArrowDown: null, // indietro
};
const TAP = 400; // ms: più corto è un clic, il pupo va da solo; più lungo lo si guida
const SCROLL_KEYS = new Set([
  " ",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "ArrowUp",
  "ArrowDown",
]);

/** La stanza che viene dopo scorrendo. Da ciao! prima si passa sotto casa, dallo studio ai progetti */
export const AFTER: Record<Destination, Destination> = {
  ciao: "lavori",
  lavori: "contatti",
  contatti: "ciao",
};
/** Risalendo in una stanza in cui non si è arrivati scorrendo. Da ciao! si torna sul prato */
export const BEFORE: Partial<Record<Destination, Destination>> = {
  lavori: "ciao",
  contatti: "lavori",
};

export function createPortalNavigation(
  ui: HTMLElement,
  events: {
    onSelect: (d: Destination | null) => void;
    /** è cambiato qualcosa sulle frecce 3D: si ridisegna */
    onKeys: () => void;
    onConfirm: (d: Destination) => void;
    onBack: () => void;
    /** in una stanza: avanti (giù) o indietro (su), dai tasti o da "vai avanti" */
    onStep: (down: boolean, how: { repeat: boolean; page: boolean }) => void;
    /** Home e Fine: ai bordi del testo che si sta leggendo */
    onEdge: (end: boolean) => void;
    /** le frecce valgono solo quando i portali sono in scena */
    canChoose: () => boolean;
    /** le frecce guidano il pupo (altrimenti spostano la scelta) */
    canDrive: () => boolean;
    /** sul prato, ma i portali stanno ancora arrivando */
    isWaiting: () => boolean;
    /** è per strada, portato dalle frecce */
    isDriving: () => boolean;
    /** in viaggio o in una stanza: la pagina non scorre */
    isAway: () => boolean;
  },
) {
  const nav = ui.querySelector<HTMLElement>("[data-world-nav]");
  const backs = ui.querySelectorAll<HTMLElement>("[data-world-back]");
  const next = ui.querySelector<HTMLElement>("[data-world-next]");
  const nexts = ui.querySelectorAll<HTMLElement>("[data-world-continue]");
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
  let pressedAt = 0;
  const letGo = (key?: string) => {
    if (!key) held.length = 0;
    else if (held.includes(key)) held.splice(held.indexOf(key), 1);
  };

  const abort = new AbortController();
  const { signal } = abort;

  // le frecce sul prato: tenute premute come quelle della tastiera; un clic fa tutta la strada
  const pads = ui.querySelector<HTMLElement>("[data-world-keys]");
  let touched: ArrowKey | null = null; // premuta col mouse o col dito
  let over: ArrowKey | null = null;
  const lift = () => {
    if (touched) letGo(touched);
    touched = null;
    events.onKeys();
  };
  for (const key of ARROWS) {
    const b = pads?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!b) continue;
    const d = KEYS[key];
    let since = 0;
    b.addEventListener("mousedown", (e) => e.preventDefault(), { signal }); // niente focus
    b.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    b.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button) return;
        since = performance.now();
        touched = key;
        if (events.canChoose() && events.canDrive()) held.push(key);
        events.onKeys();
      },
      { signal },
    );
    b.addEventListener("pointerup", lift, { signal });
    b.addEventListener("pointercancel", lift, { signal });
    b.addEventListener(
      "pointerenter",
      (e) => {
        if (e.pointerType === "mouse") over = key;
        events.onKeys();
      },
      { signal },
    );
    b.addEventListener(
      "pointerleave",
      () => {
        over = null;
        lift();
      },
      { signal },
    );
    b.addEventListener(
      "click",
      () => {
        if (performance.now() - since > TAP) return;
        if (d) events.onConfirm(d);
      },
      { signal },
    );
  }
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
  for (const b of nexts)
    b.addEventListener(
      "click",
      () => events.onStep(true, { repeat: false, page: true }),
      { signal },
    );

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement;
      if (target.closest?.("input, textarea, select, [contenteditable]"))
        return;
      if (events.isAway()) {
        if (e.key === "Escape") {
          e.preventDefault();
          events.onBack();
        } else if (
          SCROLL_KEYS.has(e.key) &&
          !(e.key === " " && target.closest?.("button, a"))
        ) {
          // i tasti che scorrono fanno quello che fa la rotella
          e.preventDefault();
          const down =
            e.key === "ArrowDown" ||
            e.key === "PageDown" ||
            (e.key === " " && !e.shiftKey);
          if (e.key === "Home" || e.key === "End")
            events.onEdge(e.key === "End");
          else
            events.onStep(down, {
              repeat: e.repeat,
              page: !e.key.startsWith("Arrow"),
            });
        }
        return;
      }
      if (e.key === "Escape" && events.isDriving()) {
        e.preventDefault();
        letGo();
        events.onBack();
        return;
      }
      if (e.shiftKey || !(e.key in KEYS)) return;
      const d = KEYS[e.key];
      if (!events.canChoose()) {
        // porte non ancora arrivate: ci andrà appena pronte (e su non riporta alla hero)
        if (!d || !events.canDrive() || !events.isWaiting()) return;
        e.preventDefault();
        if (!e.repeat) events.onConfirm(d);
        return;
      }
      if (events.canDrive()) {
        // giù, dal centro del prato: resta un normale scorrimento
        if (!d && !events.isDriving()) return;
        e.preventDefault();
        if (held.includes(e.key) || e.repeat) return;
        held.push(e.key);
        pressedAt = performance.now();
        // la porta scelta col TAB (o col mouse) lascia il posto a quella della freccia
        hovered = null;
        if (d && nav?.contains(document.activeElement))
          buttons[d].focus({ preventScroll: true });
        refresh();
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

  window.addEventListener(
    "keyup",
    (e) => {
      const d = held.includes(e.key) ? KEYS[e.key] : null;
      letGo(e.key);
      // un colpo solo: ci va da solo, come col clic
      if (d && performance.now() - pressedAt < TAP && !events.isAway())
        events.onConfirm(d);
    },
    { signal },
  );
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
    /** le frecce 3D: giù se premute, dal mouse, dal dito o dalla tastiera */
    pressed: (key: ArrowKey) => touched === key || held.includes(key),
    get over() {
      return over;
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
      over = null;
      lift(); // i bottoni spariscono: il dito che si alza non si saprebbe
      const hadFocus = nav?.contains(document.activeElement) ?? false;
      for (const other of DESTINATIONS) panels[other].hidden = other !== d;
      if (next) next.hidden = false;
      if (hadFocus || byKeys)
        panels[d]
          .querySelector<HTMLElement>("h3")
          ?.focus({ preventScroll: true });
      if (nav) nav.hidden = true;
      hovered = focused = null;
      refresh();
    },
    arrived(d: Destination, quick = false) {
      ui.classList.add("is-inside");
      if (ui.classList.contains("is-arrived")) return;
      ui.classList.add("is-arrived");
      if (d === "contatti") contact.open(quick);
      if (status)
        status.textContent = `Sei nella stanza ${buttons[d].dataset.label}. Freccia giù per continuare, su per tornare indietro, Esc per tornare sul prato.`;
    },
    /** Da una stanza a quella sotto. Il pannello lasciato resta in vista finché scorre via */
    slide(d: Destination) {
      const from = ui.dataset.place as Destination | undefined;
      // (la stessa stanza: ci stava uscendo e ci ha ripensato)
      const old = from === "contatti" && from !== d ? panels[from] : null;
      const hadFocus = ui.contains(document.activeElement);
      api.enter(d, hadFocus);
      if (old) {
        old.hidden = false;
        old.inert = true;
      }
      if (from !== "contatti") ui.classList.remove("is-arrived");
      return {
        panel: old,
        /** `arrived` va chiamato subito dopo */
        done() {
          if (old) {
            old.inert = false;
            old.hidden = true;
            if (from === "contatti") contact.reset();
          }
          ui.classList.remove("is-arrived");
        },
      };
    },
    /** Si riparte: il pannello esce subito, senza aspettare il ritorno sul prato.
     *  La promessa si compie quando è chiuso */
    async depart() {
      tell(null);
      ui.classList.remove("is-inside");
      // link, oggetti e "vai avanti" stanno per sparire: il focus passa al titolo della
      // stanza, e da lì alla porta (leave)
      const place = ui.dataset.place as Destination | undefined;
      if (place && ui.contains(document.activeElement))
        panels[place]
          .querySelector<HTMLElement>("h3")
          ?.focus({ preventScroll: true });
      if (!ui.classList.contains("is-arrived")) return;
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
      if (next) next.hidden = true;
      for (const other of DESTINATIONS) panels[other].hidden = true;
      if (status) status.textContent = d ? "Sei di nuovo sul prato." : "";
    },
    dispose() {
      abort.abort();
      for (const d of DESTINATIONS) buttons[d].removeAttribute("style"); // non più sulle porte
    },
  };
  return api;
}
