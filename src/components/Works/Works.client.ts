import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { cardIn, cardOut, rowsOut } from "../../scripts/card";
import { to } from "../../scripts/paths";
import { revealLine, waveTitle } from "../../scripts/reveal";

/*
 * I progetti, sotto allo studio (Works.astro). Tre cose:
 *  - lo scroll va a passi: la scritta, poi un progetto per volta, fermo in mezzo allo schermo.
 *    Un gesto, un passo (li conta ScrollDoor); dove una fascia non ci sta intera si scorre
 *    liberi. L'immagine che si affaccia da un bordo è più stretta e si allarga entrando; i
 *    testi, fermi solo con CSS (WorkBand.scss), entrano quando il bordino li ha passati e
 *    sfumano prima che arrivi quello dopo;
 *  - aprire un progetto: la sua immagine cresce fino al posto che ha nella pagina e le parole del
 *    titolo ci salgono sopra; chiuderlo è il contrario. Vale anche per il progetto dopo;
 *  - l'indirizzo: ogni progetto ha il suo, e "indietro" del browser torna all'elenco.
 */

const GROW = 1.1; // secondi: l'immagine diventa grande
const WORDS = 0.6; // il titolo: meno, così arriva in alto prima che l'immagine gli passi sotto
const EDGE = 0.28; // parte di schermo in cui l'immagine finisce di allargarsi
const TIME = 1100; // ms: la discesa dallo studio, come --under-time in World.scss
const GLIDE = 0.95; // secondi: da un progetto all'altro
const SMALL = 0.74; // quanto è stretta quando si affaccia

/** Quello che nella pagina viene dopo l'immagine */
const REST = ".WorkPage__Text, .WorkPage__Next";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

gsap.registerPlugin(SplitText);

export function createWorks(
  /** il mondo: `.is-works` fa salire la stanza e scoprire i progetti */
  root: HTMLElement,
  panel: HTMLElement,
  events: {
    still: () => boolean;
    /** si è aperto un progetto, o si è tornati all'elenco */
    onPage: (open: boolean) => void;
    /** la stanza torna a vedersi: va ridisegnata */
    onDraw: () => void;
  },
) {
  const list = panel.querySelector<HTMLElement>("[data-works-list]");
  const pages = new Map<string, HTMLElement>();
  for (const el of panel.querySelectorAll<HTMLElement>("[data-works-page]"))
    pages.set(el.dataset.worksPage ?? "", el);
  if (!list) throw new Error("Works: manca l'elenco");
  const abort = new AbortController();
  const { signal } = abort;
  const home = { url: to("/"), title: document.title };

  let open = false;
  let sliding = false; // sale o scende
  let covers = false;
  panel.inert = true;
  let timer = 0;
  let returning = false; // "indietro" chiesto, popstate non ancora arrivato
  let page: string | null = null;
  let moving = false;
  let line: gsap.core.Timeline | null = null;
  /** il viaggio in corso tra elenco e progetto: se si cambia idea torna indietro da dov'è */
  let trip: { slug: string; opening: boolean } | null = null;
  let fresh = false; // appena arrivati: i testi si rimettono a posto tutti, anche quelli già in vista
  /** rimette a posto ciò che un movimento ha spostato */
  let restore: (() => void) | null = null;

  const sheet = () => (page && pages.get(page)) || list;

  /* ---------- scroll ---------- */
  /** I testi di una fascia che stanno entrando, e come finirli subito */
  const entering = new Map<HTMLElement, () => void>();
  /** `null`: di nuovo in vista senza movimento */
  const showTexts = (band: HTMLElement, delay: number | null) => {
    entering.get(band)?.();
    delete band.dataset.texts;
    const title = band.querySelector<HTMLElement>("[data-band-line]");
    const short = band.querySelector<HTMLElement>("[data-band-short]");
    if (delay === null || !title) return;
    const wave = waveTitle(title, { aria: "none" });
    const line = gsap.timeline({ delay }).add(wave.tween, 0);
    if (short) line.add(revealLine(short), 0.2);
    const finish = () => {
      line.progress(1).kill(); // la fine dell'onda rimette il titolo intero
      wave.restore();
      entering.delete(band);
    };
    line.eventCallback("onComplete", () => entering.delete(band));
    entering.set(band, finish);
  };
  const hideTexts = (band: HTMLElement) => {
    entering.get(band)?.();
    band.dataset.texts = "off";
  };

  /** `delay`: secondi prima che entrino i testi; null: ci sono già */
  const draw = (delay: number | null = 0) => {
    if (!open) return;
    const on = sheet();
    const vh = panel.clientHeight;
    const flat = events.still();
    // il pannello può essere ancora in viaggio: si misura da dove sta
    const origin = panel.getBoundingClientRect().top;
    // prima si leggono tutte le misure, poi si scrive: mai a turno, o si ricalcola ogni volta
    const bands = [...on.querySelectorAll<HTMLElement>("[data-work]")].map(
      (band) => ({
        band,
        rect: band.getBoundingClientRect(),
        title: band.querySelector("[data-band-line]")?.getBoundingClientRect(),
      }),
    );
    for (const { band, rect, title } of bands) {
      const frame = band.querySelector<HTMLElement>("[data-band-frame]");
      if (!frame) continue;
      const top = rect.top - origin;
      const bottom = rect.bottom - origin;
      if (bottom < -vh || top > 2 * vh) continue;
      const below = vh - top;
      const k = clamp01(Math.min(below, bottom) / (EDGE * vh));
      const scale = flat ? 1 : SMALL + (1 - SMALL) * (1 - (1 - k) ** 2);
      frame.style.setProperty("--scale", scale.toFixed(4));
      frame.style.setProperty("--from", bottom < below ? "100%" : "0%");
      if (!title) continue;
      // il bordino di sopra ha passato il titolo, quello di sotto non ci è ancora arrivato
      const seen =
        flat ||
        (title.top >= rect.top - 1 &&
          title.top - origin < 0.92 * vh &&
          rect.bottom > title.bottom + 0.06 * vh);
      if (seen === (band.dataset.texts !== "off") && !fresh) continue;
      if (seen) showTexts(band, flat ? null : delay);
      else hideTexts(band);
    }
    fresh = false;
  };
  let asked = 0;
  const ask = () => {
    if (asked) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      draw(moving ? null : 0);
    });
  };
  for (const el of [list, ...pages.values()])
    el.addEventListener("scroll", ask, { signal, passive: true });
  window.addEventListener("resize", ask, { signal });

  /* ---------- un passo alla volta ---------- */
  let glide: gsap.core.Tween | null = null;
  const halt = () => {
    glide?.kill();
    glide = null;
  };
  /** Dove ci si ferma: la scritta, poi ogni progetto in mezzo allo schermo */
  const stops = () => {
    const vh = list.clientHeight;
    const top = list.getBoundingClientRect().top - list.scrollTop;
    const end = list.scrollHeight - vh;
    return [...list.querySelectorAll("[data-work]")].reduce<number[]>(
      (all, band) => {
        const r = band.getBoundingClientRect();
        all.push(Math.min(end, r.top - top - (vh - r.height) / 2));
        return all;
      },
      [0],
    );
  };
  /** Con lo schermo basso, o ingrandito con le dita, a passi non si leggerebbe tutto */
  let steps = false;
  const measure = () => {
    const vh = list.clientHeight;
    const near = (window.visualViewport?.scale ?? 1) < 1.05;
    steps =
      near &&
      [...list.querySelectorAll<HTMLElement>("[data-work]")].every(
        (band) => band.offsetHeight <= vh,
      );
    list.classList.toggle("is-stepped", steps);
  };
  measure();
  const refit = () => {
    measure();
    if (!open || page || moving || sliding || !steps) return;
    halt();
    const now = list.scrollTop;
    list.scrollTop = stops().reduce((a, b) =>
      Math.abs(b - now) < Math.abs(a - now) ? b : a,
    );
  };
  window.addEventListener("resize", refit, { signal });
  window.visualViewport?.addEventListener("resize", measure, { signal });
  // il gesto lo legge ScrollDoor: qui l'elenco non deve scorrere da solo
  list.addEventListener(
    "wheel",
    (e) => {
      if (steps && open && !e.ctrlKey) e.preventDefault();
    },
    { signal, passive: false },
  );
  /** Alla fermata dopo, o a quella prima. Falso se non ce ne sono più */
  const nudge = (down: boolean) => {
    if (!steps) return false;
    const now = list.scrollTop;
    const all = stops();
    const to = down
      ? all.find((y) => y > now + 4)
      : all.reverse().find((y) => y < now - 4);
    if (to === undefined) return false;
    const flat = events.still();
    if (flat) list.scrollTop = to;
    // anche senza movimento si aspetta un po': un gesto lungo non deve valere due passi
    glide = gsap.to(list, {
      scrollTop: to,
      duration: flat ? 0.25 : GLIDE,
      ease: "power2.inOut",
      onComplete: halt,
    });
    return true;
  };

  /* ---------- movimenti ---------- */
  const stop = () => {
    line?.kill();
    line = null;
    trip = null;
    restore?.();
    restore = null;
    moving = false;
  };

  /** Le parole di un titolo, ognuna in un elemento suo */
  const words = (el: HTMLElement) => {
    const text = el.textContent ?? "";
    const parts = text.split(" ").map((w) => {
      const s = document.createElement("span");
      s.textContent = w;
      s.style.display = "inline-block";
      return s;
    });
    el.replaceChildren(...parts.flatMap((s, i) => (i ? [" ", s] : [s])));
    return { parts, undo: () => el.replaceChildren(text) };
  };

  /**
   * Tra la fascia e la pagina: si muovono sempre gli elementi della pagina, partendo da dove
   * sono nella fascia (o andandoci). La fascia intanto è nascosta.
   */
  const between = (band: HTMLElement, to: HTMLElement) => {
    if (entering.has(band)) showTexts(band, null); // le parole partono dal titolo intero
    const small = band.querySelector<HTMLElement>("[data-band-frame]");
    const label = band.querySelector<HTMLElement>("[data-band-title]");
    const big = to.querySelector<HTMLElement>("[data-page-frame]");
    const photo = big?.querySelector("img");
    const thumb = small?.querySelector("img");
    const title = to.querySelector<HTMLElement>("[data-page-title]");
    const card = to.querySelector<HTMLElement>("[data-page-card]");
    if (!small || !label || !big || !title || !card || !photo || !thumb)
      return null;
    // finché quella grande si scarica, al suo posto c'è quella della fascia
    if (thumb.currentSrc)
      photo.style.background = `url("${thumb.currentSrc}") 50% / cover`;
    const a = small.getBoundingClientRect();
    const b = big.getBoundingClientRect();
    // col mouse sopra, nella fascia l'immagine è un po' ingrandita: si parte da lì
    const zoom = thumb.getBoundingClientRect().width / a.width;
    const from = words(label);
    const into = words(title);
    const rects = (l: HTMLElement[]) => l.map((e) => e.getBoundingClientRect());
    const [wa, wb] = [rects(from.parts), rects(into.parts)];
    from.undo();
    small.style.visibility = "hidden";
    label.style.visibility = "hidden"; // il numero resta, e sfuma con l'elenco

    /* Il riquadro resta grande com'è nella pagina: se ne sposta il centro, si ritaglia
     * (clip-path) e si scala l'immagine. Cambiarne larghezza e altezza farebbe ricalcolare
     * l'impaginazione e ridisegnare l'immagine a ogni frame. */
    const ratio =
      Number(photo.getAttribute("width")) /
        Number(photo.getAttribute("height")) || 1.6;
    /** larghezza dell'immagine che riempie un riquadro, come object-fit: cover */
    const cover = (w: number, h: number) => Math.max(w, h * ratio);
    const wide = cover(b.width, b.height);
    const radius = getComputedStyle(big).borderTopLeftRadius;
    big.style.overflow = "visible";
    big.style.willChange = "transform, clip-path";
    Object.assign(photo.style, {
      position: "absolute",
      left: `${(b.width - wide) / 2}px`,
      top: `${(b.height - wide / ratio) / 2}px`,
      width: `${wide}px`,
      maxWidth: "none",
      height: `${wide / ratio}px`,
      willChange: "transform",
    });
    // cresce di pari passo col riquadro: rifare il conto di `cover` a ogni frame la terrebbe
    // ferma finché comanda l'altezza, e poi di scatto la farebbe crescere
    const small0 = (cover(a.width, a.height) / wide) * zoom;
    const way = { k: 0 };
    /** 0 nella fascia, 1 nella pagina */
    const place = () => {
      const go = (from: number, to: number) => from + (to - from) * way.k;
      const w = go(a.width, b.width);
      const h = go(a.height, b.height);
      const x = go(a.left + a.width / 2 - b.left - b.width / 2, 0);
      const y = go(a.top + a.height / 2 - b.top - b.height / 2, 0);
      big.style.transform = `translate(${x}px, ${y}px)`;
      big.style.clipPath = `inset(${(b.height - h) / 2}px ${(b.width - w) / 2}px round ${radius})`;
      photo.style.transform = `scale(${go(small0, 1)})`;
    };
    return {
      way,
      place,
      card,
      rows: [...card.querySelectorAll<HTMLElement>("[data-rise]")],
      words: into.parts,
      word: (i: number) => ({
        x: wa[i].left - wb[i].left,
        y: wa[i].top - wb[i].top,
        scale: wa[i].width / wb[i].width,
        transformOrigin: "0 0",
      }),
      undo() {
        into.undo();
        small.style.visibility = "";
        label.style.visibility = "";
        big.style.cssText = "";
        const { background } = photo.style;
        photo.style.cssText = "";
        photo.style.background = background;
        gsap.set([card, ...card.querySelectorAll("[data-rise]")], {
          clearProps: "transform,transformOrigin,opacity",
        });
      },
    };
  };

  const settle = (slug: string | null) => {
    for (const [name, el] of pages) {
      el.hidden = name !== slug;
      el.inert = false;
      el.style.cssText = "";
      // anche dopo un movimento interrotto: il prossimo parte da qui
      gsap.set(el.querySelectorAll(REST), { clearProps: "opacity" });
    }
    list.style.cssText = slug ? "visibility:hidden" : "";
    list.inert = !!slug;
    trip = null;
    moving = false;
    draw();
  };

  const titleOf = (slug: string) =>
    pages.get(slug)?.querySelector("[data-page-title]")?.textContent ?? "";

  /** Si è cambiata idea a metà strada: lo stesso movimento all'indietro, da dove si trova */
  const turnBack = (slug: string | null) => {
    if (!line || !trip) return;
    const pageEl = pages.get(trip.slug);
    trip.opening = !!slug;
    page = slug;
    events.onPage(!!slug);
    document.title = slug ? `${titleOf(slug)} - Meg Supernova` : home.title;
    list.inert = !!slug;
    if (pageEl) pageEl.inert = !slug;
    const heading = pageEl?.querySelector<HTMLElement>("[data-page-title]");
    const band = list.querySelector<HTMLElement>(`[data-work="${trip.slug}"]`);
    (slug ? heading : band)?.focus({ preventScroll: true });
    const done = () => {
      restore?.();
      restore = null;
      line = null;
      settle(slug);
    };
    line.eventCallback("onComplete", done);
    line.eventCallback("onReverseComplete", done);
    line.reversed(!line.reversed());
  };

  /** Dall'elenco, o dalla fascia in fondo a un altro progetto */
  const enter = (slug: string, band: HTMLElement) => {
    const to = pages.get(slug);
    if (!to || moving) return;
    const before = sheet();
    // il progetto dopo può essere lo stesso da cui si parte, se è l'unico: non c'è viaggio
    if (to === before) {
      to.scrollTo({ top: 0, behavior: events.still() ? "auto" : "smooth" });
      return;
    }
    moving = true;
    draw();
    to.hidden = false;
    to.scrollTop = 0;
    before.inert = true;
    page = slug;
    events.onPage(true);
    document.title = `${titleOf(slug)} - Meg Supernova`;
    const heading = to.querySelector<HTMLElement>("[data-page-title]");
    const done = () => {
      restore?.();
      restore = null;
      line = null;
      settle(slug);
    };
    const move = events.still() ? null : between(band, to);
    if (!move) {
      done();
      heading?.focus({ preventScroll: true });
      return;
    }
    restore = move.undo;
    heading?.focus({ preventScroll: true });
    before.style.willChange = "opacity";
    move.place();
    line = gsap.timeline({ onComplete: done });
    if (before === list) trip = { slug, opening: true };
    line
      .to(before, { opacity: 0, duration: 0.45, ease: "power2.out" }, 0)
      .to(
        move.way,
        { k: 1, duration: GROW, ease: "power3.inOut", onUpdate: move.place },
        0,
      )
      .fromTo(
        to.querySelectorAll(REST),
        { opacity: 0 },
        { opacity: 1, duration: 0.4 },
        GROW - 0.3,
      );
    // il titolo è più svelto: arriva in alto prima che l'immagine gli passi sotto
    move.words.forEach((w, i) => {
      line?.from(
        w,
        { ...move.word(i), duration: WORDS, ease: "power2.inOut" },
        0,
      );
    });
    cardIn(line, move.card, "0 0", GROW - 0.2);
    move.rows.forEach((row, i) => {
      line?.add(revealLine(row).timeScale(1.5), GROW + i * 0.08);
    });
  };

  /** Di nuovo l'elenco, con la fascia del progetto in mezzo allo schermo */
  const leave = () => {
    const slug = page;
    const from = slug && pages.get(slug);
    if (!from) return;
    if (trip?.opening) return turnBack(null);
    stop();
    const back = list.querySelector<HTMLElement>(`[data-work="${slug}"]`);
    const seen = from.scrollTop < 0.5 * panel.clientHeight;
    page = null;
    events.onPage(false);
    document.title = home.title;
    list.style.cssText = "";
    list.inert = false;
    if (back) {
      const r = back.getBoundingClientRect();
      const half = panel.clientHeight / 2;
      // l'elenco resta dov'era; si sposta solo se il progetto non è quello da cui si è partiti
      if (r.top > half || r.bottom < half)
        list.scrollTop += r.top - (panel.clientHeight - r.height) / 2;
    }
    draw(null);
    back?.focus({ preventScroll: true });
    const done = () => {
      restore?.();
      restore = null;
      line = null;
      settle(null);
    };
    if (events.still() || !back) return done();
    moving = true;
    from.inert = true;
    line = gsap.timeline({ onComplete: done });
    // in fondo ai testi l'immagine non si vede: basta una dissolvenza
    const move = seen ? between(back, from) : null;
    if (!move) {
      line.to(from, { opacity: 0, duration: 0.4, ease: "power2.out" });
      return;
    }
    restore = move.undo;
    trip = { slug, opening: false };
    list.style.willChange = "opacity";
    move.way.k = 1;
    move.place();
    rowsOut(line, move.rows);
    cardOut(line, move.card, "0 0", 0.1);
    line
      .to(from.querySelectorAll(REST), { opacity: 0, duration: 0.2 }, 0)
      .to(
        move.way,
        {
          k: 0,
          duration: GROW - 0.2,
          ease: "power3.inOut",
          onUpdate: move.place,
        },
        0.2,
      )
      .from(list, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.6);
    move.words.forEach((w, i) => {
      line?.to(
        w,
        { ...move.word(i), duration: WORDS, ease: "power2.inOut" },
        GROW - WORDS,
      );
    });
  };

  /* ---------- indirizzo ---------- */
  const go = (slug: string, band: HTMLElement) => {
    const again = trip && !trip.opening && trip.slug === slug;
    // mentre si risale la fascia è ancora sotto al mouse
    if ((moving && !again) || !pages.has(slug) || !open || sliding) return;
    halt();
    const state = { work: slug };
    const url = to(`/portfolio/${slug}/`);
    // da un progetto all'altro si resta a un passo dall'elenco
    if (page) history.replaceState(state, "", url);
    else {
      home.url = location.pathname + location.search;
      history.pushState(state, "", url);
    }
    if (again) turnBack(slug);
    else enter(slug, band);
  };
  window.addEventListener(
    "popstate",
    (e) => {
      returning = false;
      const slug = (e.state as { work?: string } | null)?.work;
      if (!open) {
        if (slug) location.reload(); // "avanti" dopo aver lasciato la stanza: la sua pagina
        return;
      }
      if (!slug) return leave();
      if (trip && !trip.opening && trip.slug === slug) return turnBack(slug);
      const band = list.querySelector<HTMLElement>(`[data-work="${slug}"]`);
      stop();
      settle(page);
      if (band && slug !== page) enter(slug, band);
    },
    // senza `signal`: se il 3D si rompe, "avanti" deve ancora portare al progetto
  );
  panel.addEventListener(
    "click",
    (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      const band = (e.target as Element).closest<HTMLElement>("[data-work]");
      if (!band || !open) return; // senza 3D restano link normali
      e.preventDefault();
      go(band.dataset.work ?? "", band);
    },
    { signal },
  );

  /** La scritta è già lì, intera: ci passa un'onda coi colori del pupo e le lettere, una dopo
   *  l'altra, si molleggiano restando appoggiate */
  let wave: (() => void) | null = null;
  const playTitle = (delay: number) => {
    wave?.();
    const title = list.querySelector<HTMLElement>("h3");
    if (!title || events.still()) return;
    const style = getComputedStyle(title);
    const tone = (name: string) => style.getPropertyValue(name).trim();
    const split = SplitText.create(title, { type: "chars", aria: "auto" });
    const line = gsap.timeline({ delay, onComplete: () => wave?.() });
    wave = () => {
      wave = null;
      line.kill();
      split.revert();
    };
    const each = { each: 0.06 };
    gsap.set(split.chars, { transformOrigin: "50% 82%" }); // la linea di base
    line
      .to(
        split.chars,
        {
          keyframes: [
            { scaleY: 0.8, scaleX: 1.05, duration: 0.16, ease: "sine.out" },
            { scaleY: 1.12, scaleX: 0.97, duration: 0.2, ease: "sine.inOut" },
            {
              scaleY: 1,
              scaleX: 1,
              duration: 0.7,
              ease: "elastic.out(1, 0.4)",
            },
          ],
          stagger: each,
        },
        0,
      )
      .to(
        split.chars,
        {
          keyframes: [
            { color: tone("--clr-violet"), duration: 0.16 },
            { color: tone("--clr-pink"), duration: 0.22 },
            { color: style.color, duration: 0.5 },
          ],
          stagger: each,
        },
        0,
      );
  };

  /** Fuori dallo schermo: tutto come all'inizio */
  const tidy = () => {
    halt();
    wave?.();
    stop();
    for (const finish of [...entering.values()]) finish();
    if (page) {
      history.replaceState(null, "", home.url);
      document.title = home.title;
      events.onPage(false);
    }
    page = null;
    settle(null);
  };
  /** Chi naviga da tastiera passa al titolo, e risalendo torna a "vai avanti" */
  const passFocus = (on: boolean) =>
    (on
      ? list.querySelector<HTMLElement>("h3")
      : root.querySelector<HTMLElement>("[data-world-next] button")
    )?.focus({ preventScroll: true });
  const load = (els: Iterable<HTMLElement>) => {
    for (const el of els)
      for (const img of el.querySelectorAll("img")) img.loading = "eager";
  };
  const loadPages = () => load(pages.values());

  return {
    panel,
    get open() {
      return open;
    },
    /** un progetto è aperto */
    get page() {
      return page;
    },
    get moving() {
      return moving || sliding || !!glide;
    },
    /** l'elenco si scorre a passi, un progetto per volta */
    get stepped() {
      return open && !page && steps;
    },
    /** l'elemento che scorre adesso */
    get scroll() {
      return sheet();
    },
    /** copre tutto lo schermo: lo studio non si disegna */
    get covers() {
      return covers;
    },
    /** Nello studio: le immagini dell'elenco si scaricano prima di scendere */
    prepare: () => load([list]),
    /** Dallo studio si scende, o ci si risale. Il movimento è in World.scss (`.is-works`) */
    toggle(on: boolean) {
      if (on === open) return;
      window.clearTimeout(timer);
      const had = (on ? root : panel).contains(document.activeElement);
      if (on) tidy();
      open = on;
      sliding = true;
      covers = false;
      events.onDraw();
      panel.inert = !on;
      root.classList.toggle("is-works", on);
      if (had) passFocus(on);
      if (on) {
        loadPages();
        list.scrollTop = 0;
        // lo slancio del gesto non deve scorrere i progetti mentre arrivano
        list.style.overflowY = "hidden";
        // si entra ed è già tutto al suo posto: la scritta si anima, non compare
        fresh = true;
        draw(null);
        playTitle(0.5);
      }
      timer = window.setTimeout(
        () => {
          sliding = false;
          covers = on;
          list.style.overflowY = "";
          if (!on) tidy();
        },
        events.still() ? 250 : TIME,
      );
    },
    /** Già aperto. In fondo all'elenco, se ci si torna risalendo da Contatti */
    show(end = true) {
      const had = root.contains(document.activeElement);
      this.reset();
      open = covers = true;
      panel.inert = false;
      root.classList.add("is-works");
      loadPages();
      list.scrollTop = end ? list.scrollHeight : 0;
      fresh = true;
      draw(null);
      if (!end) playTitle(0.5);
      if (had) passFocus(true);
    },
    /** la stanza dopo sta per arrivare: la tela torna a disegnare */
    release() {
      covers = false;
      if (open) panel.inert = true;
      events.onDraw();
    },
    /** Nell'elenco, alla fermata dopo. In un progetto, oltre la fine si passa al prossimo e sopra l'inizio si torna all'elenco.
     *  Falso se non c'è altro: si va alla stanza dopo, o si torna nello studio */
    step(down: boolean) {
      if (moving || glide) return true;
      if (!page) return nudge(down);
      const band = sheet().querySelector<HTMLElement>("[data-work]");
      if (!down) this.back();
      else if (band) go(band.dataset.work ?? "", band);
      else return false;
      return true;
    },
    back() {
      if (!page || returning) return;
      returning = true;
      history.back(); // poi ci pensa popstate
    },
    /** chiuso, senza movimento */
    reset() {
      window.clearTimeout(timer);
      open = sliding = covers = false;
      panel.inert = true;
      root.classList.remove("is-works");
      tidy();
      void root.offsetWidth; // gli stili nuovi valgono prima che tornino le transizioni
    },
    dispose() {
      this.reset();
      panel.inert = false; // senza 3D si devono poter usare
      abort.abort();
      cancelAnimationFrame(asked);
    },
  };
}
