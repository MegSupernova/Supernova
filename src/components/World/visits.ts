import type { Destination } from "./world/config";

/** Una voce della cronologia: una stanza, o hero e prato insieme (`place` nullo) */
interface Visit {
  place: Destination | null;
  /** si era sotto alla stanza: il testo di ciao!, l'elenco dei progetti */
  below?: boolean;
  /** per hero e prato: su quale si era */
  meadow?: boolean;
}
interface OpenWork {
  work: string;
  home: string;
}

/**
 * Fa sì che "indietro" ripercorra le stanze invece di uscire dal sito. L'indirizzo non cambia: a ogni
 * caricamento si riparte dalla hero. I progetti hanno la loro voce, che gestisce `Works.client.ts`.
 */
export function createVisits(
  root: HTMLElement,
  events: {
    /** `true` se la scelta non è ancora servita: la prossima prende il suo posto */
    hasty: () => boolean;
    /** quale delle due si sta lasciando o si raggiunge */
    onMeadow: () => boolean;
    onTravel: (visit: Visit) => void;
  },
) {
  const now = () => history.state as Visit | OpenWork | null;
  const write = (visit: Visit, url?: string) =>
    history.replaceState(visit, "", url);
  let first = false;

  // il testo o l'elenco aperti si segnano nella voce di adesso
  new MutationObserver(() => {
    const state = now();
    if (!state || "work" in state || !state.place) return;
    const below = root.classList.contains(
      state.place === "ciao" ? "is-under" : "is-works",
    );
    if (!!state.below !== below) write({ ...state, below });
  }).observe(root, { attributeFilter: ["class"] });

  window.addEventListener("popstate", () => {
    const state = now();
    // un'àncora scritta a mano è affare di `hashchange`; un progetto, di Works
    if (location.hash || (state && "work" in state)) return;
    events.onTravel(state ?? { place: null });
  });

  return {
    /** arrivando da un link la prima stanza prende il posto della hero, che non si è mai vista */
    replaceNext() {
      first = true;
    },
    /** Si è cambiato posto: se ci ha portato la cronologia la voce c'è già */
    record(place: Destination | null) {
      const state = now();
      const open = state && "work" in state ? state : null;
      const at = open ? undefined : ((state as Visit | null)?.place ?? null);
      if (at === place) return;
      const visit: Visit = { place, meadow: events.onMeadow() };
      if (open) write(visit, open.home);
      else if (first || (at && events.hasty())) write(visit);
      else {
        if (!at) write({ place: null, meadow: events.onMeadow() });
        history.pushState(visit, "");
      }
      first = false;
    },
  };
}
