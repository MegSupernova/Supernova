import * as THREE from "three";
import { createPlanter } from "./ciao/planter";
import { canvasOf, painted, paintHeap } from "./ciao/watercolor";
import { CLR, type PortalPlace } from "./config";
import { box, breathe } from "./kit";
import { createRoom, type RoomSpec } from "./Room";
import {
  archShelf,
  bookcase,
  boxes,
  CHAIR_SEAT,
  cactus,
  candle,
  chair,
  clayPot,
  desk,
  globeLamp,
  keyboard,
  laptop,
  monitor,
  penguin,
  pothos,
  rings,
  sideboard,
} from "./studio/furniture";

/*
 * Lavori: lo studio di Meg, dipinto come il salotto. Libreria viola ad angolo accanto alla
 * scrivania con portatile e schermo, la finestra sul paesaggio
 * vero (`studio/outlook.ts`), sul muro di destra il mobile di pino con sopra una mensola ad arco
 * (un pothos e una pianta grassa), il globo a righe. Il pupo si siede sulla sedia corallo. Scorrendo, sotto, ci sono i progetti
 * (componente Works).
 *
 * Sui telefoni la finestra sta sopra alla scrivania.
 */

interface Plan {
  left: number;
  right: number;
  high: number;
  /** il modulo sulla parete di fondo e, nell'angolo, quello su quella di sinistra (`side` largo) */
  bookcase: { x: number; w: number; h: number; side: number };
  desk: { x: number; w: number; size: number };
  /** il mobile di pino, sulla parete di destra: centro lungo il muro */
  sideboard: { z: number; w: number };
  /** la mensola ad arco, sopra al mobile */
  arch: { y: number; w: number };
  /** la finestra, sulla parete di fondo */
  window: { x: number; y: number; w: number; h: number };
  lamp: [number, number, number];
  chair: { x: number; z: number; yaw: number };
}

const WIDE: Plan = {
  left: -6.6,
  right: 7.7,
  high: 10,
  bookcase: { x: -4.1, w: 2.9, h: 6.9, side: 2.7 },
  desk: { x: 0.2, w: 5.3, size: 1 },
  arch: { y: 4.9, w: 3.5 },
  sideboard: { z: -8.3, w: 4.6 },
  window: { x: 4.9, y: 4.45, w: 3, h: 3.1 },
  lamp: [0.4, 6, -9.6],
  chair: { x: 2.35, z: -6.3, yaw: -0.2 },
};
const TALL: Plan = {
  left: -4.8,
  right: 4.5,
  high: 15,
  bookcase: { x: -2.65, w: 2.2, h: 7, side: 2.2 },
  desk: { x: 0.75, w: 4.2, size: 0.84 },
  arch: { y: 5.1, w: 3.2 },
  sideboard: { z: -6.9, w: 4.2 },
  window: { x: 0.75, y: 6.3, w: 3.6, h: 3.4 },
  lamp: [0.7, 9.7, -8.2],
  chair: { x: 0.2, z: -4.2, yaw: 0.05 },
};
const planFor = (portrait: boolean) => (portrait ? TALL : WIDE);

/** Dalla seduta a dove il pupo smette di rotolare: davanti alla sedia */
const HOP = 2.3;

export const STUDIO = (portrait: boolean): RoomSpec => {
  const { x, z, yaw } = planFor(portrait).chair;
  return {
    dest: "lavori",
    stop: [x + Math.sin(yaw) * HOP, z + Math.cos(yaw) * HOP],
    seat: { at: [x, z], height: CHAIR_SEAT, yaw, lean: 0.06, hop: 1.4 },
    view: portrait
      ? { pos: [0.3, 4.6, 8.4], target: [0.5, 2.6, -8], fov: 51, fit: 0.58 }
      : { pos: [0.6, 4.9, 7.2], target: [0.75, 2.75, -8], fov: 36 },
  };
};

const WALL = -11.2; // parete di fondo
const FRONT = 9; // muri e pavimento arrivano fin dietro alla camera
const DESK_H = 2.05;
const SIDE_H = 1.7;
const WALLS = "#fdf8ff";
const FLOOR = "#fbd9b4";
const CREAM = "#fff8ea";

export function createRoomStudio(
  place: PortalPlace,
  back: string,
  environment: THREE.Texture | null,
  lowPower: boolean,
  portrait: boolean,
  outside: THREE.Texture,
) {
  const plan = planFor(portrait);
  return createRoom(
    { dest: "lavori", back, place },
    {
      key: "#ffe9d6",
      keyPower: 2,
      keyFrom: [-5, 9, 6],
      fill: "#e6d9ff",
      fillPower: 0.85,
      env: 0.55,
      reach: [
        [plan.left, 0, WALL],
        [plan.right, plan.lamp[1] + 1.6, -1],
      ],
    },
    environment,
    lowPower,
    async ({ add, detail, thing, onUpdate }) => {
      const wide = plan.right - plan.left;
      const midX = (plan.right + plan.left) / 2;
      const long = FRONT - WALL;
      const midZ = (FRONT + WALL) / 2;

      /* ---------- muri e pavimento: ricevono le ombre, non ne fanno ---------- */
      const shell = paintHeap();
      const y = plan.high / 2;
      const { window: win } = plan;
      /** Muro largo `w`; col vano della finestra a `gap` dal centro */
      const wall = (w: number, gap?: number) => {
        const rect = (x: number, y: number, w: number, h: number) => [
          new THREE.Vector2(x - w / 2, y - h / 2),
          new THREE.Vector2(x + w / 2, y - h / 2),
          new THREE.Vector2(x + w / 2, y + h / 2),
          new THREE.Vector2(x - w / 2, y + h / 2),
        ];
        const shape = new THREE.Shape(rect(0, 0, w, plan.high + 0.2));
        if (gap !== undefined)
          shape.holes.push(new THREE.Path(rect(gap, win.y - y, win.w, win.h)));
        return new THREE.ShapeGeometry(shape);
      };
      shell.put(wall(wide, win.x - midX), WALLS, [midX, y, WALL]);
      shell.put(wall(long), WALLS, [plan.left, y, midZ], [0, Math.PI / 2, 0]);
      shell.put(wall(long), WALLS, [plan.right, y, midZ], [0, -Math.PI / 2, 0]);
      shell.put(
        new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2),
        FLOOR,
        [midX, 0, midZ],
      );
      // battiscopa: coi muri, così sul pavimento non fa ombra
      shell.put(box(wide, 0.42, 0.16, 0.06), CREAM, [midX, 0.2, WALL + 0.07]);
      for (const x of [plan.left + 0.07, plan.right - 0.07])
        shell.put(box(0.16, 0.42, long, 0.06), CREAM, [x, 0.2, midZ]);

      /* ---------- finestra: telaio e davanzale coi muri, il paesaggio un po' più in là ---------- */
      const frame = shell.object([win.x, win.y, WALL]);
      for (const s of [-1, 1]) {
        frame(box(0.2, win.h + 0.3, 0.3, 0.07), CREAM, [(s * win.w) / 2, 0, 0]);
        frame(box(win.w + 0.3, 0.2, 0.3, 0.07), CREAM, [0, (s * win.h) / 2, 0]);
      }
      frame(box(0.12, win.h, 0.16, 0.05), CREAM);
      frame(box(win.w + 0.6, 0.16, 0.7, 0.07), CREAM, [
        0,
        -win.h / 2 - 0.06,
        0.28,
      ]);
      const walls = painted(shell.geometry());
      walls.castShadow = false;
      add(walls);
      const view = painted(
        canvasOf(
          new THREE.PlaneGeometry(4.6, 4.6).translate(win.x, win.y, WALL - 0.9),
        ),
        { map: outside, bleed: 0.0016, shadows: false, paper: 0.2 },
      );
      // luce piena, come fuori
      const n = view.geometry.getAttribute("normal");
      for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.9, 0.43);
      add(view); // si vede già dal prato, attraverso la porta

      const heap = paintHeap();
      const { object } = heap;
      const shelves = plan.bookcase;
      bookcase(object([shelves.x, 0, WALL + 0.62]), shelves.w, shelves.h);
      bookcase(
        object(
          [plan.left + 0.62, 0, WALL + 1.12 + shelves.side / 2],
          Math.PI / 2,
        ),
        shelves.side,
        shelves.h,
        5,
      );

      await breathe();
      /* ---------- scrivania ---------- */
      const { x: dx, w: dw, size } = plan.desk;
      const dz = WALL + 1.15;
      desk(object([dx, 0, dz]), dw, DESK_H);
      const screen = (t: number) =>
        t > 0.5
          ? new THREE.Color(CLR.lilac).lerp(SKY, t * 2 - 1)
          : new THREE.Color(CLR.pink).lerp(LILAC, t * 2);
      laptop(object([dx - 0.78 * size, DESK_H, dz + 0.1], 0.18, size), screen);
      monitor(object([dx + 1.2 * size, DESK_H, dz - 0.3], -0.14, size), screen);
      keyboard(object([dx + 1.1 * size, DESK_H, dz + 0.5], -0.08, size));
      thing(
        "computer",
        [3.8 * size, 1.7 * size, 0.9],
        [dx - 0.3 * size, DESK_H + 0.75 * size, dz - 0.1],
      );
      await breathe();
      /* ---------- mobile di pino, sul muro di destra ---------- */
      const { z: mz, w: mw } = plan.sideboard;
      const facing = -Math.PI / 2;
      sideboard(object([plan.right - 0.82, 0, mz], facing), mw, SIDE_H);
      /** sul mobile: `u` lungo il muro (-1 in fondo, 1 verso chi guarda), `out` dal muro. Girate a metà verso chi guarda, o si vedrebbero di profilo */
      const on = (u: number, out: number, size = 1.35) =>
        object(
          [plan.right - out, SIDE_H + 0.01, mz + (u * mw) / 2],
          facing * 0.4,
          size,
        );
      rings(on(-0.76, 0.85));
      candle(on(-0.42, 0.42));
      boxes(on(-0.12, 0.72));
      penguin(on(0.62, 0.95, 0.88)); // in primo piano

      /* ---------- sopra, la mensola ad arco con le piante ---------- */
      const { arch } = plan;
      const ax = plan.right - 0.52;
      archShelf(object([ax, arch.y, mz], facing), arch.w, 1.75);
      const potAt = (u: number): [number, number, number] => [
        ax,
        arch.y + 0.04,
        mz + (u * arch.w) / 2,
      ];
      const vine = potAt(-0.42);
      clayPot(object(vine, facing, 1.1));
      const plant = createPlanter(add, onUpdate);
      thing(
        "pianta",
        [1.3, 2.6, 1.4],
        [vine[0] - 0.1, vine[1] - 0.1, vine[2]],
        // i rami scendono a metà tra il davanti della mensola e chi guarda
        plant(
          vine,
          1.1,
          facing * 0.6,
          (put) => pothos(put, [0.7, 1.05, 0.85], 3),
          0.5,
        ),
      );
      const small = object(potAt(0.4), facing * 0.4, 0.62);
      clayPot(small);
      cactus(small);

      // la lampada è una luce: niente ombra, che cadrebbe sul muro dietro
      const lamp = paintHeap();
      globeLamp(
        lamp.object(plan.lamp),
        portrait ? 0.72 : 0.68,
        plan.high - plan.lamp[1],
      );
      const globe = painted(lamp.geometry());
      globe.castShadow = false;
      detail(globe);
      const { chair: sit } = plan;
      chair(object([sit.x, 0, sit.z], sit.yaw));
      add(painted(heap.geometry()));
    },
  );
}

const SKY = new THREE.Color(CLR.sky);
const LILAC = new THREE.Color(CLR.lilac);
