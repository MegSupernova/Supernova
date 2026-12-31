import {
  createRollingAnimation,
  rollRadius,
} from "./CharacterRollingAnimation";
import { clamp, type Destination, smooth } from "./config";
import type { RoomSpec } from "./Room";
import { portalToWorld, type WorldPath } from "./WorldPath";

export type CharacterMode =
  "meadow" | "driving" | "turning" | "rolling" | "inside" | "leaving";

const V_MAX = 8.2;
const ACCEL = 7.5;
const BRAKE = 7;
const V_DRIVE = 6.4;
const THRESHOLD = 0.7;
const PI = Math.PI;

const arc = (from: number, to: number) =>
  ((((to - from + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;

export type Push = Destination | "back" | null;

const HOP_WAIT = 0.12;
const HOP_UP = 0.5;
const HOP_DOWN = 0.42;

const TURN = Math.PI * 2;

export function createCharacterController(
  paths: () => Record<Destination, WorldPath>,
  specs: () => Record<Destination, RoomSpec>,
  events: {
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
  let idle = 0;
  let s = 0;
  let v = 0;
  let yaw = 0;
  let yawV = 0;
  let since = 0;
  let lastHeading = 0;
  let sit = 0;
  let shades = 0;
  let approach = 0;
  // il giro della sedia: quanto ha girato, a che velocità, dove si ferma
  let spun = 0;
  let spunV = 0;
  let spunTo = 0;
  const seated = () => smooth(0, 1, sit);
  const seat = () => (dest ? specs()[dest].seat : undefined);

  const turnTo = (target: number, dt: number, stiffness: number) => {
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      yawV +=
        (stiffness * arc(yaw, target) - 2 * Math.sqrt(stiffness) * yawV) * h;
      yaw += yawV * h;
    }
  };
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
    /** verso dove guarda, sedia compresa */
    get yaw() {
      return mode === "inside" ? yaw + spun : yaw;
    },
    get spun() {
      return spun;
    },
    spin() {
      spunTo = Math.min(spunTo + TURN, spun + 2 * TURN);
    },
    get busy() {
      return (
        mode === "turning" ||
        mode === "rolling" ||
        mode === "leaving" ||
        approach > 0 ||
        (mode === "driving" && (!!push || Math.abs(v) > 0.05))
      );
    },
    position() {
      if (!dest) return { x: 0, z: approach };
      const { x, z } = paths()[dest].at(s);
      if (!sit) return { x, z };
      const { place, stop } = paths()[dest];
      const at = seat()?.at ?? stop;
      const a = portalToWorld(place, stop[0], stop[1]);
      const b = portalToWorld(place, at[0], at[1]);
      const k = sit;
      return { x: x + (b.x - a.x) * k, z: z + (b.z - a.z) * k };
    },
    get lift() {
      const s = seat();
      return s ? s.height * sit + 4 * s.hop * sit * (1 - sit) : 0;
    },
    /** entrando dalla hero: quanta strada manca al suo posto sul prato */
    set approach(left: number) {
      approach = left;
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
    steer(p: Push) {
      push = p;
      if (mode !== "meadow" || !p || p === "back") return;
      dest = p;
      mode = "driving";
      s = v = 0;
      idle = 0;
    },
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
      rolling.kick(1.1);
      return true;
    },
    leave() {
      if (mode !== "meadow" && mode !== "leaving") {
        yaw += arc(yaw, api.yaw);
        mode = "leaving";
        since = 0;
      }
    },
    place(d: Destination | null) {
      dest = d;
      v = yawV = spun = spunV = spunTo = 0;
      s = d ? paths()[d].length : 0;
      sit = d && specs()[d].seat ? 1 : 0;
      shades = d && specs()[d].seat?.shades ? 1 : 0;
      mode = d ? "inside" : "meadow";
      yaw = d ? api.facing(d) : 0;
      since = 9;
      rolling.reset();
    },
    facing(d: Destination) {
      const { place } = paths()[d];
      return place.rot + (specs()[d].seat?.yaw ?? 0);
    },
    update(dt: number, still: boolean) {
      since += dt;
      spunV += (14 * (spunTo - spun) - 6.4 * spunV) * dt;
      spun += spunV * dt;
      if (still || Math.abs(spunTo - spun) + Math.abs(spunV) < 0.002)
        spun = spunV = spunTo = 0;
      const path = dest ? paths()[dest] : null;
      let turn = 0;
      // si allontana da chi guarda: la faccia sale e passa sopra
      let angle = approach;
      if (mode === "meadow" || !path || !dest) {
        turnTo(selected ? glance(selected) : 0, dt, 26);
      } else {
        const radius = rollRadius(path.length);
        const heading = path.at(s).heading;
        if (mode === "driving") {
          const ahead = push === dest;
          idle = push ? 0 : idle + dt;
          const strayed = !push && s < 0.3 && idle > 0.5;
          turnTo(heading, dt, 70);
          const aligned = Math.max(0, Math.cos(arc(yaw, heading))) ** 2;
          const limit = Math.sqrt(2 * BRAKE * Math.max(0, s)) + 0.04;
          const goal = !push
            ? strayed
              ? -Math.min(1, limit)
              : 0
            : ahead
              ? V_DRIVE * (s < 0.5 ? aligned : 1)
              : -Math.min(V_DRIVE, limit);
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
          if (since > (seat() ? HOP_WAIT : 0.35))
            turnTo(api.facing(dest), dt, seat() ? 46 : 18);
          if (seat() && since > HOP_WAIT) {
            if (sit < 1) {
              sit = Math.min(1, sit + dt / HOP_UP);
              if (sit === 1) {
                rolling.kick(1.3);
                since = HOP_WAIT;
              }
            } else if (seat()?.shades && since > HOP_WAIT + 0.3)
              shades = Math.min(1, shades + dt / 0.45);
          }
        } else if (sit > 0) {
          shades = Math.max(0, shades - dt / 0.22);
          turnTo(heading, dt, 40);
          if (shades < 0.4) sit = Math.max(0, sit - dt / HOP_DOWN);
          if (!sit) {
            shades = 0;
            rolling.kick(0.9);
          }
          v = 0;
          since = 0;
        } else if (v > 0) {
          v = Math.max(0, v - 16 * dt);
          s += v * dt;
          since = 0;
        } else {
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
        yaw: api.yaw,
        angle,
        v,
        turn,
        vMax: V_MAX,
        lean: (seat()?.lean ?? 0) * seated(),
      });
    },
  };
  return api;
}

export type CharacterController = ReturnType<typeof createCharacterController>;
