import gsap from "gsap";
import {
  expectTask,
  loadProgress,
  loadTask,
  onLoadProgress,
} from "../../scripts/loading";
import { playEnter, setSound } from "../../scripts/sound";
import { type Curve, creep, finale, whenAt } from "./progress";

declare global {
  interface Window {
    __preloader?: boolean;
  }
}

/** Oltre, la curva è praticamente ferma: la rete di sicurezza del caricamento scatta prima */
const LONGEST = 30;
const FRAMES = 60;

export function setupClientPreloader() {
  const root = document.querySelector<HTMLElement>("[data-preloader]");
  const html = document.documentElement;
  if (!root || !html.classList.contains("is-preloading")) return;
  window.__preloader = true;

  const pupo = root.querySelector<HTMLElement>("[data-preloader-pupo]");
  const hop = root.querySelector<HTMLElement>("[data-preloader-hop]");
  const actions = root.querySelector<HTMLElement>("[data-preloader-actions]");
  const status = root.querySelector<HTMLElement>("[data-preloader-status]");
  const line = root.querySelector<HTMLElement>("[data-preloader-line]");
  const count = root.querySelector<HTMLElement>("[data-preloader-count]");
  const digits = root.querySelector<HTMLElement>("[data-preloader-digits]");
  const track = root.querySelector<HTMLElement>("[data-preloader-track]");
  const roll = root.querySelector<HTMLElement>("[data-preloader-roll]");
  const halves = root.querySelectorAll<HTMLElement>("[data-preloader-half]");
  if (!pupo || !hop || !roll || !actions || !status || !line || !digits) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const covered = [
    ...document.querySelectorAll<HTMLElement>("body > header"),
    ...[...(root.parentElement?.children ?? [])].filter(
      (el): el is HTMLElement => el !== root && el instanceof HTMLElement,
    ),
  ];
  for (const el of covered) el.inert = true;

  // il pupo e il mondo aprono il loro compito poco dopo: il posto si tiene da subito, altrimenti
  // la media parte alta e poi si ferma ad aspettarli
  expectTask("pupo", 5);
  expectTask("mondo", 5);
  trackFirstScreen(root);
  if (import.meta.env.DEV) simulateSlowNetwork();

  let distance = 0;
  let turns = 0;
  const measure = () => {
    const size = pupo.offsetWidth;
    distance = Math.max(0, (track?.clientWidth ?? 0) - size);
    turns =
      reduced || size <= 0
        ? 0
        : Math.max(1, Math.round(distance / (Math.PI * size)));
  };
  measure();

  let curve: Curve = creep;
  let length = LONGEST;
  let started = performance.now();
  let playing: Animation[] = [];
  let finished = false;

  // sull'orologio vero, non su quello delle animazioni: letto da qui, si ferma col thread
  const shownNow = () => curve((performance.now() - started) / 1000);

  const play = () => {
    const previous = playing;
    const steps = Array.from({ length: FRAMES + 1 }, (_, i) => {
      const from = curve(0);
      const value = from + ((curve(length) - from) * i) / FRAMES;
      const at = i === FRAMES ? length : i ? whenAt(curve, value, length) : 0;
      return { value, offset: at / length };
    });
    const along = (style: (value: number) => string): Keyframe[] =>
      steps.map(({ value, offset }) => ({ offset, transform: style(value) }));
    const first = Math.floor(curve(0) * 100);
    const last = Math.floor(curve(length) * 100 + 1e-6);
    const numbers: Keyframe[] = [];
    for (let n = first; n <= last; n++)
      numbers.push({
        offset: n === first ? 0 : whenAt(curve, n / 100, length) / length,
        transform: `translateY(${-n}em)`,
        easing: "step-end",
      });
    numbers.push({ offset: 1, transform: `translateY(${-last}em)` });
    const timing = { duration: length * 1000, fill: "forwards" as const };
    playing = [
      line.animate(
        along((v) => `scaleX(${v})`),
        timing,
      ),
      pupo.animate(
        along((v) => `translateX(${v * distance}px)`),
        timing,
      ),
      roll.animate(
        along((v) => `rotate(${v * turns * 360}deg)`),
        timing,
      ),
      digits.animate(numbers, timing),
    ];
    for (const a of playing) a.startTime = started;
    for (const a of previous) a.cancel();
  };

  const onResize = () => {
    measure();
    play();
  };
  window.addEventListener("resize", onResize);
  play();

  const complete = () => {
    if (finished || length !== LONGEST || loadProgress() < 1) return;
    const now = shownNow();
    const speed =
      (now - creep((performance.now() - started) / 1000 - 0.05)) / 0.05;
    ({ curve, seconds: length } = finale(now, speed));
    started = performance.now();
    play();
  };
  // i compiti si aprono uno dopo l'altro: "tutto pronto" vale solo a pagina letta
  let read = document.readyState !== "loading";
  let queued = 0;
  const check = () => {
    queued = 0;
    if (read) complete();
  };
  const ask = () => {
    if (!queued) queued = requestAnimationFrame(check);
  };
  if (!read)
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        read = true;
        ask();
      },
      { once: true },
    );
  const stopListening = onLoadProgress(ask);
  ask();

  const tick = () => {
    const shown = shownNow();
    if (shown >= 1) finish();
    else if (shown > 0.04) setState("elettrico");
  };
  gsap.ticker.add(tick);

  function setState(state: "ciao" | "elettrico" | "coccole") {
    if (pupo && pupo.dataset.state !== state) pupo.dataset.state = state;
  }

  function finish() {
    if (finished) return;
    finished = true;
    stopListening();
    gsap.ticker.remove(tick);
    setState("coccole");
    if (!reduced && hop) {
      gsap
        .timeline()
        .to(hop, {
          scaleY: 0.82,
          scaleX: 1.12,
          duration: 0.12,
          ease: "power2.in",
        })
        .to(hop, {
          y: "-34%",
          scaleY: 1.08,
          scaleX: 0.94,
          duration: 0.28,
          ease: "power2.out",
        })
        .to(hop, {
          y: 0,
          scaleY: 1,
          scaleX: 1,
          duration: 0.5,
          ease: "bounce.out",
        });
    }
    if (actions) {
      actions.hidden = false;
      actions.getBoundingClientRect();
    }
    root?.classList.add("is-done");
    if (status)
      status.textContent = "Sito pronto: scegli se entrare con l'audio o senza";
  }

  let entering = false;
  let handFocus = false;
  for (const button of root.querySelectorAll<HTMLElement>(
    "[data-preloader-enter]",
  )) {
    button.addEventListener("click", () => {
      if (!finished || entering) return;
      entering = true;
      const withSound = button.dataset.preloaderEnter === "sound";
      setSound(withSound);
      if (withSound) playEnter();
      leave();
    });
  }

  function leave() {
    if (!root || !actions || !line || !hop) return;
    gsap.ticker.remove(tick);
    handFocus = root.contains(document.activeElement);
    actions.inert = true;

    if (reduced) {
      gsap.to(root, {
        opacity: 0,
        duration: 0.45,
        ease: "power1.out",
        onStart: reveal,
        onComplete: cleanup,
      });
      return;
    }

    const [top, bottom] = halves;
    gsap
      .timeline({ onComplete: cleanup })
      .to(actions, { opacity: 0, y: 8, duration: 0.25, ease: "power2.in" }, 0)
      .to(count, { opacity: 0, duration: 0.25, ease: "power2.in" }, 0)
      .to(
        hop,
        {
          y: "-60%",
          scale: 0.7,
          opacity: 0,
          duration: 0.4,
          ease: "back.in(2)",
        },
        0,
      )
      .to(halves, { "--seam": 1, duration: 0.45, ease: "power3.inOut" }, 0.15)
      .set(line, { opacity: 0 }, 0.6)
      .add(reveal, 0.6)
      .to(top, { yPercent: -100, duration: 1.05, ease: "power4.inOut" }, 0.6)
      .to(bottom, { yPercent: 100, duration: 1.05, ease: "power4.inOut" }, 0.6);
  }

  function reveal() {
    root?.classList.add("is-leaving");
    html.classList.remove("is-preloading");
    for (const el of covered) el.inert = false;
    if (handFocus) {
      const start = document.querySelector<HTMLElement>("main h1");
      if (start) {
        start.tabIndex = -1;
        start.focus({ preventScroll: true });
      }
    }
    window.dispatchEvent(new CustomEvent("site:enter"));
  }

  function cleanup() {
    window.removeEventListener("resize", onResize);
    root?.remove();
  }
}

function trackFirstScreen(root: HTMLElement) {
  const dom = loadTask("dom", 0.5);
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", dom.done, { once: true });
  else dom.done();

  const fonts = loadTask("font", 1);
  const faces = [
    '800 1em "Bricolage Grotesque Variable"',
    '300 1em "MuseoModerno Variable"',
    '400 1em "MuseoModerno Variable"',
    '500 1em "MuseoModerno Variable"',
  ];
  let loaded = 0;
  Promise.allSettled(
    faces.map((face) =>
      document.fonts.load(face).finally(() => {
        fonts.progress(++loaded / (faces.length + 1));
      }),
    ),
  )
    .then(() => document.fonts.ready)
    .then(fonts.done, fonts.done);

  const images = [...document.images].filter(
    (img) =>
      !root.contains(img) &&
      img.loading !== "lazy" &&
      img.getBoundingClientRect().top < window.innerHeight * 1.2,
  );
  const decode = loadTask("immagini", 1);
  if (!images.length) decode.done();
  let decoded = 0;
  for (const img of images) {
    img
      .decode()
      .catch(() => {
        // immagine rotta: non deve bloccare l'ingresso
      })
      .finally(() => decode.progress(++decoded / images.length));
  }

  const page = loadTask("pagina", 1);
  if (document.readyState === "complete") page.done();
  else window.addEventListener("load", page.done, { once: true });
}

function simulateSlowNetwork() {
  const seconds = Number(new URLSearchParams(location.search).get("lento"));
  if (!seconds) return;
  const task = loadTask("prova-rete-lenta", 6, (seconds + 5) * 1000);
  const start = performance.now();
  const step = () => {
    const t = (performance.now() - start) / 1000 / seconds;
    task.progress(t);
    if (t < 1) window.setTimeout(step, 250);
  };
  step();
}
