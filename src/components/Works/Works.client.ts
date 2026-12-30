import gsap from "gsap";
import { cardIn, cardOut, rowsOut } from "../../scripts/card";
import { to } from "../../scripts/paths";
import { revealLine, waveTitle } from "../../scripts/reveal";

const GROW = 1.1;
const WORDS = 0.6;
const EDGE = 0.28;
const TIME = 1100;
const GLIDE = 0.95;
const SMALL = 0.74;

const REST = ".WorkPage__Text, .WorkPage__Next";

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
  let restore: (() => void) | null = null;

  const sheet = () => (page && pages.get(page)) || list;

  const entering = new Map<HTMLElement, () => void>();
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
      line.progress(1).kill();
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

  const draw = (delay: number | null = 0) => {
    if (!open) return;
    const on = sheet();
    const vh = panel.clientHeight;
    const flat = events.still();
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

  let glide: gsap.core.Tween | null = null;
  const halt = () => {
    glide?.kill();
    glide = null;
  };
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
  list.addEventListener(
    "wheel",
    (e) => {
      if (steps && open && !e.ctrlKey) e.preventDefault();
    },
    { signal, passive: false },
  );
  const glideTo = (y: number) => {
    halt();
    const flat = events.still();
    if (flat) list.scrollTop = y;
    glide = gsap.to(list, {
      scrollTop: y,
      duration: flat ? 0.25 : GLIDE,
      ease: "power2.inOut",
      onComplete: halt,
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
    if (!steps) return false;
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

  const between = (band: HTMLElement, to: HTMLElement) => {
    if (entering.has(band)) showTexts(band, null);
    const small = band.querySelector<HTMLElement>("[data-band-frame]");
    const label = band.querySelector<HTMLElement>("[data-band-title]");
    const big = to.querySelector<HTMLElement>("[data-page-frame]");
    const photo = big?.querySelector("img");
    const thumb = small?.querySelector("img");
    const title = to.querySelector<HTMLElement>("[data-page-title]");
    const card = to.querySelector<HTMLElement>("[data-page-card]");
    if (!small || !label || !big || !title || !photo || !thumb) return null;
    if (thumb.currentSrc)
      photo.style.background = `url("${thumb.currentSrc}") 50% / cover`;
    const a = small.getBoundingClientRect();
    const b = big.getBoundingClientRect();
    const zoom = thumb.getBoundingClientRect().width / a.width;
    const from = words(label);
    const into = words(title);
    const rects = (l: HTMLElement[]) => l.map((e) => e.getBoundingClientRect());
    const [wa, wb] = [rects(from.parts), rects(into.parts)];
    from.undo();
    small.style.visibility = "hidden";
    label.style.visibility = "hidden";

    const ratio =
      Number(photo.getAttribute("width")) /
        Number(photo.getAttribute("height")) || 1.6;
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
    const small0 = (cover(a.width, a.height) / wide) * zoom;
    const way = { k: 0 };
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
      rows: [...(card?.querySelectorAll<HTMLElement>("[data-rise]") ?? [])],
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
        if (card)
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
      const rest = el.querySelectorAll(REST);
      if (rest.length) gsap.set(rest, { clearProps: "opacity" });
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

  const enter = (slug: string, band: HTMLElement) => {
    const to = pages.get(slug);
    if (!to || moving) return;
    const before = sheet();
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
      );
    const rest = to.querySelectorAll(REST);
    if (rest.length)
      line.fromTo(
        rest,
        { opacity: 0 },
        { opacity: 1, duration: 0.4 },
        GROW - 0.3,
      );
    move.words.forEach((w, i) => {
      line?.from(
        w,
        { ...move.word(i), duration: WORDS, ease: "power2.inOut" },
        0,
      );
    });
    if (move.card) cardIn(line, move.card, "0 0", GROW - 0.2);
    move.rows.forEach((row, i) => {
      line?.add(revealLine(row).timeScale(1.5), GROW + i * 0.08);
    });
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
        list.scrollTop += r.top - (panel.clientHeight - r.height) / 2;
    }
    draw(null);
    back?.focus({ preventScroll: true });
    const done = () => {
      restore?.();
      restore = null;
      line = null;
      settle(null);
      goQueued();
    };
    if (events.still() || !back) return done();
    moving = true;
    from.inert = true;
    line = gsap.timeline({ onComplete: done });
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
    if (move.rows.length) rowsOut(line, move.rows);
    if (move.card) cardOut(line, move.card, "0 0", 0.1);
    const rest = from.querySelectorAll(REST);
    if (rest.length) line.to(rest, { opacity: 0, duration: 0.2 }, 0);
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
    move.words.forEach((w, i) => {
      line?.to(
        w,
        { ...move.word(i), duration: WORDS, ease: "power2.inOut" },
        GROW - WORDS,
      );
    });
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
    const state = { work: slug };
    const url = to(`/portfolio/${slug}/`);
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
    for (const finish of [...entering.values()]) finish();
    if (page) {
      history.replaceState(null, "", home.url);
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
