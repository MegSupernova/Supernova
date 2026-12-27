import * as THREE from "three";
import {
  blob,
  camera,
  chest,
  cube,
  dish,
  ficus,
  ficusPot,
  laptop,
  mirrorFrame,
  mushroomLamp,
  SOFA_SEAT,
  shelf,
  slab,
  sofa,
  tulips,
  vase,
  votive,
  wavy,
  YELLOW,
} from "./ciao/furniture";
import { BEYOND, createMirror } from "./ciao/mirror";
import {
  checker,
  milkyWay,
  photo,
  rug as rugTexture,
  wrap,
} from "./ciao/pictures";
import { createShootingStar } from "./ciao/shootingStar";
import {
  canvasOf,
  type Put,
  painted,
  paintHeap,
  type Sway,
} from "./ciao/watercolor";
import { CLR, type PortalPlace } from "./config";
import { box, merge, roundedRect } from "./kit";
import { STENCIL } from "./PortalSystem";
import { createRoom, type RoomSpec } from "./Room";

/*
 * Ciao! — il salotto di Meg, dipinto ad acquerello come Contatti (ciao/watercolor.ts): divanetto blu a palle, specchio
 * ondulato, cassapanca rosa con la macchina fotografica e la foto di famiglia, mensole di
 * libri, tavolino a scacchi col computer. Il pupo rotola dentro e si siede sul divanetto.
 *
 * Due disposizioni degli stessi mobili: larga e, sui telefoni, più raccolta.
 */

interface Plan {
  left: number;
  right: number;
  high: number;
  sofa: { x: number; z: number; yaw: number };
  mirror: number;
  cube: [number, number];
  chest: { x: number; w: number };
  /** sulla parete di destra: centro, larghezza, altezze */
  shelves: { z: number; w: number; y: [number, number] };
  table: { at: [number, number]; size: number };
  rug: { x: number; z: number; w: number; d: number };
  ficus: [number, number];
  /** il quadro della Via Lattea, sulla parete di fondo: centro e larghezza */
  painting: { x: number; y: number; w: number };
}

const WIDE: Plan = {
  left: -6.2,
  right: 7.7,
  high: 10,
  sofa: { x: -2.7, z: -7.2, yaw: 0.5 },
  mirror: -2.5,
  cube: [0.75, -10],
  chest: { x: 4.75, w: 5 },
  shelves: { z: -8.2, w: 4.6, y: [3.5, 5.1] },
  table: { at: [3.05, -4.7], size: 1 },
  rug: { x: 0.5, z: -5.7, w: 10.6, d: 7.4 },
  ficus: [6.4, -5.9],
  painting: { x: 3.55, y: 5.3, w: 3 },
};
// verticale: il tavolino viene avanti, tra il divanetto e chi guarda resta aria
const TALL: Plan = {
  left: -4.7,
  right: 4.5,
  high: 15,
  sofa: { x: -0.75, z: -7.3, yaw: 0.14 },
  mirror: -1.5,
  cube: [0.75, -10.2],
  chest: { x: 2.85, w: 3.1 },
  shelves: { z: -8.1, w: 4.8, y: [3.5, 5.1] },
  table: { at: [2.55, -2.9], size: 0.86 },
  rug: { x: 0.2, z: -4.4, w: 8, d: 8.6 },
  ficus: [3.5, -6],
  painting: { x: 1.75, y: 6.5, w: 2.6 },
};
const planFor = (portrait: boolean) => (portrait ? TALL : WIDE);

/** Dalla seduta a dove il pupo smette di rotolare: davanti al divanetto */
const HOP = 3.1;

export const CIAO = (portrait: boolean): RoomSpec => {
  const { x, z, yaw } = planFor(portrait).sofa;
  return {
    dest: "ciao",
    stop: [x + Math.sin(yaw) * HOP, z + Math.cos(yaw) * HOP],
    seat: {
      at: [x + Math.sin(yaw) * 0.16, z + Math.cos(yaw) * 0.16],
      height: SOFA_SEAT,
      yaw: yaw - 0.1,
      lean: 0.1,
      hop: 1.6,
    },
    view: portrait
      ? { pos: [0.3, 4.6, 8.4], target: [1.35, 2.3, -8], fov: 51, fit: 0.58 }
      : { pos: [0.5, 4.9, 7.2], target: [1.35, 2.45, -8], fov: 35 },
  };
};

const WALL = -11.2; // parete di fondo
const FRONT = 9; // muri e pavimento arrivano fin dietro alla camera
const CHEST_H = 1.85;
const TABLE_H = 1.13;
const CHEST_Z = WALL + 0.95;
/** dietro al divanetto: spunta da sopra lo schienale */
const MIRROR = { w: 2.5, h: 5.6, y: 3.75 };
const WALLS = "#fffaf3";
const FLOOR = "#fbd9b4";
const CREAM = "#fff8ea";
const SWAY = 3; // secondi: quanto ondeggia una pianta toccata

export function createRoomCiao(
  place: PortalPlace,
  back: string,
  environment: THREE.Texture | null,
  lowPower: boolean,
  portrait: boolean,
) {
  const plan = planFor(portrait);
  return createRoom(
    { dest: "ciao", back, place },
    {
      key: "#ffe9d6",
      keyPower: 2,
      keyFrom: [-5, 9, 6],
      fill: "#e6d9ff",
      fillPower: 0.85,
      env: 0.55,
      reach: [
        [plan.left, 0, WALL],
        [plan.right, plan.painting.y + 1.4, -2],
      ],
    },
    environment,
    lowPower,
    ({ add, thing, onUpdate, onBefore, onDispose }) => {
      const wide = plan.right - plan.left;
      const midX = (plan.right + plan.left) / 2;
      const long = FRONT - WALL;
      const midZ = (FRONT + WALL) / 2;

      /* ---------- muri e pavimento: ricevono le ombre, non ne fanno ---------- */
      const shell = paintHeap();
      const outline = wavy(MIRROR.w, MIRROR.h, 0.17, 6);
      const wall = new THREE.Shape([
        new THREE.Vector2(plan.left, -0.1),
        new THREE.Vector2(plan.right, -0.1),
        new THREE.Vector2(plan.right, plan.high),
        new THREE.Vector2(plan.left, plan.high),
      ]);
      // dietro allo specchio il muro è aperto: c'è solo il vetro
      wall.holes.push(
        new THREE.Path(
          outline.map(
            (p) => new THREE.Vector2(p.x + plan.mirror, p.y + MIRROR.y),
          ),
        ),
      );
      shell.put(new THREE.ShapeGeometry(wall), WALLS, [0, 0, WALL]);
      const win = { z: -7.5, y: 4.1, w: 3.3, h: 4.6 };
      const side = new THREE.Shape([
        new THREE.Vector2(-long / 2, -0.1),
        new THREE.Vector2(long / 2, -0.1),
        new THREE.Vector2(long / 2, plan.high),
        new THREE.Vector2(-long / 2, plan.high),
      ]);
      const glass = win.z - midZ;
      // girato di 90°, lo x della sagoma diventa -z
      side.holes.push(
        new THREE.Path([
          new THREE.Vector2(-glass - win.w / 2, win.y - win.h / 2),
          new THREE.Vector2(-glass + win.w / 2, win.y - win.h / 2),
          new THREE.Vector2(-glass + win.w / 2, win.y + win.h / 2),
          new THREE.Vector2(-glass - win.w / 2, win.y + win.h / 2),
        ]),
      );
      shell.put(
        new THREE.ShapeGeometry(side),
        WALLS,
        [plan.left, 0, midZ],
        [0, Math.PI / 2, 0],
      );
      const ground = () =>
        new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2);
      shell.put(ground(), FLOOR, [midX, 0, midZ]);
      shell.put(
        new THREE.PlaneGeometry(long, plan.high + 0.2),
        WALLS,
        [plan.right, plan.high / 2, midZ],
        [0, -Math.PI / 2, 0],
      );
      const walls = painted(shell.geometry());
      walls.castShadow = false;
      add(walls);

      // cielo e telaio della finestra: niente ombre
      const plain = paintHeap();
      plain.put(
        new THREE.PlaneGeometry(win.w + 1, win.h + 1),
        (p) => (p.y > 0 ? "#a9ccf8" : "#fff3e6"),
        [plan.left - 0.2, win.y, win.z],
        [0, Math.PI / 2, 0],
      );
      // finestra: telaio e davanzale, senza ombre come il muro
      const winX = plan.left;
      for (const s of [-1, 1]) {
        plain.put(box(0.3, win.h + 0.3, 0.2, 0.07), CREAM, [
          winX,
          win.y,
          win.z + (s * win.w) / 2,
        ]);
        plain.put(box(0.3, 0.2, win.w + 0.3, 0.07), CREAM, [
          winX,
          win.y + (s * win.h) / 2,
          win.z,
        ]);
      }
      plain.put(box(0.16, win.h, 0.12, 0.05), CREAM, [winX, win.y, win.z]);
      plain.put(box(0.95, 0.16, win.w + 0.6, 0.07), CREAM, [
        winX + 0.4,
        win.y - win.h / 2 - 0.06,
        win.z,
      ]);
      add(painted(plain.geometry(), { shadows: false }));

      /* ---------- piante: sfiorate, ondeggiano ---------- */
      const moving: (() => void)[] = [];
      const plant = (
        at: [number, number, number],
        scale: number,
        turn: number,
        shape: (put: Put) => void,
        root = 0,
      ) => {
        const heap = paintHeap();
        shape(heap.object(at, turn, scale));
        const sway: Sway = {
          root: new THREE.Vector3(at[0], at[1] + root, at[2]),
          bend: { value: new THREE.Vector2() },
        };
        add(painted(heap.geometry(), { sway }));
        let from = -1e9;
        let side = 1;
        moving.push(() => {
          const t = (performance.now() - from) / 1000;
          if (t > SWAY) {
            sway.bend.value.set(0, 0);
            return;
          }
          // parte subito, poi si smorza
          const k = Math.min(1, t / 0.12) * Math.exp(-1.7 * t) * (1 - t / SWAY);
          sway.bend.value.set(
            side * 0.13 * k * Math.sin(t * 6.4),
            0.07 * k * Math.sin(t * 13),
          );
        });
        return () => {
          // ondeggia ancora: non riparte a scatto
          if (performance.now() - from < 1300) return;
          from = performance.now();
          side = -side;
        };
      };
      onUpdate(() => {
        for (const move of moving) move();
      });

      /* ---------- mobili e oggetti ---------- */
      const heap = paintHeap();
      const { put, object } = heap;
      // battiscopa
      put(box(wide, 0.42, 0.16, 0.06), CREAM, [midX, 0.2, WALL + 0.07]);
      put(box(0.16, 0.42, long, 0.06), CREAM, [plan.left + 0.07, 0.2, midZ]);

      // cubo giallo, vaso coi tulipani
      const [cx, cz] = plan.cube;
      cube(object([cx, 0, cz]), portrait ? 1.3 : 1.7, 2);
      vase(object([cx, 2, cz + 0.1]));
      const bunch = plant(
        [cx, 2.9, cz + 0.1],
        portrait ? 1 : 1.15,
        0.1,
        tulips,
      );
      thing("tulipani", [2.3, 2.7, 1.5], [cx, 3.3, cz + 0.1], bunch);

      // specchio
      mirrorFrame(object([plan.mirror, MIRROR.y, WALL + 0.12]), outline);

      // cassapanca e i suoi oggetti
      const { x: hx, w: hw } = plan.chest;
      chest(object([hx, 0, CHEST_Z]), hw, CHEST_H);
      const small = portrait ? 0.72 : 1;
      const on = (u: number, z = 0, ry = 0) =>
        object([hx + (u * hw) / 2, CHEST_H + 0.02, CHEST_Z + z], ry, small);
      mushroomLamp(on(-0.7, -0.1));
      votive(on(-0.45, 0.35));
      camera(on(-0.12, 0.12, 0.16));
      thing(
        "macchina",
        [1.35 * small, 1.05 * small, 0.9 * small],
        [hx - 0.06 * hw, CHEST_H + 0.47 * small, CHEST_Z + 0.2],
      );
      // palla da discoteca: ogni faccetta prende un colore
      const facets = ["#dfe6ff", "#bccdf6", "#fff6ea", "#cfc6f4", "#f6d3e4"];
      let corner = 0;
      on(0.76, 0.1)(
        new THREE.IcosahedronGeometry(0.29, 3),
        () => facets[(Math.floor(corner++ / 3) * 7) % 5],
        [0, 0.29, 0],
      );
      // foto di famiglia, con la cornice gialla
      const frameAt = new THREE.Vector3(
        hx + 0.36 * (hw / 2),
        CHEST_H + 0.6 * small + 0.02,
        CHEST_Z - 0.05,
      );
      const inFrame = object(frameAt.toArray(), -0.14, small);
      for (const s of [-1, 1]) {
        inFrame(box(0.13, 1.18, 0.13, 0.05), YELLOW, [s * 0.69, 0, 0]);
        inFrame(box(1.51, 0.13, 0.13, 0.05), YELLOW, [0, s * 0.53, 0]);
      }
      inFrame(box(1.36, 1.04, 0.05, 0.02), CREAM, [0, 0, -0.03]);
      const picture = painted(
        canvasOf(
          new THREE.PlaneGeometry(1.28, 0.96)
            .translate(0, 0, 0.03)
            .scale(small, small, small)
            .rotateY(-0.14)
            .translate(...frameAt.toArray()),
        ),
        { map: photo(), bleed: 0.007 },
      );
      picture.castShadow = false;
      add(picture);

      // mensole di libri, sulla parete di destra
      const { shelves } = plan;
      for (const [i, y] of shelves.y.entries())
        shelf(
          object([plan.right - 0.46, y, shelves.z], -Math.PI / 2),
          shelves.w,
          i ? 8 : 3,
        );
      thing(
        "libri",
        [1, shelves.y[1] - shelves.y[0] + 1.3, shelves.w],
        [
          plan.right - 0.46,
          (shelves.y[0] + shelves.y[1]) / 2 + 0.55,
          shelves.z,
        ],
      );

      // quadro della Via Lattea, cornice di legno chiaro
      const art = { ...plan.painting, h: plan.painting.w * 0.625 };
      const hung = object([art.x, art.y, WALL + 0.12]);
      for (const s of [-1, 1]) {
        hung(box(0.15, art.h + 0.3, 0.16, 0.05), "#f0b27a", [
          s * (art.w / 2 + 0.07),
          0,
          0,
        ]);
        hung(box(art.w + 0.3, 0.15, 0.16, 0.05), "#f0b27a", [
          0,
          s * (art.h / 2 + 0.07),
          0,
        ]);
      }
      const canvas = painted(
        canvasOf(
          new THREE.PlaneGeometry(art.w + 0.04, art.h + 0.04).translate(
            art.x,
            art.y,
            WALL + 0.12,
          ),
        ),
        { map: milkyWay(), bleed: 0.0016, paper: 0.15 },
      );
      canvas.castShadow = false;
      add(canvas);
      const star = createShootingStar(art.w, art.h);
      star.veil.position.set(art.x, art.y, WALL + 0.14);
      add(star.veil);
      onUpdate(star.update);
      thing(
        "quadro",
        [art.w + 0.3, art.h + 0.3, 0.3],
        [art.x, art.y, WALL + 0.15],
        star.go,
      );

      // sul tavolino: computer e piattino
      const { size } = plan.table;
      const [tx, tz] = plan.table.at;
      const TOP = TABLE_H * size;
      laptop(
        object([tx + 0.35 * size, TOP, tz - 0.1 * size], -0.2, size),
        (t) =>
          t > 0.5
            ? new THREE.Color(CLR.lilac).lerp(SKY, t * 2 - 1)
            : new THREE.Color(CLR.pink).lerp(LILAC, t * 2),
      );
      dish(object([tx - 1.1 * size, TOP, tz + 0.25 * size], 0, size));

      thing(
        "computer",
        [1.9 * size, 1.3 * size, 1.5 * size],
        [tx + 0.35 * size, TOP + 0.6 * size, tz - 0.2 * size],
      );

      const [fx, fz] = plan.ficus;
      ficusPot(object([fx, 0, fz], 0.3, 1.1));
      const leaves = plant([fx, 0, fz], 1.1, 0.3, ficus, 0.85);
      thing("pianta", [2, 3.2, 1.8], [fx, 1.6, fz], leaves);
      add(painted(heap.geometry()));

      const { x: sx, z: sz, yaw } = plan.sofa;
      const couch = paintHeap();
      sofa(couch.object([sx, 0.06, sz], yaw));
      add(painted(couch.geometry()));

      /* ---------- tappeto ---------- */
      const { rug } = plan;
      const rugMap = rugTexture();
      rugMap.repeat.set(1 / rug.w, 1 / rug.d);
      rugMap.offset.set(0.5, 0.5);
      const rugGeo = canvasOf(
        slab(roundedRect(rug.w, rug.d, 0.5), 0.1, 0.04).translate(
          rug.x,
          0,
          rug.z,
        ),
      );
      add(painted(rugGeo, { map: rugMap, bleed: 0.013 }));

      /* ---------- tavolino a scacchi ---------- */
      const check = checker();
      const top = blob(1.95, 1.4, (t) => 1.02 - 0.15 * Math.cos(4 * t), 120);
      const tableGeo = canvasOf(
        merge([
          wrap(slab(top, 0.5, 0.12, 1), 13).translate(0, TABLE_H - 0.5, 0),
          ...[-1, 1].flatMap((x) =>
            [-1, 1].map((z) =>
              wrap(
                slab(
                  blob(0.52, 0.5, () => 1, 40),
                  0.75,
                  0.06,
                  1,
                ),
                4,
              ).translate(x * 1.2, 0.08, z * 0.82),
            ),
          ),
        ])
          .scale(size, size, size)
          .translate(tx, 0, tz),
      );
      add(painted(tableGeo, { map: check, bleed: 0.035 }));

      /* ---------- nello specchio (ciao/mirror.ts) ---------- */
      const mirror = createMirror(new THREE.Shape(outline), MIRROR, lowPower);
      mirror.glass.position.set(plan.mirror, MIRROR.y, WALL + 0.02);
      add(mirror.glass);
      // la parete che sta dietro alla camera si vede solo riflessa
      const front = paintHeap();
      front.put(
        new THREE.PlaneGeometry(wide, plan.high + 0.2),
        WALLS,
        [midX, plan.high / 2, FRONT],
        [0, Math.PI, 0],
      );
      const behind = painted(front.geometry(), { shadows: false });
      behind.layers.set(BEYOND);
      add(behind);

      onBefore((renderer, scene, camera) =>
        mirror.render(renderer, scene, camera, back, STENCIL.ciao),
      );
      onUpdate((_, near) => mirror.update(near));
      onDispose(() => mirror.dispose());
    },
  );
}

const SKY = new THREE.Color(CLR.sky);
const LILAC = new THREE.Color(CLR.lilac);
