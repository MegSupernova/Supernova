import gsap from "gsap";
import { to } from "../../scripts/paths";
import { AWAY, revealLine, waveTitle } from "../../scripts/reveal";
import { drawList } from "../SkillList/SkillList.client";

const GROW = 1.1;
const EDGE = 0.28;
const TIME = 1100;
const GLIDE = 0.95;
const SMALL = 0.74;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function createWorks(
  root: HTMLElement,
  panel: HTMLElement,
  events: {
    still: () => boolean;
    onPage: (open: boolean) => void;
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
  let sliding = false;
  let covers = false;
  panel.inert = true;
  let timer = 0;
  let returning = false;
  let page: string | null = null;
  let moving = false;
  let line: gsap.core.Timeline | null = null;
  let trip: { slug: string; opening: boolean } | null = null;
  let queued: { slug: string; band: HTMLElement } | null = null;
  let fresh = false;
  const phone = window.matchMedia("(width < 768px)");
  let restore: (() => void) | null = null;

  const sheet = () => (page && pages.get(page)) || list;

  interface Texts {
    line: gsap.core.Timeline;
    /** subito alla fine del movimento in corso */
    finish: () => void;
  }
  /** Scritte in movimento, per fascia o pagina: la stessa timeline le fa entrare e, indietro, uscire */
  const playing = new Map<HTMLElement, Texts>();
  const textsOf = (host: HTMLElement) => {
    const title = host.querySelector<HTMLElement>(
      "[data-band-line], [data-page-title]",
    );
    if (!title) return null;
    const wave = waveTitle(title, {
      aria: host.dataset.work ? "none" : "auto",
      keep: true,
    });
    const line = gsap.timeline().add(wave.tween, 0);
    const all = (what: string) => [...host.querySelectorAll<HTMLElement>(what)];
    const rows = all("[data-band-short], [data-rise]");
    rows.forEach((row, i) => {
      line.add(revealLine(row), 0.2 + i * 0.1);
    });
    const [mark] = all("[data-slides-number]");
    const words = mark && waveTitle(mark, { aria: "none", keep: true });
    if (words) {
      const parts = {
        dot: all("[data-slides-dot]")[0],
        line: all("[data-slides-line]")[0],
        rows: all("[data-slides-row]"),
      };
      line.add(words.tween, 0);
      drawList(line, parts);
      rows.push(parts.dot, parts.line, ...parts.rows);
    }
    // il bottone sta sotto all'elenco: entra quando l'elenco c'è
    for (const row of all("[data-rise-last]")) {
      line.add(revealLine(row), "-=0.4");
      rows.push(row);
    }
    const finish = () => {
      line.kill();
      wave.restore();
      words?.restore();
      if (rows.length) gsap.set(rows, { clearProps: "transform,opacity" });
      host.classList.remove("is-parting");
      playing.delete(host);
    };
    line.eventCallback("onComplete", finish);
    line.eventCallback("onReverseComplete", finish);
    const texts = { line, finish };
    playing.set(host, texts);
    return texts;
  };
  const showTexts = (host: HTMLElement, delay: number | null) => {
    const was = playing.get(host);
    const off = host.dataset.texts === "off";
    delete host.dataset.texts;
    host.classList.remove("is-parting");
    if (delay === null) return was?.finish();
    // stavano uscendo: tornano da dove sono
    if (was && off) return void was.line.timeScale(1);
    was?.finish();
    textsOf(host)?.line.delay(delay);
  };
  const hideTexts = (host: HTMLElement, now = false) => {
    if (host.dataset.texts === "off" && !now) return;
    host.dataset.texts = "off";
    const was = playing.get(host);
    // non ancora entrate: non c'è niente da far uscire
    if (now || was?.line.progress() === 0) return was?.finish();
    const line = was?.line ?? textsOf(host)?.line.progress(1, true);
    host.classList.add("is-parting");
    line?.timeScale(AWAY);
  };
  /** La fascia che si sta lasciando: le scritte escono alla partenza, non quando è già lontana */
  let parting: HTMLElement | null = null;

  const draw = (delay: number | null = 0) => {
    if (!open) return;
    const on = sheet();
    const vh = panel.clientHeight;
    const flat = events.still();
    const origin = panel.getBoundingClientRect().top;
    // fermi sulla scritta Portfolio c'è solo lei, anche dove il primo progetto spunta già. Da telefono
    // no: il titolo del progetto sta sopra all'immagine, e senza resterebbe un buco
    const onTitle =
      steps && !phone.matches && on === list && list.scrollTop < 4;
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
      const seen =
        flat ||
        (band !== parting &&
          !onTitle &&
          title.top >= rect.top - 1 &&
          title.top - origin < 0.92 * vh &&
          rect.bottom > title.bottom + 0.06 * vh);
      if (seen === (band.dataset.texts !== "off") && !fresh) continue;
      if (seen) showTexts(band, flat ? null : delay);
      else hideTexts(band, delay === null);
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

  let glide: gsap.core.Tween | null = null;
  const halt = () => {
    glide?.kill();
    glide = parting = null;
  };
  /** Da telefono il titolo sta in cima alla fascia: lo spazio utile comincia sotto all'header */
  const bar = () =>
    phone.matches
      ? (document.querySelector<HTMLElement>(".Header__Inner")?.offsetHeight ??
        0)
      : 0;
  /** A che altezza sta una fascia ferma in mezzo allo schermo */
  const rest = (height: number) => {
    const under = bar();
    return under + (list.clientHeight - under - height) / 2;
  };
  const stops = () => {
    const vh = list.clientHeight;
    const top = list.getBoundingClientRect().top - list.scrollTop;
    const end = list.scrollHeight - vh;
    return [...list.querySelectorAll("[data-work]")].reduce<number[]>(
      (all, band) => {
        const r = band.getBoundingClientRect();
        all.push(Math.min(end, r.top - top - rest(r.height)));
        return all;
      },
      [0],
    );
  };
  let fits = false;
  let steps = false;
  const measure = () => {
    const room = list.clientHeight - bar();
    const near = (window.visualViewport?.scale ?? 1) < 1.05;
    fits =
      near &&
      [...list.querySelectorAll<HTMLElement>("[data-work]")].every(
        (band) => band.offsetHeight <= room,
      );
    // con meno movimento niente passi con la rotella o col dito: si scorre come in ogni pagina
    steps = fits && !events.still();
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
  window.addEventListener(
    "motion:change",
    () => {
      measure();
      ask();
    },
    { signal },
  );
  window.visualViewport?.addEventListener("resize", measure, { signal });
  list.addEventListener(
    "wheel",
    (e) => {
      if (steps && open && !e.ctrlKey) e.preventDefault();
      else if (!steps) halt();
    },
    { signal, passive: false },
  );
  list.addEventListener("touchstart", () => steps || halt(), {
    signal,
    passive: true,
  });
  const glideTo = (y: number) => {
    const now = list.scrollTop;
    halt();
    // da telefono, tornando in cima, il primo progetto resta sullo schermo: le sue scritte non escono
    if (steps && (y > 0 || !phone.matches)) {
      const from = stops().findIndex((stop) => Math.abs(stop - now) < 4);
      parting = list.querySelectorAll<HTMLElement>("[data-work]")[from - 1];
      if (parting) hideTexts(parting);
    }
    glide = gsap.to(list, {
      scrollTop: y,
      duration: GLIDE,
      ease: "power2.inOut",
      onComplete() {
        halt();
        ask();
      },
    });
  };
  /** Sotto al progetto in mezzo allo schermo spunta il successivo: un clic lì, o mentre le fasce
   *  scorrono, lo porta al centro invece di aprirlo al posto di quello che si guardava */
  const peeks = (band: HTMLElement) => {
    if (!steps || page) return false;
    const r = band.getBoundingClientRect();
    const middle = list.getBoundingClientRect().top + list.clientHeight / 2;
    return r.top > middle || r.bottom < middle;
  };
  const centre = (band: HTMLElement) => {
    const i = [...list.querySelectorAll("[data-work]")].indexOf(band);
    glideTo(stops()[i + 1]);
  };
  const nudge = (down: boolean) => {
    if (!fits) return false;
    const now = list.scrollTop;
    const all = stops();
    const to = down
      ? all.find((y) => y > now + 4)
      : all.reverse().find((y) => y < now - 4);
    if (to === undefined) return false;
    glideTo(to);
    return true;
  };

  const stop = () => {
    line?.kill();
    line = null;
    trip = null;
    queued = null;
    restore?.();
    restore = null;
    moving = false;
  };

  const between = (band: HTMLElement, to: HTMLElement) => {
    const small = band.querySelector<HTMLElement>("[data-band-frame]");
    const big = to.querySelector<HTMLElement>("[data-page-frame]");
    const photo = big?.querySelector("img");
    const thumb = small?.querySelector("img");
    if (!small || !big || !photo || !thumb) return null;
    if (thumb.currentSrc)
      photo.style.background = `url("${thumb.currentSrc}") 50% / cover`;
    const a = small.getBoundingClientRect();
    const b = big.getBoundingClientRect();
    const zoom = thumb.getBoundingClientRect().width / a.width;
    small.style.visibility = "hidden";

    const ratio =
      Number(photo.getAttribute("width")) /
        Number(photo.getAttribute("height")) || 1.6;
    const cover = (w: number, h: number) => Math.max(w, h * ratio);
    const wide = cover(b.width, b.height);
    const radius = Number.parseFloat(
      getComputedStyle(big).borderBottomLeftRadius,
    );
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
    const small0 = (cover(a.width, a.height) / wide) * zoom;
    const way = { k: 0 };
    const place = () => {
      const go = (from: number, to: number) => from + (to - from) * way.k;
      const w = go(a.width, b.width);
      const h = go(a.height, b.height);
      const x = go(a.left + a.width / 2 - b.left - b.width / 2, 0);
      const y = go(a.top + a.height / 2 - b.top - b.height / 2, 0);
      big.style.transform = `translate(${x}px, ${y}px)`;
      const top = go(radius, 0);
      big.style.clipPath = `inset(${(b.height - h) / 2}px ${(b.width - w) / 2}px round ${top}px ${top}px ${radius}px ${radius}px)`;
      photo.style.transform = `scale(${go(small0, 1)})`;
    };
    return {
      way,
      place,
      undo() {
        small.style.visibility = "";
        big.style.cssText = "";
        const { background } = photo.style;
        photo.style.cssText = "";
        photo.style.background = background;
      },
    };
  };

  const nextOf = (el: HTMLElement) => el.querySelector(".WorkPage__Next");
  const article = (el: HTMLElement) =>
    el.querySelector("[data-work-page]") as HTMLElement;

  const settle = (slug: string | null) => {
    for (const [name, el] of pages) {
      el.hidden = name !== slug;
      el.inert = false;
      el.style.cssText = "";
      const next = nextOf(el);
      if (next) gsap.set(next, { clearProps: "opacity" });
    }
    list.style.cssText = slug ? "visibility:hidden" : "";
    list.inert = !!slug;
    trip = null;
    moving = false;
    draw();
  };

  const titleOf = (slug: string) =>
    pages.get(slug)?.querySelector("[data-page-title]")?.textContent ?? "";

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
    if (pageEl && band) {
      if (slug) {
        hideTexts(band);
        showTexts(article(pageEl), 0.3);
      } else {
        hideTexts(article(pageEl));
        showTexts(band, 0.3);
      }
    }
    const done = () => {
      restore?.();
      restore = null;
      line = null;
      settle(slug);
      goQueued();
    };
    line.eventCallback("onComplete", done);
    line.eventCallback("onReverseComplete", done);
    line.reversed(!line.reversed());
  };

  /** Il foglio sfuma sopra a quello di prima, che resta intero sotto: in mezzo non c'è mai il vuoto */
  const dissolve = (el: HTMLElement, on: boolean, onComplete: () => void) => {
    el.style.zIndex = "1";
    el.style.background = "var(--clr-bg)";
    if (on) el.style.opacity = "0";
    return gsap
      .timeline({ onComplete })
      .to(el, { opacity: on ? 1 : 0, duration: 0.45, ease: "none" });
  };

  const enter = (slug: string, band: HTMLElement) => {
    const to = pages.get(slug);
    if (!to || moving) return;
    const before = sheet();
    if (to === before) {
      to.scrollTo({ top: 0, behavior: "smooth" });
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
      showTexts(article(to), null);
      line = dissolve(to, true, done);
      heading?.focus({ preventScroll: true });
      return;
    }
    restore = move.undo;
    heading?.focus({ preventScroll: true });
    before.style.willChange = "opacity";
    move.place();
    hideTexts(band);
    showTexts(article(to), GROW - 0.25);
    line = gsap.timeline({ onComplete: done });
    if (before === list) trip = { slug, opening: true };
    line
      .to(before, { opacity: 0, duration: 0.4, ease: "power2.out" }, 0.45)
      .to(
        move.way,
        { k: 1, duration: GROW, ease: "power3.inOut", onUpdate: move.place },
        0.1,
      );
    const next = nextOf(to);
    if (next)
      line.fromTo(next, { opacity: 0 }, { opacity: 1, duration: 0.4 }, GROW);
  };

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
      if (r.top > half || r.bottom < half)
        list.scrollTop += r.top - rest(r.height);
    }
    const flat = events.still() || !back;
    // le scritte della fascia rientrano quando l'immagine è quasi tornata al suo posto
    if (back && !flat) hideTexts(back, true);
    draw(flat ? null : GROW - 0.35);
    back?.focus({ preventScroll: true });
    const done = () => {
      restore?.();
      restore = null;
      line = null;
      settle(null);
      goQueued();
    };
    moving = true;
    from.inert = true;
    if (flat) {
      line = dissolve(from, false, done);
      return;
    }
    line = gsap.timeline({ onComplete: done });
    hideTexts(article(from));
    const move = seen ? between(back, from) : null;
    if (!move) {
      line
        .to(from, { opacity: 0, duration: 0.4, ease: "power2.out" }, 0.3)
        .from(list, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.5);
      return;
    }
    restore = move.undo;
    trip = { slug, opening: false };
    list.style.willChange = "opacity";
    move.way.k = 1;
    move.place();
    const next = nextOf(from);
    if (next) line.to(next, { opacity: 0, duration: 0.2 }, 0);
    line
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
  };

  const goQueued = () => {
    const next = queued;
    queued = null;
    if (next && !page) go(next.slug, next.band);
  };
  const go = (slug: string, band: HTMLElement) => {
    const again = trip && !trip.opening && trip.slug === slug;
    if (!pages.has(slug) || !open || sliding) return;
    if (moving && !again) {
      if (!page) queued = { slug, band };
      return;
    }
    queued = null;
    halt();
    if (!page) home.url = location.pathname + location.search;
    // `home`: l'indirizzo a cui tornare, serve anche a chi cambia stanza da qui (`visits.ts`)
    const state = { work: slug, home: home.url };
    const url = to(`/portfolio/${slug}/`);
    if (page) history.replaceState(state, "", url);
    else history.pushState(state, "", url);
    if (again) turnBack(slug);
    else enter(slug, band);
  };
  window.addEventListener(
    "popstate",
    (e) => {
      returning = false;
      const slug = (e.state as { work?: string } | null)?.work;
      if (!open) {
        if (slug) location.reload();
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
      if (!band || !open) return;
      e.preventDefault();
      // con invio (detail 0) si apre sempre: lì il progetto lo dice il focus
      if (e.detail && !moving && !sliding && peeks(band)) centre(band);
      else go(band.dataset.work ?? "", band);
    },
    { signal },
  );

  let wave: (() => void) | null = null;
  const playTitle = (delay: number) => {
    wave?.();
    const title = list.querySelector<HTMLElement>("h3");
    if (!title || events.still()) return;
    const { tween, restore } = waveTitle(title);
    const line = gsap
      .timeline({ onComplete: () => wave?.() })
      .add(tween.timeScale(1.3), delay);
    wave = () => {
      wave = null;
      line.kill();
      restore();
    };
  };

  const tidy = () => {
    queued = null;
    halt();
    wave?.();
    stop();
    for (const { finish } of [...playing.values()]) finish();
    if (page) {
      // se si è già in un'altra stanza, questa voce della cronologia è la sua
      if (history.state?.work) history.replaceState(null, "", home.url);
      document.title = home.title;
      events.onPage(false);
    }
    page = null;
    settle(null);
  };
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
    get page() {
      return page;
    },
    get moving() {
      return moving || sliding || !!glide;
    },
    get stepped() {
      return open && !page && steps;
    },
    get scroll() {
      return sheet();
    },
    get covers() {
      return covers;
    },
    /** Finiti i progetti, quanto vuoto c'è sotto all'ultima riga: non va scorso prima di andare oltre */
    get tail() {
      const on = page ? pages.get(page) : null;
      if (!on || on.querySelector("[data-work]")) return 0;
      const text = on.querySelector(".WorkPage__Text");
      return text ? Number.parseFloat(getComputedStyle(text).paddingBottom) : 0;
    },
    prepare: () => load([list]),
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
        list.style.overflowY = "hidden";
        fresh = true;
        draw(null);
        playTitle(0.5);
      }
      timer = window.setTimeout(() => {
        sliding = false;
        covers = on;
        list.style.overflowY = "";
        if (!on) tidy();
      }, TIME);
    },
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
      if (!end) playTitle(0.2);
      if (had) passFocus(true);
    },
    release() {
      covers = false;
      if (open) panel.inert = true;
      events.onDraw();
    },
    /** "Pagina giù" quando si scorre liberi: al progetto dopo, in mezzo allo schermo */
    turn: (down: boolean) => open && !page && !moving && nudge(down),
    step(down: boolean) {
      if (moving || glide) return true;
      if (!page) return nudge(down);
      const band = sheet().querySelector<HTMLElement>("[data-work]");
      if (!down) this.back();
      else if (band) go(band.dataset.work ?? "", band);
      else return false;
      return true;
    },
    /** la scelta più recente annulla il progetto in attesa */
    forget() {
      queued = null;
    },
    back() {
      if (!page || returning) return;
      returning = true;
      history.back();
    },
    reset() {
      window.clearTimeout(timer);
      open = sliding = covers = false;
      panel.inert = true;
      root.classList.remove("is-works");
      tidy();
      void root.offsetWidth;
    },
    dispose() {
      this.reset();
      panel.inert = false;
      abort.abort();
      cancelAnimationFrame(asked);
    },
  };
}
