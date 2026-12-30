import { getLenis } from "../../scripts/lenis";

export const FRAME_RADIUS = 1.45;
const BODY_LIFT = 0.05 / FRAME_RADIUS;
const CONTACT = 1.06;

const T_CONTACT = 1.1;
const HOP = 0.07;
const OMEGA = 19;
const ZETA = 0.36;
const FLOOR_ON_SCREEN = 0.84;
const STEP = 1 / 240;

export type FallPhase =
  | "IDLE"
  | "FALL_TRIGGERED"
  | "TAKEOFF"
  | "FREE_FALL"
  | "APPROACH"
  | "IMPACT"
  | "COMPRESSION"
  | "REBOUND"
  | "SETTLING"
  | "LANDED"
  | "RETURN";

export interface FallState {
  phase: FallPhase;
  busy: boolean;
  home: boolean;
  grounded: boolean;
  speed: number;
  floor: number;
  land: {
    size: number;
    y: number;
    floor: number;
  };
  stretch: number;
  surprise: number;
  smile: number;
  roll: number;
  pitch: number;
  yaw: number;
  /** solo nella prova senza caduta: quanto è nato il prato, da 0 a 1 */
  enter?: number;
}

export interface PupoFall {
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

  const m = {
    size: 0,
    R: 0,
    rest: 0,
    floor: 0,
    landScale: 1,
    Rc: 0,
    yLand: 0,
    camEnd: 0,
    g: 0,
    drag: 0,
  };
  const measure = () => {
    const vh = window.innerHeight;
    const sy = window.scrollY;
    m.size = track.offsetWidth;
    m.R = m.size / (2 * FRAME_RADIUS);
    const stageTop = stage.getBoundingClientRect().top + sy;
    m.rest = stageTop + track.offsetTop + m.size / 2 - BODY_LIFT * (m.size / 2);
    m.floor = floorEl.getBoundingClientRect().top + sy;
    const landDiameter = Math.min(0.44 * vh, 0.78 * window.innerWidth);
    m.landScale = clamp(landDiameter / (2 * 1.12 * m.R), 0.25, 1);
    m.Rc = m.R * m.landScale * CONTACT;
    m.yLand = m.floor - m.rest - m.Rc;
    m.camEnd = Math.max(0, m.floor - FLOOR_ON_SCREEN * vh);
    const vt = (2.6 * m.yLand) / (T_CONTACT - 0.2);
    m.drag = 1 / (vt * vt);
    m.g = calibrate();
    if (shadow)
      shadow.style.setProperty("--pupo-w", `${2 * m.R * m.landScale}px`);
  };

  const airAccel = (v: number, g: number) => g * (1 - v * Math.abs(v) * m.drag);
  const hopVelocity = (g: number) => -Math.sqrt(2 * g * HOP * m.R);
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

  let phase: FallPhase = "IDLE";
  let y = 0;
  let v = 0;
  let prevY = 0;
  let t = 0;
  let impactT = -1;
  let wasContact = false;
  let bounceTop = 0;
  let camStart = 0;
  let fallFrom = 0;
  let fallAgain = false;
  let dropAsked = false;
  let returnTop = false;
  let locked = false;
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
  const pRest = () => m.g / (OMEGA * OMEGA);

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
      v *= 0.35;
    } else {
      y = prevY = 0;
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
    v = -Math.sqrt(2 * m.g * Math.max(0, y));
    loop();
  };

  const fallOrSettle = (sy: number) => {
    if (sy > m.camEnd + 0.5 * window.innerHeight) {
      settleOnFloor();
      write();
    } else trigger();
  };
  const returnIfAbove = (sy: number) => {
    if (sy < m.camEnd - 0.6 * window.innerHeight) startReturn();
  };

  const onDrop = (e: Event) => {
    measure();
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
      measure();
      if (document.documentElement.classList.contains("is-preloading")) {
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
    const end = document.documentElement.scrollHeight - window.innerHeight;
    const wasThere = Math.abs(window.scrollY - Math.min(m.camEnd, end)) < 4;
    measure();
    if (phase === "LANDED") {
      settleOnFloor();
      if (wasThere) window.scrollTo(0, m.camEnd);
    }
    write();
  };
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

  const step = (dt: number) => {
    t += dt;
    if (phase === "RETURN") {
      if (!returnTop && v < 0) {
        v += m.g * dt;
        y += v * dt;
      } else {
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

    const p = y - m.yLand;
    const contact = p > 0;
    let a = contact ? m.g : airAccel(v, m.g);
    if (contact) a += -OMEGA * OMEGA * p - 2 * ZETA * OMEGA * v;
    v += a * dt;
    y += v * dt;

    if (contact && !wasContact) {
      const vN = v / m.Rc;
      if (impactT < 0) impactT = t;
      impacts++;
      const side = impacts % 2 ? 1 : -1;
      rollV += side * clamp(vN * 0.09, 0, 0.5);
      pitchV += clamp(vN * 0.12, 0, 0.7);
    }
    if (!contact && wasContact && v < 0) {
      wobV += clamp((-v / m.Rc) * 0.9, 0, 2.5);
      bounceTop = 0;
    }
    if (!contact) bounceTop = Math.max(bounceTop, -p);
    wasContact = contact;

    wobV += (-170 * wob - 7 * wobV) * dt;
    wob += wobV * dt;
    rollV += (-45 * roll - 3.2 * rollV) * dt;
    roll += rollV * dt;
    pitchV += (-55 * pitch - 4.5 * pitchV) * dt;
    pitch += pitchV * dt;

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

    if (locked && phase !== "RETURN") {
      const u =
        impactT >= 0
          ? 1
          : clamp((yDraw - fallFrom) / (m.yLand - fallFrom), 0, 1);
      setScroll(camStart + (m.camEnd - camStart) * u);
      if (impactT >= 0 && t - impactT > 0.45) unlock();
    }

    if (shadow) {
      const gap = Math.max(0, m.yLand - yDraw) / m.Rc;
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
      yDraw = prevY + (y - prevY) * (acc / STEP);
      if (phase === "LANDED") returnIfAbove(window.scrollY);
      else if ((fallAgain || dropAsked) && y < 0.6 * m.yLand)
        fallOrSettle(window.scrollY);
    } else {
      acc = 0;
      yDraw = y;
    }
    write();

    const sNow = scaleAt(yDraw);
    const px = m.R * sNow;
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

    const sway = airborne ? Math.abs(airN) : 0;
    out.roll = roll + 0.05 * sway * Math.sin(t * 2.7);
    out.pitch = pitch;
    out.yaw = 0.14 * sway * Math.sin(t * 1.3 + 0.4);
    return out;
  };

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
