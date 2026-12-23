import { getLenis } from "../../scripts/lenis";

/*
 * Caduta del pupo: dalla hero al pavimento della sezione sotto (Landing).
 *
 * Lo scroll è solo il grilletto. Al primo scroll verso il basso la sequenza parte e va
 * avanti da sola, anche se l'utente smette di scorrere: un piccolo distacco, la caduta
 * con gravità e un filo di resistenza dell'aria, l'impatto su un contatto morbido
 * (molla + smorzatore: il corpo si schiaccia invece di fermarsi di colpo), due o tre
 * rimbalzi sempre più bassi e l'assestamento sotto il proprio peso.
 *
 * Un solo sistema di coordinate: la pagina, in px. Il pavimento è un elemento vero
 * della sezione ([data-pupo-floor]); il pupo (lo stesso canvas della hero) si sposta con
 * una trasformazione CSS e rimpicciolisce piano mentre cade. La camera è lo scroll:
 * durante la caduta lo guida questa sequenza (input dell'utente fermo), poi torna libero.
 *
 * Fisica a passo fisso (240 Hz) con interpolazione: deterministica e indipendente dal
 * frame rate. Nessuna dipendenza da three.js: funziona anche prima che il 3D sia caricato.
 * Il 3D (Pupo.scene) legge `update()` a ogni frame per deformare corpo, pelo e viso.
 */

/** Raggio (in raggi del corpo) che riempie mezzo riquadro: è SUBJECT_RADIUS di Pupo.scene */
export const FRAME_RADIUS = 1.45;
/** La camera punta 0,05 sotto il centro del corpo: il corpo sta un filo sopra il centro */
const BODY_LIFT = 0.05 / FRAME_RADIUS;
/** Raggio di contatto: corpo + la parte di pelo che non si schiaccia (il pelo arriva a 1,12) */
const CONTACT = 1.06;

/** Tempi della sequenza (s dal grilletto) */
const T_CONTACT = 1.1; // primo contatto col pavimento
/** Distacco: sale di un niente (in raggi del corpo) prima di cadere */
const HOP = 0.07;
/** Contatto morbido: pulsazione (rad/s) e smorzamento (restituzione ~0,3) */
const OMEGA = 19;
const ZETA = 0.36;
/** Pavimento a questa altezza dello schermo quando la camera arriva */
const FLOOR_ON_SCREEN = 0.84;
const STEP = 1 / 240;

export type FallPhase =
  | "IDLE" // nella hero
  | "FALL_TRIGGERED"
  | "TAKEOFF"
  | "FREE_FALL"
  | "APPROACH"
  | "IMPACT"
  | "COMPRESSION"
  | "REBOUND"
  | "SETTLING"
  | "LANDED" // sul pavimento: le interazioni riprendono
  | "RETURN"; // si torna su: risale nella hero

export interface FallState {
  phase: FallPhase;
  /** sequenza in corso: carezze, click e trascinamento aspettano */
  busy: boolean;
  /** al suo posto nella hero (galleggia, ombra della hero) */
  home: boolean;
  /** appoggiato a terra: niente galleggiamento */
  grounded: boolean;
  /** velocità verticale in raggi del corpo al secondo (+ verso il basso) */
  speed: number;
  /** pavimento rispetto al centro del corpo, in raggi del corpo (negativo: sotto) */
  floor: number;
  /** posa a terra: il prato è disegnato per quella anche mentre il pupo è in aria */
  land: {
    /** lato del riquadro (px) */
    size: number;
    /** centro del riquadro (px, coordinate della pagina) */
    y: number;
    /** come `floor`, a riposo */
    floor: number;
  };
  /** deformazione verticale del corpo (1 = forma normale, <1 schiacciato) */
  stretch: number;
  /** viso: stupore (occhi aperti) e sorriso (occhi socchiusi, guance su), 0..1 */
  surprise: number;
  smile: number;
  /** piccole rotazioni del corpo (rad) */
  roll: number;
  pitch: number;
  yaw: number;
}

export interface PupoFall {
  /** Avanza la simulazione fino a `now` (ms, performance.now) e aggiorna la pagina */
  update: (now: number) => FallState;
  dispose: () => void;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createPupoFall(stage: HTMLElement): PupoFall | null {
  const trackEl = stage.querySelector<HTMLElement>("[data-pupo-track]");
  const floorEl = stage.querySelector<HTMLElement>("[data-pupo-floor]");
  const shadow = stage.querySelector<HTMLElement>("[data-pupo-shadow]");
  if (!trackEl || !floorEl) return null;
  const track = trackEl;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- misure (px, coordinate della pagina) ---------- */
  const m = {
    size: 0, // lato del riquadro del pupo
    R: 0, // raggio del corpo a scala 1
    rest: 0, // centro del corpo nella hero
    floor: 0, // linea di contatto del pavimento
    landScale: 1, // scala a terra
    Rc: 0, // raggio di contatto a terra
    yLand: 0, // spostamento del centro al primo contatto
    camEnd: 0, // scroll finale
    g: 0, // gravità (px/s²), tarata perché il contatto arrivi a T_CONTACT
    drag: 0, // resistenza dell'aria (1/px)
  };
  const measure = () => {
    const vh = window.innerHeight;
    const sy = window.scrollY;
    m.size = track.offsetWidth;
    m.R = m.size / (2 * FRAME_RADIUS);
    const stageTop = stage.getBoundingClientRect().top + sy;
    m.rest = stageTop + track.offsetTop + m.size / 2 - BODY_LIFT * (m.size / 2);
    m.floor = floorEl.getBoundingClientRect().top + sy;
    // a terra il pupo è più piccolo: ci sta nella sezione con un po' d'aria intorno
    const landDiameter = Math.min(0.44 * vh, 0.78 * window.innerWidth);
    m.landScale = clamp(landDiameter / (2 * 1.12 * m.R), 0.25, 1);
    m.Rc = m.R * m.landScale * CONTACT;
    m.yLand = m.floor - m.rest - m.Rc;
    m.camEnd = Math.max(0, m.floor - FLOOR_ON_SCREEN * vh);
    // velocità limite ben sopra quella raggiunta: l'aria frena appena verso la fine
    const vt = (2.6 * m.yLand) / (T_CONTACT - 0.2);
    m.drag = 1 / (vt * vt);
    m.g = calibrate();
    if (shadow)
      shadow.style.setProperty("--pupo-w", `${2 * m.R * m.landScale}px`);
  };

  /** Accelerazione in aria: gravità meno la resistenza dell'aria */
  const airAccel = (v: number, g: number) => g * (1 - v * Math.abs(v) * m.drag);
  const hopVelocity = (g: number) => -Math.sqrt(2 * g * HOP * m.R);
  /** Gravità tale che, con distacco e aria, il primo contatto arrivi a T_CONTACT */
  function calibrate() {
    const timeTo = (g: number) => {
      let y = 0;
      let v = hopVelocity(g);
      let t = 0;
      while (y < m.yLand && t < 10) {
        v += airAccel(v, g) * STEP;
        y += v * STEP;
        t += STEP;
      }
      return t;
    };
    let lo = 1;
    let hi = 1e5;
    for (let i = 0; i < 40; i++) {
      const mid = Math.sqrt(lo * hi);
      if (timeTo(mid) > T_CONTACT) lo = mid;
      else hi = mid;
    }
    return Math.sqrt(lo * hi);
  }

  /* ---------- stato ---------- */
  let phase: FallPhase = "IDLE";
  let y = 0; // spostamento del centro del corpo dalla hero (px, + in basso)
  let v = 0;
  let prevY = 0;
  let t = 0; // secondi dal grilletto
  let impactT = -1; // primo contatto
  let wasContact = false;
  let bounceTop = 0; // quota più alta raggiunta dall'ultimo distacco (px sopra il contatto)
  let camStart = 0;
  let fallFrom = 0; // quota da cui parte la caduta (0 = dalla hero)
  let fallAgain = false; // mentre risale l'utente è tornato a scendere: ricade
  let dropAsked = false; // il menu ha chiesto di scendere mentre risaliva
  let returnTop = false; // nel ritorno: arrivato in cima, ora si posa
  let locked = false;
  // molle secondarie: deformazione elastica, dondolio laterale, cenno in avanti
  let wob = 0;
  let wobV = 0;
  let roll = 0;
  let rollV = 0;
  let pitch = 0;
  let pitchV = 0;
  let impacts = 0;
  let acc = 0;
  let lastNow = -1;
  let wroteIdle = true;
  const pRest = () => m.g / (OMEGA * OMEGA); // schiacciamento a riposo sotto il proprio peso

  const out: FallState = {
    phase,
    busy: false,
    home: true,
    grounded: false,
    speed: 0,
    floor: -100,
    land: { size: 1, y: 0, floor: -1 },
    stretch: 1,
    surprise: 0,
    smile: 0,
    roll: 0,
    pitch: 0,
    yaw: 0,
  };

  /* ---------- scroll: grilletto e camera ---------- */
  const lenis = () => getLenis();
  const lock = () => {
    if (locked) return;
    locked = true;
    const l = lenis();
    if (l) l.stop();
    else document.documentElement.classList.add("is-scroll-locked");
  };
  const unlock = () => {
    if (!locked) return;
    locked = false;
    const l = lenis();
    if (l) l.start();
    else document.documentElement.classList.remove("is-scroll-locked");
  };
  const setScroll = (px: number) => {
    const l = lenis();
    if (l) l.scrollTo(px, { immediate: true, force: true });
    else window.scrollTo(0, px);
  };

  const settleOnFloor = () => {
    y = m.yLand + pRest();
    prevY = y;
    v = 0;
    wob = wobV = roll = rollV = pitch = pitchV = 0;
    phase = "LANDED";
  };

  const trigger = () => {
    measure();
    if (reducedMotion.matches) {
      // niente caduta: è già a terra, la pagina scorre normalmente
      settleOnFloor();
      write();
      return;
    }
    const phaseBefore = phase;
    phase = "FALL_TRIGGERED";
    t = 0;
    impactT = -1;
    impacts = 0;
    wasContact = false;
    fallAgain = dropAsked = false;
    camStart = window.scrollY;
    if (phaseBefore === "RETURN") {
      // ricade da dov'è: lo slancio verso l'alto si smorza e la gravità lo riprende
      v *= 0.35;
    } else {
      y = prevY = 0;
      // la pagina è già scesa di molto (scroll veloce): il distacco non si vedrebbe,
      // cade subito, così entra dall'alto dello schermo
      v = camStart > 0.3 * window.innerHeight ? 0 : hopVelocity(m.g);
    }
    fallFrom = y;
    lock();
    phase = "TAKEOFF";
    loop();
  };

  const startReturn = () => {
    measure();
    if (reducedMotion.matches) {
      phase = "IDLE";
      y = prevY = v = 0;
      write();
      return;
    }
    phase = "RETURN";
    returnTop = false;
    fallAgain = false;
    t = 0;
    // salto verso l'alto: arriva fermo, in cima, al suo posto nella hero
    v = -Math.sqrt(2 * m.g * Math.max(0, y));
    loop();
  };

  /** Cade, anche se lo scroll è arrivato in fondo in un colpo solo. Solo se la pagina è
   *  andata ben oltre il pavimento (ancora, tasto Fine) la caduta non si vedrebbe */
  const fallOrSettle = (sy: number) => {
    if (sy > m.camEnd + 0.5 * window.innerHeight) {
      settleOnFloor();
      write();
    } else trigger();
  };
  const returnIfAbove = (sy: number) => {
    if (sy < m.camEnd - 0.6 * window.innerHeight) startReturn();
  };

  /** Discesa chiesta da un comando (menu): la stessa caduta che parte con lo scroll */
  const onDrop = (e: Event) => {
    measure();
    // `now`: già a terra, senza caduta (in sviluppo, ricaricando dentro una stanza)
    if ((e as CustomEvent<{ now?: boolean } | null>).detail?.now) {
      settleOnFloor();
      write();
      setScroll(m.camEnd);
      return;
    }
    if (phase === "IDLE") {
      fallOrSettle(window.scrollY);
      if (reducedMotion.matches) setScroll(m.camEnd);
    } else if (phase === "RETURN") dropAsked = true;
    else if (phase === "LANDED") {
      const l = lenis();
      if (l) l.scrollTo(m.camEnd, { duration: 0.8 });
      else window.scrollTo(0, m.camEnd);
    }
  };
  window.addEventListener("pupo:drop", onDrop);

  /** Di nuovo nella hero in un colpo, senza risalita (la pagina è coperta da una dissolvenza) */
  const onHome = () => {
    unlock();
    phase = "IDLE";
    y = prevY = yDraw = v = 0;
    wob = wobV = roll = rollV = pitch = pitchV = 0;
    fallAgain = dropAsked = false;
    impactT = -1;
    write();
    setScroll(0);
  };
  window.addEventListener("pupo:home", onHome);

  let lastScrollY = window.scrollY;
  const onScroll = () => {
    const sy = window.scrollY;
    const delta = sy - lastScrollY;
    lastScrollY = sy;
    if (phase === "IDLE" && delta > 0 && sy > 2) {
      // (sy > 2: il rimbalzo elastico in cima alla pagina non è uno scroll verso il basso)
      measure();
      if (document.documentElement.classList.contains("is-preloading")) {
        // il browser ripristina la posizione sotto il preloader: è già a terra
        if (sy > m.camEnd * 0.5) {
          settleOnFloor();
          write();
        }
      } else fallOrSettle(sy);
    } else if (phase === "RETURN" && delta !== 0) {
      fallAgain = delta > 0 && sy > 2;
    } else if (phase === "LANDED") returnIfAbove(sy);
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  const onResize = () => {
    // finestra più bassa: il browser ha già accorciato lo scroll al nuovo fondo pagina
    const end = document.documentElement.scrollHeight - window.innerHeight;
    const wasThere = Math.abs(window.scrollY - Math.min(m.camEnd, end)) < 4;
    measure();
    if (phase === "LANDED") {
      settleOnFloor();
      // era sul prato: ci resta anche con la nuova altezza
      // (scroll nativo: Lenis qui ha ancora il limite di prima)
      if (wasThere) window.scrollTo(0, m.camEnd);
    }
    write();
  };
  // la finestra avvisa prima del disegno: la pagina è già al suo posto quando si ridisegna.
  // (sul telefono la barra del browser cambia la finestra, non la sezione: non conta)
  let stageW = stage.offsetWidth;
  let stageH = stage.offsetHeight;
  const onWindow = () => {
    if (stage.offsetWidth === stageW && stage.offsetHeight === stageH) return;
    stageW = stage.offsetWidth;
    stageH = stage.offsetHeight;
    onResize();
  };
  window.addEventListener("resize", onWindow);
  const ro = new ResizeObserver(onResize);
  ro.observe(stage);

  /* ---------- simulazione ---------- */
  const step = (dt: number) => {
    t += dt;
    if (phase === "RETURN") {
      if (!returnTop && v < 0) {
        v += m.g * dt;
        y += v * dt;
      } else {
        // in cima: si sistema al suo posto con una molla morbida
        returnTop = true;
        const k = 70;
        v += (-k * y - 2 * 0.75 * Math.sqrt(k) * v) * dt;
        y += v * dt;
        if (Math.abs(y) < 0.5 && Math.abs(v) < 5) {
          y = v = 0;
          phase = "IDLE";
        }
      }
      return;
    }

    const p = y - m.yLand; // compressione contro il pavimento (px)
    const contact = p > 0;
    let a = contact ? m.g : airAccel(v, m.g);
    if (contact) a += -OMEGA * OMEGA * p - 2 * ZETA * OMEGA * v;
    v += a * dt;
    y += v * dt;

    // eventi di contatto: le molle secondarie ricevono l'energia dell'impatto
    if (contact && !wasContact) {
      const vN = v / m.Rc; // raggi al secondo
      if (impactT < 0) impactT = t;
      impacts++;
      const side = impacts % 2 ? 1 : -1;
      rollV += side * clamp(vN * 0.09, 0, 0.5);
      pitchV += clamp(vN * 0.12, 0, 0.7);
    }
    if (!contact && wasContact && v < 0) {
      // si stacca: il corpo si allunga per un attimo (recupero elastico)
      wobV += clamp((-v / m.Rc) * 0.9, 0, 2.5);
      bounceTop = 0;
    }
    if (!contact) bounceTop = Math.max(bounceTop, -p);
    wasContact = contact;

    // molla della deformazione (come la schiacciata del click), dondolio, cenno
    wobV += (-170 * wob - 7 * wobV) * dt;
    wob += wobV * dt;
    rollV += (-45 * roll - 3.2 * rollV) * dt;
    roll += rollV * dt;
    pitchV += (-55 * pitch - 4.5 * pitchV) * dt;
    pitch += pitchV * dt;

    // fasi
    switch (phase) {
      case "TAKEOFF":
        if (v > 0) phase = "FREE_FALL";
        break;
      case "FREE_FALL":
        if (m.yLand - y < m.Rc) phase = "APPROACH";
        break;
      case "APPROACH":
        if (contact) phase = "IMPACT";
        break;
      case "IMPACT":
        phase = "COMPRESSION";
        break;
      case "COMPRESSION":
        if (v <= 0) phase = "REBOUND";
        break;
      case "REBOUND":
        // rimbalzi ormai di un paio di pixel (o finiti): si assesta
        if (
          (contact && impacts > 1 && bounceTop < 0.02 * m.Rc) ||
          t - impactT > 0.8
        )
          phase = "SETTLING";
        break;
      case "SETTLING":
        if (
          t - impactT > 0.9 &&
          Math.abs(v) < 4 &&
          Math.abs(p - pRest()) < 0.6 &&
          Math.abs(wob) < 0.002 &&
          Math.abs(roll) < 0.002
        ) {
          settleOnFloor();
        }
        break;
    }
  };

  /* ---------- uscita: pagina (trasformazione, ombra, camera) e stato per il 3D ---------- */
  const scaleAt = (yy: number) =>
    1 + (m.landScale - 1) * smoothstep(0.05, 0.85, yy / m.yLand);

  let yDraw = 0;
  function write() {
    if (phase === "IDLE") {
      if (!wroteIdle) {
        track.style.transform = "";
        if (shadow) shadow.style.opacity = "0";
        wroteIdle = true;
      }
      return;
    }
    wroteIdle = false;
    const s = scaleAt(yDraw);
    track.style.transform = `translate3d(0, ${yDraw.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;

    // camera: durante la caduta scende insieme al pupo (in proporzione al tratto fatto),
    // così l'accelerazione si sente e il pavimento sale incontro; poi si ferma
    if (locked && phase !== "RETURN") {
      // dal primo contatto la camera è arrivata: i rimbalzi non la muovono
      const u =
        impactT >= 0
          ? 1
          : clamp((yDraw - fallFrom) / (m.yLand - fallFrom), 0, 1);
      setScroll(camStart + (m.camEnd - camStart) * u);
      // la pagina torna libera poco dopo l'impatto: i rimbalzi continuano da soli
      if (impactT >= 0 && t - impactT > 0.45) unlock();
    }

    // ombra sul pavimento: lontano piccola, chiara e sfumata; vicino grande e netta;
    // all'impatto si allarga con lo schiacciamento
    if (shadow) {
      const gap = Math.max(0, m.yLand - yDraw) / m.Rc; // altezza da terra, in raggi
      const press = clamp((yDraw - m.yLand) / m.Rc, 0, 0.4);
      const near = Math.exp(-0.7 * gap);
      shadow.style.opacity = (0.7 * near).toFixed(3);
      shadow.style.transform = `translate(-50%, -50%) scale(${(
        (0.45 + 0.55 * near) * (1 + 0.45 * press)
      ).toFixed(4)}, ${((0.6 + 0.4 * near) * (1 + 0.2 * press)).toFixed(4)})`;
      shadow.style.filter = `blur(${(2 + 16 * (1 - near)).toFixed(1)}px)`;
    }
  }

  const update = (now: number) => {
    if (lastNow < 0) lastNow = now;
    const elapsed = clamp((now - lastNow) / 1000, 0, 0.1);
    lastNow = now;
    const moving = phase !== "IDLE" && phase !== "LANDED";
    if (moving && elapsed > 0) {
      acc += elapsed;
      while (acc >= STEP) {
        prevY = y;
        step(STEP);
        acc -= STEP;
      }
      // interpolazione tra gli ultimi due passi: niente scatti tra fisica e frame
      yDraw = prevY + (y - prevY) * (acc / STEP);
      // lo scroll può aver cambiato direzione durante la sequenza
      if (phase === "LANDED") returnIfAbove(window.scrollY);
      else if ((fallAgain || dropAsked) && y < 0.6 * m.yLand)
        fallOrSettle(window.scrollY);
    } else {
      acc = 0;
      yDraw = y;
    }
    write();

    // stato per il 3D
    const sNow = scaleAt(yDraw);
    const px = m.R * sNow; // px per raggio del corpo
    const p = (yDraw - m.yLand) / m.Rc;
    const airborne =
      phase === "TAKEOFF" || phase === "FREE_FALL" || phase === "APPROACH";
    const speedN = px > 0 ? v / px : 0;
    const airN = airborne ? clamp(speedN / 5, -1, 1) : 0;
    out.phase = phase;
    out.busy = moving;
    out.home = phase === "IDLE";
    out.grounded = phase !== "IDLE" && phase !== "RETURN" && !airborne;
    out.speed = moving ? speedN : 0;
    out.floor =
      phase === "IDLE" || px <= 0 ? -100 : -(m.floor - (m.rest + yDraw)) / px;
    const yRest = m.yLand + pRest();
    out.land.size = m.size * m.landScale;
    out.land.y = m.rest + BODY_LIFT * (m.size / 2) + yRest;
    out.land.floor = -(m.floor - (m.rest + yRest)) / (m.R * m.landScale);
    const squash = clamp(p, 0, 0.4);
    out.stretch =
      (1 - 0.5 * squash) * (1 + wob) * (1 + 0.06 * Math.max(0, airN));

    // viso: stupore al distacco e in caduta, occhi stretti all'impatto,
    // poi un sorriso sereno che si spegne piano
    const sinceImpact = impactT >= 0 ? t - impactT : -1;
    if (phase === "TAKEOFF") out.surprise = smoothstep(0, 0.15, t) * 0.8;
    else if (phase === "FREE_FALL") out.surprise = 0.55;
    else if (phase === "APPROACH") out.surprise = 0.8;
    else out.surprise = 0;
    out.smile =
      sinceImpact < 0 || phase === "RETURN"
        ? 0
        : Math.max(
            0.8 * Math.exp(-sinceImpact / 0.3),
            0.35 * (1 - smoothstep(1.6, 4.5, sinceImpact)),
          );

    // in aria: oscilla appena e gira piano su se stesso; a terra le molle dell'impatto
    const sway = airborne ? Math.abs(airN) : 0;
    out.roll = roll + 0.05 * sway * Math.sin(t * 2.7);
    out.pitch = pitch;
    out.yaw = 0.14 * sway * Math.sin(t * 1.3 + 0.4);
    return out;
  };

  // la sequenza ha il suo battito finché è in corso (il 3D, se c'è, avanza la stessa fisica
  // nello stesso frame: update è idempotente rispetto al tempo)
  let raf = 0;
  function loop() {
    if (raf) return;
    lastNow = performance.now();
    const tick = () => {
      update(performance.now());
      raf = out.busy ? requestAnimationFrame(tick) : 0;
    };
    raf = requestAnimationFrame(tick);
  }

  // refresh a metà pagina o arrivo da un'ancora: il pupo è già a terra
  measure();
  if (window.scrollY > m.camEnd * 0.5) {
    settleOnFloor();
    write();
  }

  return {
    update,
    dispose() {
      cancelAnimationFrame(raf);
      unlock();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pupo:drop", onDrop);
      window.removeEventListener("pupo:home", onHome);
      window.removeEventListener("resize", onWindow);
      ro.disconnect();
    },
  };
}
