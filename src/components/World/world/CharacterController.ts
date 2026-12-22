import {
  createRollingAnimation,
  rollRadius,
} from "./CharacterRollingAnimation";
import { clamp, type Destination } from "./config";
import type { WorldPath } from "./WorldPath";

/*
 * Il pupo sul prato: sa dove sono le tre strade, si gira verso quella scelta, ci rotola
 * sopra e si ferma nella stanza. Confermata la destinazione va da solo fino in fondo.
 *
 *   meadow   sulla radura; se c'è una scelta si gira a guardarla
 *   turning  confermata: si orienta verso la strada
 *   rolling  in viaggio verso la stanza
 *   inside   arrivato, si volta verso chi guarda
 *   leaving  torna indietro per la stessa strada
 */
export type CharacterMode =
  "meadow" | "turning" | "rolling" | "inside" | "leaving";

const V_MAX = 8.2; // raggi al secondo
const ACCEL = 7.5;
const BRAKE = 7;
const PI = Math.PI;

/** Differenza d'angolo più corta */
const arc = (from: number, to: number) =>
  ((((to - from + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;

export function createCharacterController(
  paths: () => Record<Destination, WorldPath>,
  events: { onArrive: (d: Destination) => void; onHome: () => void },
) {
  const rolling = createRollingAnimation();
  let mode: CharacterMode = "meadow";
  let dest: Destination | null = null;
  let selected: Destination | null = null;
  let s = 0;
  let v = 0;
  let yaw = 0;
  let yawV = 0;
  let since = 0;
  let lastHeading = 0;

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
      return mode === "turning" || mode === "rolling" || mode === "leaving";
    },
    position() {
      if (!dest) return { x: 0, z: 0 };
      const { x, z } = paths()[dest].at(s);
      return { x, z };
    },
    select(d: Destination | null) {
      selected = d;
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
      if (mode === "inside" || mode === "rolling" || mode === "turning") {
        mode = "leaving";
        since = 0;
      }
    },
    /** Senza viaggio (movimento ridotto): già nella stanza, o già sul prato */
    place(d: Destination | null) {
      dest = d;
      v = yawV = 0;
      s = d ? paths()[d].length : 0;
      mode = d ? "inside" : "meadow";
      yaw = d ? api.facing(d) : 0;
      since = 9;
      rolling.reset();
    },
    /** Nella stanza guarda verso la porta, cioè verso chi è entrato con lui */
    facing(d: Destination) {
      const { place } = paths()[d];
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
        if (mode === "turning") {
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
      rolling.update({ dt, yaw, angle, v, turn, vMax: V_MAX });
    },
  };
  return api;
}

export type CharacterController = ReturnType<typeof createCharacterController>;
