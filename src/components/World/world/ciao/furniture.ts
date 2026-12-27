import * as THREE from "three";
import { random } from "../config";
import { box, cylinder, extrude, lathe, tube } from "../kit";
import type { Put } from "./watercolor";

/*
 * I mobili e gli oggetti del salotto di Meg, tutti dipinti ad acquerello. Ogni funzione mette i pezzi nel
 * mucchio (`put`) nelle coordinate dell'oggetto: base a y = 0, fronte verso z+.
 * Misure in raggi del pupo.
 */

type V3 = [number, number, number];
const PI = Math.PI;
/** Giallo del gambo della lampada, della cornice e del cubo */
export const YELLOW = "#ffcf3f";
const ball = (r: number, w = 36, h = 24) => new THREE.SphereGeometry(r, w, h);
/** Solido da una pianta (x, profondità) alzato di h */
const slab = (plan: THREE.Shape, h: number, bevel: number, curve = 24) =>
  extrude(plan, h, bevel, curve).rotateX(-PI / 2);

/** Contorno chiuso e morbido, dal raggio in funzione dell'angolo */
export function blob(
  a: number,
  b: number,
  f: (t: number) => number,
  n = 96,
): THREE.Shape {
  const pts = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * PI * 2;
    return new THREE.Vector2(Math.cos(t) * a * f(t), Math.sin(t) * b * f(t));
  });
  return new THREE.Shape(pts);
}

/* ---------- divanetto blu, a palle ---------- */

/** Dove siede il pupo: altezza della conca tra le palle davanti e quelle dietro */
export const SOFA_SEAT = 1.08;

export function sofa(put: Put) {
  const blues = ["#7199ea", "#6590e4", "#7da5ee"];
  let i = 0;
  const puff = (at: V3, r: number, s: V3) =>
    put(ball(r, 40, 28), blues[i++ % 3], at, [0, i, 0], s);
  // quattro file di palle, schiacciate una sull'altra: davanti, seduta, schiena, testa
  for (const x of [-0.98, 0, 0.98]) {
    const mid = x === 0;
    puff([x, 0.6, 0.98], 0.7, [1.02, 0.94, 1.12]);
    puff([x * 1.04, mid ? 0.56 : 0.82, -0.12], 0.72, [1.02, 0.9, 1.08]);
    puff([x * 1.02, mid ? 1.42 : 1.56, -1.18], 0.7, [1.04, 0.98, 0.98]);
  }
  for (const x of [-0.6, 0.6]) puff([x, 2.38, -1.52], 0.72, [1.06, 0.92, 0.96]);
}

/* ---------- specchio ondulato ---------- */

/** Contorno dello specchio, centrato: i lati ondeggiano, uno allo specchio dell'altro */
export function wavy(w: number, h: number, amp: number, waves: number) {
  const right: THREE.Vector2[] = [];
  const r = 0.42;
  const n = 120;
  for (let i = 0; i <= n; i++) {
    const y = -h / 2 + (i / n) * h;
    const over = Math.max(0, Math.abs(y) - (h / 2 - r)) / r;
    const corner = r * (1 - Math.sqrt(Math.max(0, 1 - over * over)));
    const wave = amp * Math.cos((i / n) * PI * 2 * waves) * (1 - over);
    right.push(new THREE.Vector2(w / 2 - corner - wave, y));
  }
  const left = right.map((p) => new THREE.Vector2(-p.x, p.y)).reverse();
  return [...right, ...left];
}

export function mirrorFrame(put: Put, outline: THREE.Vector2[]) {
  const line = new THREE.CatmullRomCurve3(
    outline
      .filter((_, i) => i % 2 === 0)
      .map((p) => new THREE.Vector3(p.x, p.y, 0)),
    true,
  );
  put(new THREE.TubeGeometry(line, 260, 0.2, 14, true), "#fff8ee");
}

/* ---------- cassapanca rosa e quello che ci sta sopra ---------- */

export function chest(put: Put, w: number, h: number) {
  const pink = "#f58bb0";
  put(box(w - 0.2, h - 0.1, 1.3, 0.12, 4), pink, [0, h / 2, -0.12]);
  put(box(w + 0.06, 0.2, 1.6, 0.1, 4), "#f897b9", [0, h - 0.1, -0.02]);
  put(box(w + 0.02, 0.14, 1.54, 0.07, 4), pink, [0, 0.07, -0.02]);
  // fronte a canne
  const n = Math.round(w / 0.3);
  const step = (w - 0.12) / n;
  for (let i = 0; i < n; i++)
    put(
      cylinder(step * 0.56, step * 0.56, h - 0.28, 18),
      i % 2 ? pink : "#f793b6",
      [-w / 2 + 0.06 + step * (i + 0.5), h / 2 - 0.02, 0.54],
    );
}

/** Lampada a fungo: cappello blu, gambo giallo */
export function mushroomLamp(put: Put) {
  put(
    lathe(
      [
        [0, 0],
        [0.32, 0],
        [0.33, 0.05],
        [0.2, 0.14],
        [0.12, 0.34],
        [0.1, 0.7],
        [0.13, 1.02],
        [0, 1.04],
      ],
      32,
    ),
    YELLOW,
  );
  put(
    lathe(
      [
        [0, 0.96],
        [0.62, 0.92],
        [0.66, 0.95],
        [0.64, 1.1],
        [0.54, 1.3],
        [0.36, 1.45],
        [0.16, 1.52],
        [0, 1.53],
      ],
      44,
    ),
    "#2f6fe0",
  );
}

/** Lumino color panna in un bicchierino */
export function votive(put: Put) {
  put(cylinder(0.15, 0.12, 0.28, 24), "#ffe7c4", [0, 0.14, 0]);
  put(ball(0.05, 12, 8), "#ffab3d", [0, 0.31, 0], [0, 0, 0], [0.8, 1.5, 0.8]);
}

/** Macchina fotografica nera, semplice: corpo, mirino, ghiere, obiettivo */
export function camera(put: Put) {
  const black = "#4a4568";
  put(box(1.12, 0.62, 0.36, 0.09, 4), black, [0, 0.33, 0]);
  put(box(1.06, 0.13, 0.33, 0.05, 4), "#5a5479", [0, 0.66, 0]);
  put(box(0.36, 0.2, 0.34, 0.07, 4), black, [0, 0.76, 0]);
  put(cylinder(0.1, 0.1, 0.1, 20), "#6a6489", [0.3, 0.75, 0]);
  put(cylinder(0.075, 0.075, 0.09, 20), "#6a6489", [0.46, 0.74, 0.02]);
  put(cylinder(0.09, 0.09, 0.08, 20), "#6a6489", [-0.36, 0.74, 0]);
  const front: V3 = [PI / 2, 0, 0];
  put(cylinder(0.28, 0.3, 0.2, 32), "#575174", [0, 0.35, 0.26], front);
  put(cylinder(0.25, 0.25, 0.2, 32), "#35304f", [0, 0.35, 0.42], front);
  // vetro dell'obiettivo: blu, con un riflesso di cielo
  put(
    new THREE.SphereGeometry(0.21, 32, 16, 0, PI * 2, 0, 0.9),
    (p) => (p.x < -0.02 && p.z < -0.02 ? "#b9d2fb" : "#5266b8"),
    [0, 0.35, 0.4],
    [PI / 2, 0, 0],
  );
}

/** Mensola coi libri: dritti, uno inclinato, qualcuno sdraiato */
export function shelf(put: Put, w: number, seed: number) {
  const rnd = random(seed);
  const covers = [
    "#2f6fe0",
    "#ffb01f",
    "#ff6a3d",
    "#f06aa8",
    "#fff1dc",
    "#58b06a",
    "#8d6be0",
    "#e2303c",
    "#79b8f5",
  ];
  put(box(w, 0.16, 0.86, 0.07, 3), "#fff6e9");
  const top = 0.09;
  let x = -w / 2 + 0.16;
  let last = -1;
  const pick = () => {
    let k = Math.floor(rnd() * covers.length);
    if (k === last) k = (k + 1) % covers.length;
    last = k;
    return covers[k];
  };
  const upright = w / 2 - 1.05;
  while (x < upright) {
    const t = 0.13 + rnd() * 0.13;
    const h = 0.72 + rnd() * 0.34;
    const d = 0.5 + rnd() * 0.12;
    const color = pick();
    put(box(t, h, d, 0.035, 2), color, [x + t / 2, top + h / 2, 0]);
    // fascetta sul dorso
    if (rnd() > 0.45)
      put(box(t + 0.012, 0.07, 0.04, 0.015, 1), "#fff6e9", [
        x + t / 2,
        top + h * 0.76,
        d / 2,
      ]);
    x += t + 0.02;
  }
  put(
    box(0.16, 0.86, 0.54, 0.035, 2),
    pick(),
    [x + 0.2, top + 0.42, 0],
    [0, 0, 0.24],
  );
  // sdraiati, in fondo
  let y = top;
  for (let i = 0; i < 3; i++) {
    const t = 0.13 + rnd() * 0.05;
    put(
      box(0.72 - i * 0.05, t, 0.56, 0.035, 2),
      pick(),
      [w / 2 - 0.46, y + t / 2, 0.02],
      [0, (rnd() - 0.5) * 0.3, 0],
    );
    y += t;
  }
}

/* ---------- tavolino: quello che ci sta sopra ---------- */

/* ---------- cubo giallo, vaso e gerbere ---------- */

export function vase(put: Put) {
  const patches = [
    "#fff3e2",
    "#f2a13b",
    "#5aa7e8",
    "#f28bb0",
    "#62b77a",
    "#8d6be0",
  ];
  const seeds = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.4;
    const y = 0.05 + (0.82 * (i + 0.5)) / 22;
    return new THREE.Vector3(Math.cos(a) * 0.42, y, Math.sin(a) * 0.42);
  });
  put(
    lathe(
      [
        [0, 0],
        [0.22, 0],
        [0.36, 0.14],
        [0.43, 0.34],
        [0.4, 0.54],
        [0.26, 0.72],
        [0.17, 0.82],
        [0.2, 0.92],
        [0.15, 0.92],
        [0, 0.8],
      ].flatMap((p, i, all) => {
        // profilo più fitto: le macchie di colore hanno il bordo netto
        const q = all[i + 1];
        if (!q) return [p as [number, number]];
        return [0, 0.2, 0.4, 0.6, 0.8].map(
          (t) =>
            [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as [
              number,
              number,
            ],
        );
      }),
      96,
    ),
    (p) => {
      let best = 0;
      let d = 9;
      seeds.forEach((s, i) => {
        const k = s.distanceToSquared(p);
        if (k < d) {
          d = k;
          best = i;
        }
      });
      return patches[(best * 7) % patches.length];
    },
  );
}

/* ---------- piante ---------- */

/** Piattino verde dal bordo a onde: il profilo parte da sotto, così il fondo è chiuso */
export function dish(put: Put) {
  const g = lathe(
    [
      [0, 0],
      [0.3, 0],
      [0.46, 0.05],
      [0.57, 0.17],
      [0.53, 0.19],
      [0.43, 0.1],
      [0.3, 0.06],
      [0, 0.06],
    ],
    72,
  );
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const r = Math.hypot(p.getX(i), p.getZ(i));
    const k = 1 + 0.12 * Math.cos(a * 9) * Math.min(1, r / 0.5) ** 2;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  put(g, "#8fd07c");
}

const LAPTOP = { w: 1.7, h: 1.12, tilt: -0.24 };

/** Computer portatile, semplice: base, un'unica tastiera piena, schermo con una sfumatura */
export function laptop(put: Put, gradient: (t: number) => THREE.Color) {
  const { w, h, tilt } = LAPTOP;
  const shell = "#e6e2f4";
  put(box(w, 0.1, 1.1, 0.05, 3), shell, [0, 0.05, 0]);
  put(box(w - 0.3, 0.03, 0.5, 0.014, 2), "#c3bce0", [0, 0.1, -0.14]);
  const lid: V3 = [
    0,
    0.07 + (h / 2) * Math.cos(tilt),
    -0.54 + (h / 2) * Math.sin(tilt),
  ];
  put(box(w, h, 0.08, 0.04, 3), shell, lid, [tilt, 0, 0]);
  const screen = new THREE.PlaneGeometry(w - 0.16, h - 0.16, 1, 16);
  put(
    screen.translate(0, 0, 0.06),
    (p) => gradient(p.y / (h - 0.16) + 0.5),
    lid,
    [tilt, 0, 0],
  );
}

/** Petalo di tulipano: pancia in basso, punta in alto. Base a y = 0, alto 1 */
function petal() {
  const g = ball(1, 14, 12);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) * 0.5 + 0.5;
    const k = 1 - 0.62 * y ** 2.2;
    p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Mazzo di tulipani arancioni, dalla bocca del vaso (y = 0) */
export function tulips(put: Put) {
  const up = new THREE.Vector3(0, 1, 0);
  const shape = petal();
  // x, y, z della corolla e misura: quelli esterni si piegano di più
  const heads: V3[] = [
    [-0.86, 0.52, 0.12],
    [-0.52, 0.98, 0.02],
    [-0.12, 1.24, -0.08],
    [0.34, 1.12, 0],
    [0.7, 0.78, 0.1],
    [-0.26, 0.7, 0.36],
    [0.26, 0.62, 0.42],
  ];
  const oranges = ["#ff8a3d", "#f9702a", "#ffa04d"];
  for (const [i, [x, y, z]] of heads.entries()) {
    put(
      tube(
        [
          [x * 0.08, -0.3, z * 0.08],
          [x * 0.34, y * 0.5, z * 0.4],
          [x, y, z],
        ],
        0.034,
        16,
        8,
      ),
      "#7fb573",
    );
    const dir = new THREE.Vector3(x * 0.75, 1, z * 0.7).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(up, dir);
    for (let k = 0; k < 6; k++) {
      const inner = k % 2;
      const a = (k / 6) * PI * 2 + i;
      const m = new THREE.Matrix4()
        .compose(
          new THREE.Vector3(x, y - 0.03, z),
          turn,
          new THREE.Vector3(1, 1, 1),
        )
        .multiply(new THREE.Matrix4().makeRotationY(a))
        .multiply(
          new THREE.Matrix4().compose(
            new THREE.Vector3(0, 0, inner ? 0.075 : 0.1),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0, 0)),
            new THREE.Vector3(0.135, inner ? 0.46 : 0.43, 0.085),
          ),
        );
      put(shape.clone().applyMatrix4(m), oranges[(i + inner) % 3]);
    }
  }
  // foglie lunghe, che escono dal vaso e ricadono
  for (const [i, a] of [0.2, 1.3, 2.4, 3.3, 5.2].entries()) {
    const leaf = petal();
    const p = leaf.getAttribute("position");
    const long = 1.05 - (i % 3) * 0.15;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k);
      p.setXYZ(
        k,
        p.getX(k) * 0.12,
        t * long - t * t * 0.28,
        p.getZ(k) * 0.03 + 0.08 + t * t * 0.62,
      );
    }
    leaf.computeVertexNormals();
    put(leaf, i % 2 ? "#8cc07c" : "#74ab6c", [0, -0.12, 0], [0, a, 0]);
  }
}

/**
 * Cubo giallo: il piano è più chiaro e gli spigoli sono ripassati a pennello, così si legge
 * dove finisce la facciata e dove comincia il sopra.
 */
export function cube(put: Put, w: number, h: number) {
  put(box(w, h - 0.08, w, 0.03, 2), "#ffc42e", [0, h / 2 - 0.04, 0]);
  put(box(w + 0.1, 0.12, w + 0.1, 0.04, 3), "#fff0b4", [0, h - 0.06, 0]);
  const ink = "#b8720a";
  const line = (a: V3, b: V3, r: number) =>
    put(
      tube(
        [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b],
        r,
      ),
      ink,
    );
  const e = w / 2 + 0.01;
  const y = h - 0.14;
  for (const s of [-1, 1]) {
    // sotto al bordo del piano: finisce la facciata
    line([-e, y, s * e], [e, y, s * e], 0.036);
    line([s * e, y, -e], [s * e, y, e], 0.036);
    for (const z of [-1, 1])
      line([s * e, 0.03, z * e], [s * e, y, z * e], 0.024);
  }
}

/** Pianta dalle foglie larghe: il vaso qui, foglie e fusto (che si muovono) in `ficus` */
export function ficusPot(put: Put) {
  put(
    lathe(
      [
        [0, 0],
        [0.4, 0],
        [0.44, 0.05],
        [0.56, 0.72],
        [0.62, 0.74],
        [0.62, 0.9],
        [0.53, 0.9],
        [0.5, 0.78],
        [0, 0.78],
      ],
      48,
    ),
    "#f58f72",
  );
  put(cylinder(0.5, 0.5, 0.04, 32), "#a9806e", [0, 0.8, 0]);
}

export function ficus(put: Put) {
  // direzione, altezza, distanza, lunghezza, quanto pende
  const leaves: [number, number, number, number, number][] = [
    [-0.3, 1.9, 0.5, 0.56, 0.3],
    [0.5, 1.55, 0.6, 0.58, 0.12],
    [1.4, 1.35, 0.55, 0.5, 0.05],
    [2.5, 1.75, 0.52, 0.52, 0.25],
    [-1.2, 1.4, 0.58, 0.54, 0.05],
    [3.4, 1.45, 0.55, 0.5, 0.1],
    [0.9, 2.2, 0.32, 0.5, 0.65],
    [4.3, 2.0, 0.42, 0.5, 0.4],
    // in cima, dove finisce il fusto
    [0.5, 2.6, 0.16, 0.42, 1.2],
    [3.5, 2.46, 0.24, 0.34, 0.75],
  ];
  put(
    tube(
      [
        [0, 0.7, 0],
        [0.05, 1.4, 0],
        [0, 2.25, 0],
      ],
      0.05,
      20,
      8,
    ),
    "#8d9a6a",
  );
  for (const [i, [a, y, d, l, tip]] of leaves.entries()) {
    const x = Math.cos(a) * d;
    const z = -Math.sin(a) * d;
    put(
      ball(1, 22, 12),
      i % 2 ? "#5f9f74" : "#74b184",
      [x, y, z],
      [0, a, tip],
      [l, 0.045, l * 0.46],
    );
    put(
      tube(
        [
          [0, Math.min(y - 0.3, 2.2), 0],
          [x * 0.3, y - 0.12, z * 0.3],
          [x * 0.6, y - 0.03, z * 0.6],
        ],
        0.03,
        10,
        6,
      ),
      "#7fa56c",
    );
  }
}

export { slab };
