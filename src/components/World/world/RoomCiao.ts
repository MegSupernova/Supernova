import * as THREE from "three";
import { CLR, type PortalPlace, random } from "./config";
import {
  box,
  clay,
  cylinder,
  extrude,
  glaze,
  instances,
  lathe,
  merge,
  mesh,
  roundedRect,
  tube,
} from "./kit";
import { createRoom, type RoomSpec } from "./Room";

/*
 * Ciao! — la stanza di Meg: una scrivania vera, con sopra le cose che la raccontano.
 * Pizza Rossini (pomodoro, mozzarella, uovo sodo e maionese, come a Pesaro), il Mac,
 * la macchina fotografica, i fiori.
 */

export const CIAO = (portrait: boolean): RoomSpec => ({
  dest: "ciao",
  stop: portrait ? [-0.45, -4.6] : [-4, -6.5],
  view: portrait
    ? { pos: [0.3, 5, 3.6], target: [0.25, 2, -7.4], fov: 56 }
    : { pos: [-0.5, 3.9, 0.9], target: [-0.35, 1.75, -7.6], fov: 43 },
});

const TOP = 1.62; // piano della scrivania
const DESK_Z = -7.7;

export function createRoomCiao(
  place: PortalPlace,
  back: string,
  environment: THREE.Texture | null,
  lowPower: boolean,
) {
  return createRoom(
    { dest: "ciao", back, place },
    {
      key: "#ffe7cf",
      keyPower: 2.5,
      keyFrom: [-5, 9, 5],
      fill: "#ffd9ea",
      fillPower: 0.8,
      env: 0.42,
    },
    environment,
    lowPower,
    ({ add, detail, onUpdate }) => {
      const rnd = random(5);

      /* ---------- la stanza ---------- */
      const wall = clay("#ffd3df", 0.95);
      const planks: Parameters<typeof instances>[2] = [];
      for (let i = 0; i < 13; i++)
        planks.push({
          p: [-7.2 + i * 1.2, -0.06, -5.6],
          c: ["#e9b98d", "#e2ae80", "#efc49b"][i % 3],
        });
      add(
        instances(box(1.17, 0.12, 13, 0.03, 2), clay("#ffffff", 0.6), planks),
        mesh(new THREE.BoxGeometry(16, 9, 0.3), wall, [0, 4.5, -11.4]),
        mesh(new THREE.BoxGeometry(0.3, 9, 13), wall, [-7.6, 4.5, -5.2]),
        mesh(new THREE.BoxGeometry(0.3, 9, 13), wall, [7.6, 4.5, -5.2]),
        // boiserie: la fascia bassa della parete
        mesh(
          box(15.2, 1.5, 0.16, 0.05),
          clay("#fff1ea", 0.7),
          [0, 0.75, -11.2],
        ),
      );

      // tappeto tondo a due colori
      add(
        mesh(
          cylinder(3.7, 3.7, 0.06, 72),
          clay("#cdb7f6", 1),
          [0.3, 0.03, -6.6],
        ),
        mesh(
          cylinder(2.9, 2.9, 0.07, 72),
          clay("#ddcdfb", 1),
          [0.3, 0.035, -6.6],
        ),
      );

      // finestra tonda: cielo con una collina
      const windowRing = new THREE.TorusGeometry(1.42, 0.16, 20, 64);
      add(
        mesh(windowRing, clay(CLR.cream, 0.6), [-3.6, 4.7, -11.15]),
        mesh(
          new THREE.CircleGeometry(1.4, 56),
          new THREE.MeshBasicMaterial({ color: "#b9dfff" }),
          [-3.6, 4.7, -11.2],
        ),
      );
      detail(
        mesh(
          box(2.7, 0.09, 0.09, 0.03),
          clay(CLR.cream, 0.6),
          [-3.6, 4.7, -11.1],
        ),
        mesh(
          box(0.09, 2.7, 0.09, 0.03),
          clay(CLR.cream, 0.6),
          [-3.6, 4.7, -11.1],
        ),
      );

      // mensola coi libri
      add(
        mesh(
          box(3.1, 0.14, 0.75, 0.05),
          clay("#c98f62", 0.6),
          [5.4, 3.45, -10.8],
        ),
      );
      const books: Parameters<typeof instances>[2] = [];
      let bx = 4;
      const covers = [
        CLR.violet,
        CLR.sky,
        CLR.yellow,
        CLR.blush,
        CLR.cream,
        CLR.lilac,
      ];
      for (let i = 0; i < 8; i++) {
        const w = 0.15 + rnd() * 0.13;
        const h = 0.78 + rnd() * 0.36;
        books.push({
          p: [bx + w / 2, 3.52 + h / 2, -10.8],
          s: [w, h, 0.55],
          c: covers[Math.floor(rnd() * covers.length)],
          r: [0, 0, i === 7 ? -0.16 : 0],
        });
        bx += w + 0.015;
      }
      detail(
        instances(box(1, 1, 1, 0.06, 2), clay("#ffffff", 0.75), books),
        mesh(
          new THREE.SphereGeometry(0.34, 32, 24),
          glaze(CLR.pink),
          [6.45, 3.86, -10.75],
        ),
      );

      /* ---------- scrivania ---------- */
      const wood = clay("#d79a68", 0.48);
      const woodDark = clay("#b97a4c", 0.6);
      const leg = merge([
        cylinder(0.13, 0.08, TOP - 0.1, 20).translate(0, (TOP - 0.1) / 2, 0),
      ]);
      const legs: Parameters<typeof instances>[2] = [];
      for (const x of [-2.75, 2.75])
        for (const z of [-0.95, 0.95])
          legs.push({
            p: [x + 0.4, 0, DESK_Z + z],
            r: [z * 0.09, 0, x * -0.03],
          });
      add(
        mesh(box(6.5, 0.2, 2.7, 0.1, 5), wood, [0.4, TOP - 0.1, DESK_Z]),
        instances(leg, woodDark, legs),
        // cassettiera
        mesh(box(1.7, 0.78, 2.1, 0.06), clay("#fff1e2", 0.6), [
          2.35,
          TOP - 0.6,
          DESK_Z,
        ]),
        mesh(box(1.5, 0.3, 0.08, 0.04), clay(CLR.cream, 0.55), [
          2.35,
          TOP - 0.42,
          DESK_Z + 1.06,
        ]),
        mesh(box(1.5, 0.3, 0.08, 0.04), clay(CLR.cream, 0.55), [
          2.35,
          TOP - 0.78,
          DESK_Z + 1.06,
        ]),
      );
      detail(
        ...[0.42, 0.78].map((y) =>
          mesh(new THREE.SphereGeometry(0.055, 16, 12), glaze(CLR.violet), [
            2.35,
            TOP - y,
            DESK_Z + 1.14,
          ]),
        ),
        // venature: listelli incisi sul piano
        ...[-0.62, 0.05, 0.7].map((z) =>
          mesh(new THREE.BoxGeometry(6.3, 0.004, 0.018), clay("#b77d4f", 0.8), [
            0.4,
            TOP + 0.001,
            DESK_Z + z,
          ]),
        ),
      );

      const desk = (x: number, z: number, ry = 0) => {
        const g = new THREE.Group();
        g.position.set(x, TOP, DESK_Z + z);
        g.rotation.y = ry;
        return g;
      };

      /* ---------- Mac ---------- */
      const mac = desk(0.55, -0.45, 0.02);
      const alu = clay("#dfe1ea", 0.32, { metalness: 0.55 });
      mac.add(
        mesh(box(1.0, 0.04, 0.62, 0.02), alu, [0, 0.02, 0.02]),
        mesh(box(0.62, 0.75, 0.05, 0.02), alu, [0, 0.38, -0.2], [-0.16, 0, 0]),
        // scocca sottile, colorata; mento chiaro, schermo scuro col vetro
        mesh(
          extrude(roundedRect(2.44, 1.74, 0.09, 0), 0.09, 0.02),
          clay("#a9b7f4", 0.35, { metalness: 0.3 }),
          [0, 0.42, -0.12],
        ),
        mesh(
          extrude(roundedRect(2.4, 0.3, 0.07, 0), 0.02, 0.005),
          clay("#c9d2fb", 0.4),
          [0, 0.43, -0.03],
        ),
        mesh(
          extrude(roundedRect(2.4, 1.4, 0.05, 0), 0.02, 0.005),
          glaze("#f7f7fb", 0.3),
          [0, 0.74, -0.03],
        ),
      );
      const screen = mesh(
        new THREE.PlaneGeometry(2.24, 1.26),
        new THREE.MeshBasicMaterial({
          map: screenTexture(),
          toneMapped: false,
        }),
        [0, 1.44, -0.007],
      );
      screen.castShadow = false;
      mac.add(screen);
      add(mac);
      // tastiera (tasti veri) e mouse
      const keyboard = desk(0.45, 0.62, 0.02);
      keyboard.add(mesh(box(1.36, 0.045, 0.46, 0.02), alu, [0, 0.03, 0]));
      const keys: Parameters<typeof instances>[2] = [];
      for (let r = 0; r < 5; r++) {
        if (r === 4) {
          keys.push({ p: [0, 0.06, 0.168], s: [6.2, 1, 1] });
          for (const x of [-0.6, -0.51, -0.42, 0.42, 0.51, 0.6])
            keys.push({ p: [x, 0.06, 0.168] });
          continue;
        }
        for (let c = 0; c < 14; c++)
          keys.push({ p: [-0.6 + c * 0.0923, 0.06, -0.17 + r * 0.0845] });
      }
      const keyCaps = instances(
        box(0.078, 0.022, 0.07, 0.01, 1),
        clay("#ffffff", 0.6),
        keys,
      );
      keyboard.add(keyCaps);
      const mouse = mesh(
        new THREE.SphereGeometry(1, 32, 20),
        glaze(CLR.white, 0.25),
        [1.0, 0.03, 0.02],
      );
      mouse.scale.set(0.14, 0.07, 0.23);
      keyboard.add(mouse);
      detail(keyboard);

      /* ---------- pizza Rossini ---------- */
      const pizza = desk(-1.65, 0.42);
      pizza.add(
        // alzatina di legno, inclinata verso chi entra: la pizza si presenta
        mesh(
          cylinder(0.98, 0.98, 0.07, 56),
          woodDark,
          [0, 0.36, 0],
          [0.55, 0, 0],
        ),
        mesh(box(0.9, 0.42, 0.1, 0.04), woodDark, [0, 0.3, -0.35], [0.1, 0, 0]),
      );
      const pie = new THREE.Group();
      pie.position.set(0, 0.4, 0.02);
      pie.rotation.x = 0.55;
      pizza.add(pie);
      // cornicione irregolare, con le bolle più cotte
      const crust = new THREE.TorusGeometry(0.76, 0.115, 20, 96);
      crust.rotateX(Math.PI / 2);
      const cp = crust.getAttribute("position");
      const colors = new Float32Array(cp.count * 3);
      const pale = new THREE.Color("#f2c078");
      const toasted = new THREE.Color("#b9692b");
      const tmp = new THREE.Color();
      for (let i = 0; i < cp.count; i++) {
        const a = Math.atan2(cp.getZ(i), cp.getX(i));
        const puff =
          1 +
          0.09 * Math.sin(a * 5 + 1) +
          0.06 * Math.sin(a * 11) +
          0.03 * Math.sin(a * 23);
        const r = Math.hypot(cp.getX(i), cp.getZ(i));
        const nr = 0.76 + (r - 0.76) * puff;
        cp.setXYZ(i, Math.cos(a) * nr, cp.getY(i) * puff, Math.sin(a) * nr);
        const cook = THREE.MathUtils.clamp(
          cp.getY(i) * 4 + 0.35 * Math.sin(a * 7 + 2) * Math.sin(a * 3) + 0.1,
          0,
          1,
        );
        tmp.copy(pale).lerp(toasted, cook * 0.75);
        colors.set([tmp.r, tmp.g, tmp.b], i * 3);
      }
      crust.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      crust.computeVertexNormals();
      pie.add(
        mesh(
          crust,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.75,
          }),
          [0, 0.09, 0],
        ),
        mesh(
          cylinder(0.76, 0.76, 0.08, 56),
          clay("#eebb74", 0.8),
          [0, 0.06, 0],
        ),
        mesh(
          cylinder(0.7, 0.7, 0.03, 56),
          clay("#d8391f", 0.42),
          [0, 0.112, 0],
        ),
      );
      // mozzarella fusa: chiazze basse e lucide
      const cheese: Parameters<typeof instances>[2] = [];
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4;
        const r = 0.64 * Math.sqrt((i + 0.4) / 15);
        const s = 0.09 + rnd() * 0.08;
        cheese.push({
          p: [Math.cos(a) * r, 0.128, Math.sin(a) * r],
          r: [0, rnd() * 6, 0],
          s: [s * 1.3, 0.022, s],
          c: rnd() > 0.35 ? "#fff3d6" : "#ffe5ad",
        });
      }
      pie.add(
        instances(
          new THREE.SphereGeometry(1, 20, 12),
          glaze("#ffffff", 0.35),
          cheese,
        ),
      );
      // uovo sodo a fette: albume e tuorlo
      const whites: Parameters<typeof instances>[2] = [];
      const yolks: Parameters<typeof instances>[2] = [];
      const slices = 7;
      for (let i = 0; i < slices + 1; i++) {
        const mid = i === slices;
        const a = (i / slices) * 6.283 + 0.3;
        const r = mid ? 0 : 0.46;
        const p: [number, number, number] = [
          Math.cos(a) * r,
          0.158,
          Math.sin(a) * r,
        ];
        const tilt: [number, number, number] = [
          rnd() * 0.16 - 0.08,
          a,
          rnd() * 0.16 - 0.08,
        ];
        whites.push({ p, r: tilt, s: [1.32, 1.1, 1.14] });
        yolks.push({
          p: [p[0], p[1] + 0.012, p[2]],
          r: tilt,
          s: [1.15, 0.5, 1.15],
        });
      }
      pie.add(
        instances(
          lathe(
            [
              [0, -0.02],
              [0.13, -0.02],
              [0.145, 0],
              [0.13, 0.02],
              [0, 0.02],
            ],
            32,
          ),
          glaze("#fffdf8", 0.3),
          whites,
        ),
        instances(
          new THREE.SphereGeometry(0.078, 24, 14),
          glaze("#ffbe2e", 0.42),
          yolks,
        ),
      );
      // maionese: un filo unico a zig zag, come dalla bottiglia
      const mayo: [number, number, number][] = [];
      for (let i = 0; i <= 7; i++) {
        const z = -0.54 + (i / 7) * 1.08;
        const half = Math.sqrt(Math.max(0, 0.62 ** 2 - z * z));
        mayo.push([(i % 2 ? 1 : -1) * half * 0.94, 0.19, z]);
      }
      pie.add(mesh(tube(mayo, 0.017, 200, 10), glaze("#fff1bf", 0.25)));
      add(pizza);

      /* ---------- macchina fotografica ---------- */
      const cam = desk(2.55, 0.5, -0.38);
      const black = clay("#2a2633", 0.55);
      const leather = clay("#8a5cd6", 0.9);
      const silver = clay("#e6e3ea", 0.28, { metalness: 0.6 });
      const lensTurn = new THREE.Group();
      lensTurn.position.set(-0.05, 0.36, 0.2);
      lensTurn.rotation.x = Math.PI / 2;
      lensTurn.add(
        mesh(cylinder(0.29, 0.31, 0.12), silver, [0, 0.05, 0]),
        mesh(cylinder(0.27, 0.27, 0.2), black, [0, 0.2, 0]),
        // ghiera zigrinata
        instances(
          box(0.022, 0.11, 0.03, 0.008, 1),
          clay("#46405a", 0.6),
          Array.from({ length: 36 }, (_, i) => {
            const a = (i / 36) * Math.PI * 2;
            return {
              p: [Math.cos(a) * 0.272, 0.2, Math.sin(a) * 0.272] as [
                number,
                number,
                number,
              ],
              r: [0, -a, 0] as [number, number, number],
            };
          }),
        ),
        mesh(
          lathe([
            [0.17, 0.3],
            [0.25, 0.36],
            [0.26, 0.3],
            [0.26, 0.24],
          ]),
          black,
        ),
        mesh(
          new THREE.TorusGeometry(0.245, 0.016, 10, 48),
          silver,
          [0, 0.355, 0],
          [Math.PI / 2, 0, 0],
        ),
      );
      const glass = mesh(
        new THREE.SphereGeometry(0.27, 40, 20, 0, Math.PI * 2, 0, 0.72),
        new THREE.MeshPhysicalMaterial({
          color: "#2b2158",
          roughness: 0.05,
          clearcoat: 1,
          iridescence: 0.8,
          iridescenceIOR: 1.6,
        }),
        [0, 0.09, 0],
      );
      lensTurn.add(glass);
      cam.add(
        mesh(box(1.2, 0.5, 0.36, 0.07, 4), leather, [0, 0.36, 0]),
        mesh(box(1.2, 0.13, 0.35, 0.05, 4), silver, [0, 0.65, 0]),
        mesh(box(1.2, 0.09, 0.35, 0.04, 4), silver, [0, 0.07, 0]),
        mesh(box(0.42, 0.2, 0.3, 0.05, 4), silver, [-0.05, 0.77, 0]),
        lensTurn,
      );
      add(cam);
      const camDetail = desk(2.55, 0.5, -0.38);
      camDetail.add(
        mesh(cylinder(0.075, 0.075, 0.08, 28), black, [0.42, 0.75, 0]),
        mesh(
          cylinder(0.045, 0.045, 0.06, 20),
          glaze(CLR.blush),
          [0.42, 0.81, 0],
        ),
        mesh(cylinder(0.1, 0.1, 0.07, 28), black, [-0.44, 0.75, 0]),
        mesh(
          box(0.2, 0.1, 0.03, 0.015),
          glaze("#1d1730", 0.1),
          [-0.05, 0.78, 0.15],
        ),
        mesh(
          box(0.13, 0.08, 0.03, 0.015),
          glaze("#fff7dc", 0.15),
          [0.42, 0.55, 0.18],
        ),
        // tracolla
        mesh(
          tube(
            [
              [-0.6, 0.6, 0],
              [-0.86, 0.32, 0.2],
              [-0.72, 0.03, 0.5],
              [-0.1, 0.02, 0.66],
              [0.55, 0.02, 0.52],
              [0.86, 0.3, 0.2],
              [0.6, 0.6, 0],
            ],
            0.028,
            70,
          ),
          clay(CLR.yellow, 0.8),
        ),
      );
      detail(camDetail);

      /* ---------- fiori ---------- */
      const vase = desk(2.55, -0.62);
      vase.add(
        mesh(
          lathe([
            [0, 0],
            [0.24, 0],
            [0.36, 0.2],
            [0.35, 0.42],
            [0.18, 0.66],
            [0.2, 0.78],
            [0.16, 0.78],
            [0.14, 0.66],
            [0, 0.6],
          ]),
          glaze("#7fb9f7", 0.22, { side: THREE.DoubleSide }),
        ),
      );
      const stems: THREE.BufferGeometry[] = [];
      const petals: Parameters<typeof instances>[2] = [];
      const hearts: Parameters<typeof instances>[2] = [];
      const leaves: Parameters<typeof instances>[2] = [];
      const bloom = new THREE.Object3D();
      const petal = new THREE.Object3D();
      bloom.add(petal);
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const at = new THREE.Vector3();
      const flowers: [number, number, number, number, string][] = [
        [-0.42, 1.42, 0.16, 0.3, "#ff8fbd"],
        [0.02, 1.78, 0.02, 0.34, "#ffd34d"],
        [0.46, 1.5, 0.12, 0.31, "#ffffff"],
        [-0.16, 1.2, 0.36, 0.25, "#c6a8fb"],
        [0.32, 1.12, 0.38, 0.24, "#ff9f80"],
        [-0.62, 1.05, 0, 0.22, "#ffffff"],
        [0.7, 1.12, -0.08, 0.22, "#ff8fbd"],
      ];
      flowers.forEach(([x, y, z, size, color], i) => {
        stems.push(
          tube(
            [
              [x * 0.12, 0.35, z * 0.12],
              [x * 0.35, 0.8, z * 0.3],
              [x * 0.85, y * 0.82, z * 0.8],
              [x, y, z],
            ],
            0.018,
            24,
            7,
          ),
        );
        // la corolla guarda in fuori e verso chi entra
        bloom.position.set(x, y, z);
        bloom.rotation.set(1.02 - y * 0.12, 0, -x * 0.55);
        const layers = i % 3 === 1 ? 2 : 1;
        for (let l = 0; l < layers; l++) {
          const n = i % 2 ? 9 : 7;
          for (let k = 0; k < n; k++) {
            const a = ((k + l * 0.5) / n) * Math.PI * 2;
            const reach = size * (0.62 - l * 0.2);
            petal.position.set(
              Math.cos(a) * reach,
              0.03 + l * 0.05,
              Math.sin(a) * reach,
            );
            petal.rotation.set(0, -a, 0.38 + l * 0.35 + rnd() * 0.12);
            bloom.updateMatrixWorld();
            petal.getWorldPosition(at);
            e.setFromQuaternion(petal.getWorldQuaternion(q));
            petals.push({
              p: [at.x, at.y, at.z],
              r: [e.x, e.y, e.z],
              s: [size * 0.52, size * 0.1, size * (0.27 + (i % 2 ? 0 : 0.07))],
              c: color,
            });
          }
        }
        petal.position.set(0, 0.06, 0);
        bloom.updateMatrixWorld();
        petal.getWorldPosition(at);
        hearts.push({
          p: [at.x, at.y, at.z],
          s: size * 0.3,
          c: color === "#ffd34d" ? "#c9772f" : "#ffcf33",
        });
        if (i < 5)
          leaves.push({
            p: [x * 0.6, y * 0.62, z * 0.6 + 0.04],
            r: [0.3, i * 1.9, 0.7 * Math.sign(x || 1)],
            s: [0.24, 0.02, 0.09],
          });
      });
      vase.add(
        mesh(merge(stems), clay("#5fa06f", 0.8)),
        instances(
          new THREE.SphereGeometry(1, 18, 12),
          clay("#ffffff", 0.75),
          petals,
        ),
        instances(
          new THREE.SphereGeometry(1, 18, 12),
          clay("#ffffff", 0.95),
          hearts,
        ),
        instances(
          new THREE.SphereGeometry(1, 16, 8),
          clay("#79b97f", 0.8),
          leaves,
        ),
      );
      add(vase);
      onUpdate((time, near) => {
        // i fiori si muovono appena, come se fosse entrata aria dalla porta
        vase.rotation.z = Math.sin(time * 0.9) * 0.012 * near;
      });
    },
  );
}

/** Schermo del Mac: un saluto, disegnato al volo */
function screenTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 576;
  const g = c.getContext("2d");
  if (g) {
    const sky = g.createLinearGradient(0, 0, 0, 576);
    sky.addColorStop(0, CLR.sky);
    sky.addColorStop(0.55, CLR.lilac);
    sky.addColorStop(1, CLR.pink);
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 576);
    // finestra di un editor
    g.fillStyle = "#1d1730";
    g.beginPath();
    g.roundRect(120, 84, 784, 408, 26);
    g.fill();
    ["#ff7fbf", "#ffcf33", "#86c5ff"].forEach((color, i) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(162 + i * 34, 122, 10, 0, 7);
      g.fill();
    });
    g.fillStyle = "#fbf8ff";
    g.font = '800 150px "MuseoModerno Variable", sans-serif';
    g.textAlign = "center";
    g.fillText("ciao!", 512, 345);
    ["#c2a6f7", "#86c5ff", "#ffafd8"].forEach((color, i) => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(362 + i * 104, 410, 84, 14, 7);
      g.fill();
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
