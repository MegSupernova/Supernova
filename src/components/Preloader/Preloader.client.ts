import gsap from "gsap";
import { getLenis } from "../../scripts/lenis";
import {
  expectTask,
  loadProgress,
  loadTask,
  onLoadProgress,
} from "../../scripts/loading";
import { playEnter, setSound } from "../../scripts/sound";

declare global {
  interface Window {
    /** Il preloader è partito (lo script in linea non deve più toglierlo) */
    __preloader?: boolean;
  }
}

/** Velocità della linea (frazione al secondo): anche da cache si vede correre */
const SPEED = 0.9;
/** Durata minima di un tratto (s): i piccoli passi non scattano */
const MIN_SEGMENT = 0.35;
/** Rallenta arrivando al valore raggiunto, senza ripartire da fermo */
const SEGMENT_EASE = "cubic-bezier(0.3, 0.55, 0.4, 1)";

/**
 * Preloader: legge l'avanzamento reale (loading.ts), lo mostra con la linea e
 * il pupo, aspetta la scelta dell'audio e apre il sito.
 * Linea, pupo e rotolamento sono animazioni Web Animations su transform: le
 * esegue il compositore, quindi non si fermano se il thread principale è
 * occupato (three.js, shader, decodifica delle immagini).
 */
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
  const track = root.querySelector<HTMLElement>("[data-preloader-track]");
  const roll = root.querySelector<HTMLElement>("[data-preloader-roll]");
  const halves = root.querySelectorAll<HTMLElement>("[data-preloader-half]");
  if (!pupo || !hop || !roll || !actions || !status || !line) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- il sito sotto è fermo e non raggiungibile da tastiera ----
  getLenis()?.stop();
  const covered = [
    ...document.querySelectorAll<HTMLElement>("body > header"),
    ...[...(root.parentElement?.children ?? [])].filter(
      (el): el is HTMLElement => el !== root && el instanceof HTMLElement,
    ),
  ];
  for (const el of covered) el.inert = true;

  // il pupo apre il suo compito poco dopo: il posto si tiene da subito, altrimenti la media
  // parte alta e poi si ferma ad aspettarlo
  expectTask("pupo", 5);
  trackFirstScreen(root);
  if (import.meta.env.DEV) simulateSlowNetwork();

  // ---- avanzamento mostrato: insegue quello reale, senza mai tornare indietro ----
  // il pupo rotola: l'angolo segue la strada fatta, non il tempo; giri interi
  // su tutto il percorso, così al 100% arriva dritto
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

  // un tratto alla volta, da dove si è arrivati al nuovo valore reale
  let from = 0;
  let to = 0;
  let segment: Animation[] = [];
  let finished = false;

  // Il compositore va avanti anche quando il thread principale è bloccato (scena 3D, shader),
  // l'orologio delle animazioni letto da qui no: senza rimetterlo all'ora vera il tratto
  // nuovo partirebbe più indietro di quello che si vede, e la linea sembrerebbe ricominciare.
  const catchUp = () => {
    for (const a of segment)
      if (a.startTime != null && a.playState === "running")
        a.currentTime = performance.now() - Number(a.startTime);
  };
  const shownNow = () => {
    const progress = segment[0]?.effect?.getComputedTiming().progress;
    return progress == null ? to : from + (to - from) * progress;
  };

  const run = (target: number) => {
    catchUp();
    from = Math.max(from, shownNow());
    to = target;
    const timing: KeyframeAnimationOptions = {
      duration: Math.max(MIN_SEGMENT, (to - from) / SPEED) * 1000,
      easing: SEGMENT_EASE,
      fill: "forwards",
    };
    const previous = segment;
    segment = [
      line.animate(
        [{ transform: `scaleX(${from})` }, { transform: `scaleX(${to})` }],
        timing,
      ),
      pupo.animate(
        [
          { transform: `translateX(${from * distance}px)` },
          { transform: `translateX(${to * distance}px)` },
        ],
        timing,
      ),
      roll.animate(
        [
          { transform: `rotate(${from * turns * 360}deg)` },
          { transform: `rotate(${to * turns * 360}deg)` },
        ],
        timing,
      ),
    ];
    for (const animation of previous) animation.cancel();
    const current = segment;
    current[0].finished
      .then(() => {
        if (current === segment && to >= 1 && !finished) finish();
      })
      .catch(() => {}); // tratto sostituito da uno nuovo
  };

  const onResize = () => {
    measure();
    run(to);
  };
  window.addEventListener("resize", onResize);

  // un tratto nuovo al massimo per frame, all'inizio del frame: chi avvisa sta spesso per
  // bloccare il thread, e il tratto resterebbe in attesa
  let queued = 0;
  const follow = () => {
    queued = 0;
    const target = Math.min(1, loadProgress());
    if (target > to && !finished) run(target);
  };
  const stopListening = onLoadProgress(() => {
    if (!queued) queued = requestAnimationFrame(follow);
  });
  queued = requestAnimationFrame(follow);

  // lo sticker arruffato appena parte (solo lettura, nessuno stile per frame)
  const tick = () => {
    const shown = shownNow();
    if (shown > 0.04 && shown < 1) setState("elettrico");
  };
  gsap.ticker.add(tick);

  function setState(state: "ciao" | "elettrico" | "coccole") {
    if (pupo && pupo.dataset.state !== state) pupo.dataset.state = state;
  }

  // ---- 100%: il pupo è felice, compaiono le due scelte ----
  function finish() {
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
    // le scelte entrano nella pagina solo ora (prima sono `hidden`: né visibili
    // né raggiungibili, anche senza stili); un frame dopo parte la transizione
    if (actions) {
      actions.hidden = false;
      actions.getBoundingClientRect();
    }
    root?.classList.add("is-done");
    if (status)
      status.textContent = "Sito pronto: scegli se entrare con l'audio o senza";
  }

  // ---- la scelta: con o senza audio, poi si entra ----
  let entering = false;
  // il focus era su una delle scelte (tastiera, screen reader): all'uscita va passato
  let handFocus = false;
  for (const button of root.querySelectorAll<HTMLElement>(
    "[data-preloader-enter]",
  )) {
    button.addEventListener("click", () => {
      if (!finished || entering) return;
      entering = true;
      // dentro il gesto dell'utente: il browser lascia partire l'audio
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
      // le scelte si fanno da parte
      .to(actions, { opacity: 0, y: 8, duration: 0.25, ease: "power2.in" }, 0)
      // il pupo salta via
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
      // la linea attraversa tutto lo schermo
      .to(halves, { "--seam": 1, duration: 0.45, ease: "power3.inOut" }, 0.15)
      .set(line, { opacity: 0 }, 0.6)
      // e lo apre: le due metà si separano lungo la linea
      .add(reveal, 0.6)
      .to(top, { yPercent: -100, duration: 1.05, ease: "power4.inOut" }, 0.6)
      .to(bottom, { yPercent: 100, duration: 1.05, ease: "power4.inOut" }, 0.6);
  }

  // il sito parte: la hero entra (vedi Hero.scss e Stage.scss) e lo scroll si sblocca
  function reveal() {
    root?.classList.add("is-leaving");
    // il nome dell'header: al centro durante il caricamento, sui telefoni poi
    // va a sinistra; scivola invece di saltare
    const brand = document.querySelector<HTMLElement>(".Header__Brand");
    const from = brand?.getBoundingClientRect().left ?? 0;
    html.classList.remove("is-preloading");
    if (brand && !reduced) {
      const shift = from - brand.getBoundingClientRect().left;
      if (Math.abs(shift) > 1)
        gsap.from(brand, {
          x: shift,
          duration: 1.05,
          ease: "power4.inOut",
          clearProps: "transform",
        });
    }
    for (const el of covered) el.inert = false;
    // il bottone premuto sta per sparire: chi usa tastiera o screen reader
    // riparte dal titolo della pagina, non dal fondo del documento
    if (handFocus) {
      const start = document.querySelector<HTMLElement>("main h1");
      if (start) {
        start.tabIndex = -1;
        start.focus({ preventScroll: true });
      }
    }
    // il prato si sta ancora preparando (dispositivi lenti): si scorre appena c'è,
    // il pupo non deve cadere nel vuoto
    if (html.classList.contains("is-growing"))
      window.addEventListener("world:grown", () => getLenis()?.start(), {
        once: true,
      });
    else getLenis()?.start();
    window.dispatchEvent(new CustomEvent("site:enter"));
  }

  function cleanup() {
    window.removeEventListener("resize", onResize);
    root?.remove();
  }
}

/**
 * Compiti della prima schermata: pagina, font, immagini visibili.
 * Il pupo 3D apre il suo (Pupo.client.ts).
 */
function trackFirstScreen(root: HTMLElement) {
  // pagina letta
  const dom = loadTask("dom", 0.5);
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", dom.done, { once: true });
  else dom.done();

  // font: i tagli usati dalla prima schermata, poi tutto quello che è in corso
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

  // immagini e SVG della prima schermata, decodificate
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

  // tutte le risorse della pagina (CSS, script, immagini)
  const page = loadTask("pagina", 1);
  if (document.readyState === "complete") page.done();
  else window.addEventListener("load", page.done, { once: true });
}

/**
 * Solo in sviluppo: `?lento=8` aggiunge un compito che finisce in 8 secondi,
 * per provare il preloader come su una connessione lenta (sparisce nella build).
 */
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
