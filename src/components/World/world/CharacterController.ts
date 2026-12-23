import {
  createRollingAnimation,
  rollRadius,
} from "./CharacterRollingAnimation";
import { clamp, type Destination, smooth } from "./config";
import { LOUNGE } from "./contact/lounge";
import { portalToWorld, type WorldPath } from "./WorldPath";

/*
 * Il pupo sul prato: sa dove sono le tre strade, si gira verso quella scelta, ci rotola
 * sopra e si ferma nella stanza. Confermata la destinazione va da solo fino in fondo.
 *
 *   meadow   sulla radura; se c'è una scelta si gira a guardarla
 *   driving  lo portano le frecce: avanti, indietro, fermo dove lo si lascia
 *   turning  confermata: si orienta verso la strada
 *   rolling  in viaggio verso la stanza
 *   inside   arrivato, si volta verso chi guarda; in Contatti salta sulla sdraio, si gira
 *            verso il sole e mette gli occhiali
 *   leaving  torna indietro per la stessa strada
 */
export type CharacterMode =
  "meadow" | "driving" | "turning" | "rolling" | "inside" | "leaving";

const V_MAX = 8.2; // raggi al secondo
const ACCEL = 7.5;
const BRAKE = 7;
const V_DRIVE = 6.4; // con le frecce: un po' più piano, si guida meglio
const THRESHOLD = 0.7; // da qui alla porta entra da solo
const PI = Math.PI;

/** Differenza d'angolo più corta */
const arc = (from: number, to: number) =>
  ((((to - from + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;

/** Freccia premuta: verso una porta, indietro, nessuna */
export type Push = Destination | "back" | null;

export function createCharacterController(
  paths: () => Record<Destination, WorldPath>,
  events: {
    /** passata la soglia guidando: da qui finisce lui */
    onEnter: (d: Destination) => void;
    onArrive: (d: Destination) => void;
    onHome: () => void;
  },
) {
  const rolling = createRollingAnimation();
  let mode: CharacterMode = "meadow";
  let dest: Destination | null = null;
  let selected: Destination | null = null;
  let push: Push = null;
  let idle = 0; // secondi senza frecce
  let s = 0;
  let v = 0;
  let yaw = 0;
  let yawV = 0;
  let since = 0;
  let lastHeading = 0;
  let sit = 0; // 0 a terra, 1 sulla sdraio
  let shades = 0; // occhiali: 0 tolti, 1 messi
  const seated = () => smooth(0, 1, sit);

  /** Molla critica sull'angolo: segue i cambi di scelta senza scatti */
  const turnTo = (target: number, dt: number, stiffness: number) => {
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      yawV +=
        (stiffness * arc(yaw, target) - 2 * Math.sqrt(stiffness) * yawV) * h;
      yaw += yawV * h;
    }
  };
  /** In scelta non dà del tutto le spalle: tre quarti, si vede dove guarda */
  const glance = (d: Destination) => {
    const h = arc(0, paths()[d].at(0.4).heading);
    return Math.sign(h) * (d === "lavori" ? 1.95 : 1.5);
  };

  const api = {
    rolling,
    get mode() {
      return mode;
    },
    get dest() {
      return dest;
    },
    get s() {
      return s;
    },
    get v() {
      return v;
    },
    get yaw() {
      return yaw;
    },
    get busy() {
      return (
        mode === "turning" ||
        mode === "rolling" ||
        mode === "leaving" ||
        (mode === "driving" && (!!push || Math.abs(v) > 0.05))
      );
    },
    position() {
      if (!dest) return { x: 0, z: 0 };
      const { x, z } = paths()[dest].at(s);
      if (!sit) return { x, z };
      const { place, stop } = paths()[dest];
      const a = portalToWorld(place, stop[0], stop[1]);
      const b = portalToWorld(place, stop[0], stop[1] + LOUNGE.away);
      const k = seated();
      return { x: x + (b.x - a.x) * k, z: z + (b.z - a.z) * k };
    },
    /** Quanto è sollevato da terra: il salto e poi la seduta */
    get lift() {
      return LOUNGE.seat * seated() + 1.15 * Math.sin(PI * sit);
    },
    get sit() {
      return seated();
    },
    get shades() {
      return shades;
    },
    select(d: Destination | null) {
      selected = d;
    },
    /** Frecce tenute premute, a ogni frame */
    steer(p: Push) {
      push = p;
      if (mode !== "meadow" || !p || p === "back") return;
      dest = p;
      mode = "driving";
      s = v = 0;
      idle = 0;
    },
    /** Da dove l'hanno lasciato le frecce prosegue da solo fino alla stanza */
    finish() {
      if (mode !== "driving" || !dest) return;
      lastHeading = paths()[dest].at(s).heading;
      mode = "rolling";
      since = 0;
    },
    go(d: Destination) {
      if (mode !== "meadow") return false;
      dest = d;
      mode = "turning";
      since = 0;
      s = v = 0;
      rolling.kick(1.1); // si raccoglie prima di partire
      return true;
    },
    leave() {
      if (mode !== "meadow" && mode !== "leaving") {
        mode = "leaving";
        since = 0;
      }
    },
    /** Senza viaggio (movimento ridotto): già nella stanza, o già sul prato */
    place(d: Destination | null) {
      dest = d;
      v = yawV = 0;
      s = d ? paths()[d].length : 0;
      sit = shades = d === "contatti" ? 1 : 0;
      mode = d ? "inside" : "meadow";
      yaw = d ? api.facing(d) : 0;
      since = 9;
      rolling.reset();
    },
    /** Nella stanza guarda verso la porta, cioè verso chi è entrato con lui; al mare, il sole */
    facing(d: Destination) {
      const { place } = paths()[d];
      if (d === "contatti") return place.rot + LOUNGE.yaw - LOUNGE.glance;
      return place.rot + (d === "ciao" ? 0.3 : 0);
    },
    update(dt: number) {
      since += dt;
      const path = dest ? paths()[dest] : null;
      let turn = 0;
      let angle = 0;
      if (mode === "meadow" || !path || !dest) {
        turnTo(selected ? glance(selected) : 0, dt, 26);
      } else {
        const radius = rollRadius(path.length);
        const heading = path.at(s).heading;
        if (mode === "driving") {
          // sulla strada di una porta: la sua freccia e quella in su vanno avanti,
          // le altre riportano indietro (e dal centro si prende un'altra strada)
          const ahead = push === dest || push === "lavori";
          idle = push ? 0 : idle + dt;
          const strayed = !push && s < 0.3 && idle > 0.5; // appena mosso: si rimette
          turnTo(heading, dt, 70);
          // parte solo quando è girato dalla parte giusta
          const aligned = Math.max(0, Math.cos(arc(yaw, heading))) ** 2;
          const limit = Math.sqrt(2 * BRAKE * Math.max(0, s)) + 0.04;
          const goal = !push
            ? strayed
              ? -Math.min(1, limit)
              : 0
            : ahead
              ? V_DRIVE * (s < 0.5 ? aligned : 1)
              : -Math.min(V_DRIVE, limit);
          // spinta decisa, poi per inerzia rotola ancora un po'
          const rate = !push ? 10 : goal * v < 0 ? 16 : 9;
          v += clamp(goal - v, -rate * dt, rate * dt);
          if (v < 0) v = Math.max(v, -limit);
          s += v * dt;
          if (s <= 0.004 && (v < 0 || (strayed && s <= 0.004))) {
            s = v = 0;
            mode = "meadow";
            dest = null;
            events.onHome();
          } else if (s > path.door - THRESHOLD) {
            api.finish();
            events.onEnter(dest);
          }
        } else if (mode === "turning") {
          turnTo(heading, dt, 40);
          lastHeading = heading;
          if (Math.abs(arc(yaw, heading)) < 0.12 || since > 1.4) {
            mode = "rolling";
            since = 0;
          }
        } else if (mode === "rolling") {
          const left = path.length - s;
          v = Math.min(
            v + ACCEL * dt,
            V_MAX,
            Math.sqrt(Math.max(0, 2 * BRAKE * left)) + 0.04,
          );
          s = Math.min(path.length, s + v * dt);
          const now = path.at(s).heading;
          turn = arc(lastHeading, now) / Math.max(dt, 1e-3);
          // direzione della strada, più quel che manca della girata iniziale
          yaw += arc(lastHeading, now);
          lastHeading = now;
          yaw += arc(yaw, now) * (1 - Math.exp(-9 * dt));
          yawV = 0;
          if (path.length - s < 0.004) {
            s = path.length;
            v = 0;
            mode = "inside";
            since = 0;
            rolling.kick(0.9);
            events.onArrive(dest);
          }
        } else if (mode === "inside") {
          // prima si assesta, poi si volta
          if (since > 0.35) turnTo(api.facing(dest), dt, 18);
          if (dest === "contatti" && since > 0.45) {
            if (sit < 1) {
              sit = Math.min(1, sit + dt / 0.8);
              if (sit === 1) {
                rolling.kick(1.3); // il materassino cede e lo riprende
                since = 0.5;
              }
            } else if (since > 0.95) shades = Math.min(1, shades + dt / 0.6);
          }
        } else if (sit > 0) {
          // via gli occhiali, giù dalla sdraio, poi sulla strada
          shades = Math.max(0, shades - dt / 0.22);
          turnTo(heading, dt, 40);
          if (shades < 0.4) sit = Math.max(0, sit - dt / 0.55);
          if (!sit) {
            shades = 0;
            rolling.kick(0.9);
          }
          v = 0;
          since = 0;
        } else if (v > 0) {
          // stava andando avanti: prima frena
          v = Math.max(0, v - 16 * dt);
          s += v * dt;
          since = 0;
        } else {
          // indietro: si rimette sulla strada e rotola all'inverso, verso chi guarda
          if (Math.abs(arc(yaw, heading)) > 0.14 && v === 0 && since < 1.3) {
            turnTo(heading, dt, 40);
          } else {
            yaw += arc(yaw, heading) * (1 - Math.exp(-9 * dt));
            yawV = 0;
            v = -Math.min(
              Math.abs(v) + ACCEL * 1.3 * dt,
              V_MAX * 1.2,
              Math.sqrt(Math.max(0, 2 * BRAKE * s)) + 0.04,
            );
            s = Math.max(0, s + v * dt);
            if (s < 0.004) {
              s = v = 0;
              mode = "meadow";
              dest = null;
              rolling.kick(0.8);
              events.onHome();
            }
          }
        }
        angle = s / radius;
      }
      yaw = clamp(yaw, -40, 40);
      rolling.update({
        dt,
        yaw,
        angle,
        v,
        turn,
        vMax: V_MAX,
        lean: LOUNGE.lean * seated(),
      });
    },
  };
  return api;
}

export type CharacterController = ReturnType<typeof createCharacterController>;
