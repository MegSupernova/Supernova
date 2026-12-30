import gsap from "gsap";
import { revealLine, waveTitle } from "../../scripts/reveal";
import { namePose, type Room } from "./pose";

/** Secondi da una skill all'altra: prima l'elenco comincia a uscire, poi si gira */
const LEAVE = 0.45;
const SPIN = 1.9;
export const TURN = LEAVE + SPIN;

/**
 * Le skill a schermo intero, una alla volta. Se ogni pannello ci sta (`fits`) la sezione passa in `host`
 * e la muove chi la crea; altrimenti, o col movimento ridotto, resta in `flow`: fasce che si scorrono.
 */
export function createSkillSlides(
  root: HTMLElement,
  host: HTMLElement,
  flow: HTMLElement,
  onFit: (fits: boolean) => void,
) {
  const panels = [
    ...root.querySelectorAll<HTMLElement>("[data-slides-panel]"),
  ].map((panel) => {
    const part = (name: string) => [
      ...panel.querySelectorAll<HTMLElement>(`[data-slides-${name}]`),
    ];
    return {
      panel,
      name: part("name")[0],
      body: part("body")[0],
      number: part("number")[0],
      dot: part("dot")[0],
      line: part("line")[0],
      words: part("word"),
      rows: part("row"),
      w: 0,
      h: 0,
    };
  });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const room: Room = { width: 0, top: 0, bottom: 0, gap: 0 };
  const state = { at: 0 };
  let fits = false;
  /** Rimettono al loro posto le parti in movimento */
  const undo: (() => void)[] = [];
  const halt = () => {
    for (const back of undo.splice(0)) back();
  };
  const track = (i: number, play: gsap.core.Timeline, restore?: () => void) => {
    undo.push(() => {
      play.kill();
      restore?.();
      const { number, dot, line, rows } = panels[i];
      gsap.set([number, dot, line, ...rows], { clearProps: "all" });
    });
  };

  function draw() {
    panels.forEach(({ panel, name, w, h }, i) => {
      const x = i - state.at;
      panel.style.transform = `translateX(${x * room.width}px)`;
      const pose = namePose(x, w, h, room);
      name.style.transform = `translate(${pose.x}px, ${pose.y}px) rotate(${pose.angle}deg)`;
    });
  }

  /** Numero, pallino, linea e poi le voci. Il nome entra a onda solo se non sta già girando */
  function enter(i: number, delay: number, named: boolean) {
    const { number, dot, line, rows, words } = panels[i];
    const waves = [number, ...(named ? words : [])].map((el) =>
      waveTitle(el, { aria: "none" }),
    );
    const play = gsap.timeline({ delay });
    // le parole del nome una dietro l'altra, il numero insieme alla prima
    waves.forEach(({ tween }, k) => {
      play.add(tween, k > 1 ? waves[1].length : 0);
    });
    play
      .from(dot, { scale: 0, duration: 0.6, ease: "back.out(2.2)" }, 0.25)
      .from(line, { scaleX: 0, duration: 1.1, ease: "power2.inOut" }, 0.45);
    rows.forEach((row, k) => {
      play.add(revealLine(row), 1 + k * 0.1);
    });
    track(i, play, () => {
      for (const { restore } of waves) restore();
    });
  }

  /** L'entrata al contrario, più svelta: le voci dall'ultima, la linea, il pallino, il numero */
  function leave(i: number) {
    halt();
    const { number, dot, line, rows } = panels[i];
    const play = gsap
      .timeline({ defaults: { duration: 0.3, ease: "power2.in" } })
      .to([...rows].reverse(), { opacity: 0, y: 30, stagger: 0.05 }, 0)
      .to(line, { scaleX: 0, duration: 0.5, ease: "power2.inOut" }, 0.2)
      .to(dot, { scale: 0 }, 0.5)
      .to(number, { opacity: 0, y: 8 }, 0.5);
    track(i, play);
  }

  const plain = () => {
    halt();
    for (const { panel, name } of panels)
      for (const e of [panel, name]) e.removeAttribute("style");
  };
  const unpin = () => {
    root.classList.remove("is-pinned");
    if (root.parentElement !== flow) flow.append(root);
  };

  function measure() {
    plain();
    const was = fits;
    if (!reduced.matches) {
      if (root.parentElement !== host) host.append(root);
      root.classList.add("is-pinned");
    }
    fits = !reduced.matches && read();
    if (fits) draw();
    else unpin();
    if (was !== fits) onFit(fits);
  }
  function read() {
    const css = getComputedStyle(root);
    const height = root.offsetHeight;
    room.width = root.offsetWidth;
    room.top = Number.parseFloat(css.paddingTop);
    room.bottom = height - Number.parseFloat(css.paddingBottom);
    room.gap = Number.parseFloat(css.paddingLeft);
    const tall = height > room.width;
    // senza larghezza (pannello nascosto) nessun nome ci sta
    return panels.every((p) => {
      p.w = p.name.offsetWidth;
      p.h = p.name.offsetHeight;
      const end = p.body.offsetTop + p.body.offsetHeight;
      return (
        p.w <= room.bottom - room.top &&
        p.w <= (tall ? room.width - room.gap * 2 : room.width / 2) &&
        end <= room.bottom - (tall ? p.h + 12 : 0)
      );
    });
  }

  const watch = new ResizeObserver(measure);
  watch.observe(host);
  let gone = false;
  document.fonts.ready.then(() => {
    if (!gone) measure();
  });
  reduced.addEventListener("change", measure);

  return {
    count: panels.length,
    get fits() {
      return fits;
    },
    enter,
    leave,
    halt,
    /** Subito su un pannello, già tutto al suo posto */
    show(i: number) {
      halt();
      state.at = i;
      if (fits) draw();
    },
    turn(i: number) {
      leave(Math.round(state.at));
      enter(i, LEAVE + SPIN * 0.62, false);
      const spin = gsap.to(state, {
        at: i,
        delay: LEAVE,
        duration: SPIN,
        ease: "sine.inOut",
        onUpdate: draw,
      });
      undo.push(() => spin.kill());
    },
    focus(i: number) {
      panels[i].name.focus({ preventScroll: true });
    },
    dispose() {
      gone = true;
      plain();
      unpin();
      watch.disconnect();
      reduced.removeEventListener("change", measure);
    },
  };
}
