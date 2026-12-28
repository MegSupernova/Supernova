import * as THREE from "three";
import { blob, slab } from "../ciao/furniture";
import type { Put } from "../ciao/watercolor";
import { random } from "../config";
import { box, cylinder, lathe, tube } from "../kit";

/*
 * I mobili dello studio di Meg, dipinti come il salotto. Ogni funzione mette i pezzi nel mucchio
 * (`put`) nelle coordinate dell'oggetto: base a y = 0, fronte verso z+. Misure in raggi del pupo.
 */

type V3 = [number, number, number];
const PI = Math.PI;
const CREAM = "#fff6e6";
const VIOLET = "#9d95f0";
const CORAL = "#ff8577";
const SAGE = "#8fcaa8";

const ball = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
/** Solido tornito dal profilo morbido: bastano pochi punti */
const turned = (profile: [number, number][], seg = 26, steps = 18) =>
  lathe(
    new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)))
      .getPoints(steps)
      .map((p): [number, number] => [Math.max(0, p.x), p.y]),
    seg,
  );
/** Legno chiaro: venature lunghe, appena mosse */
const pine = (p: THREE.Vector3) => {
  const v = Math.sin(p.x * 9 + 0.8 * Math.sin(p.y * 2.2) + p.z * 3);
  return v > 0.55 ? "#efbf88" : "#f8d2a2";
};

/* ---------- oggetti: base a y = 0, alti circa 0.7 ---------- */

type Thing = (put: Put) => void;

const wavyVase: Thing = (put) =>
  put(
    turned([
      [0.17, 0],
      [0.23, 0.12],
      [0.17, 0.25],
      [0.23, 0.38],
      [0.17, 0.51],
      [0.22, 0.64],
      [0.16, 0.74],
    ]),
    "#4fb3b0",
  );
const barrel: Thing = (put) =>
  put(
    turned([
      [0.16, 0],
      [0.27, 0.12],
      [0.29, 0.3],
      [0.22, 0.48],
      [0.2, 0.54],
    ]),
    "#f3dfb4",
  );
const flowerVase: Thing = (put) => {
  put(cylinder(0.13, 0.2, 0.44, 24), "#d9d3ee", [0, 0.22, 0]);
  put(
    slab(
      blob(0.3, 0.3, (t) => 1 + 0.12 * Math.cos(8 * t)),
      0.16,
      0.05,
    ),
    "#e6e0f7",
    [0, 0.42, 0],
  );
};
const swirlVase: Thing = (put) =>
  put(
    turned(
      [
        [0.13, 0],
        [0.19, 0.2],
        [0.26, 0.45],
        [0.31, 0.66],
      ],
      50,
      26,
    ),
    (p) =>
      Math.sin(Math.atan2(p.z, p.x) * 5 + 3 * Math.sin(p.y * 9)) > 0
        ? "#4a4568"
        : CREAM,
  );
const basket: Thing = (put) =>
  put(
    new THREE.BoxGeometry(0.8, 0.46, 0.46, 16, 8, 8),
    (p) =>
      (Math.floor((p.x + 9) * 7.5) + Math.floor((p.y + 9) * 8.7)) % 2
        ? "#5a5479"
        : CREAM,
    [0, 0.23, 0],
  );
const loop: Thing = (put) => {
  put(
    tube(
      [
        [-0.24, 0, 0],
        [-0.25, 0.32, 0],
        [0, 0.56, 0],
        [0.25, 0.32, 0],
        [0.24, 0, 0],
      ],
      0.085,
      26,
      9,
    ),
    "#ffe2b8",
  );
  put(ball(0.11), "#fff9ec", [0, 0.33, 0]);
};
const jug: Thing = (put) => {
  put(
    turned([
      [0.18, 0],
      [0.27, 0.12],
      [0.27, 0.3],
      [0.19, 0.44],
      [0.21, 0.62],
      [0.23, 0.68],
    ]),
    "#c3a4ee",
  );
  put(
    tube(
      [
        [0.2, 0.58, 0],
        [0.42, 0.5, 0],
        [0.4, 0.26, 0],
        [0.24, 0.16, 0],
      ],
      0.045,
      14,
      8,
    ),
    "#b998ea",
  );
};
const bubbles: Thing = (put) => {
  put(ball(0.17), "#ff9fbf", [-0.06, 0.17, 0]);
  put(ball(0.15), "#ffb96b", [-0.02, 0.46, 0]);
  put(ball(0.1), "#a9c6fa", [0.18, 0.1, 0.06]);
};
const books =
  (colors: string[], w = 0.86): Thing =>
  (put) =>
    colors.forEach((c, i) => {
      put(
        box(w - i * 0.06, 0.12, 0.52, 0.03, 1),
        c,
        [0, 0.06 + i * 0.125, 0],
        [0, (i % 2 ? -1 : 1) * 0.05, 0],
      );
    });
const upright =
  (seed: number): Thing =>
  (put) => {
    const rnd = random(seed);
    const covers = ["#ffb3cd", "#7fa6ef", CREAM, "#ffcf6b", CORAL, "#8fcaa8"];
    let x = -0.5;
    for (let i = 0; i < 6; i++) {
      const t = 0.1 + rnd() * 0.07;
      const h = 0.58 + rnd() * 0.18;
      put(box(t, h, 0.5, 0.03, 1), covers[(i + seed) % 6], [
        x + t / 2,
        h / 2,
        0,
      ]);
      x += t + 0.015;
    }
  };
/** Due oggetti nello stesso vano, uno sopra o accanto all'altro */
const pair =
  (a: Thing, b: Thing, at: V3): Thing =>
  (put) => {
    a(put);
    b((g, c, p = [0, 0, 0], r, s) =>
      put(g, c, [p[0] + at[0], p[1] + at[1], p[2] + at[2]], r, s),
    );
  };

/* ---------- libreria viola: moduli da due colonne ---------- */

/** `from`: da quale oggetto comincia, così due moduli vicini non sono uguali */
export function bookcase(put: Put, w: number, h: number, from = 0) {
  const depth = 0.95;
  const rows = 6;
  const t = 0.13;
  put(box(w, h, 0.08, 0.03, 2), "#8c84e6", [0, h / 2, -depth / 2 + 0.05]);
  for (const x of [-w / 2 + t / 2, 0, w / 2 - t / 2])
    put(box(t, h, depth, 0.04, 1), VIOLET, [x, h / 2, 0]);
  const step = (h - t) / rows;
  for (let i = 0; i <= rows; i++)
    put(box(w - 0.1, t, depth - 0.02, 0.04, 1), "#a8a0f4", [
      0,
      t / 2 + i * step,
      0,
    ]);
  // dal basso: le cose pesanti giù, quelle leggere in alto
  const cells: Thing[] = [
    upright(1),
    basket,
    books(["#ffcf6b", "#7fa6ef", "#ff9fbf"]),
    barrel,
    pair(books(["#f0609a"]), loop, [0, 0.13, 0]),
    swirlVase,
    flowerVase,
    upright(4),
    pair(books([CREAM, "#ffb3cd"]), bubbles, [0, 0.25, 0]),
    jug,
    wavyVase,
    books(["#8fcaa8", CREAM]),
  ];
  const wide = w / 2 - t * 1.2;
  const k = Math.min(1, wide / 1.15);
  cells.forEach((_, i) => {
    const thing = cells[(i + from) % cells.length];
    const x = ((i % 2) - 0.5) * (w / 2 - t / 4);
    const y = t + Math.floor(i / 2) * step;
    thing((g, c, p = [0, 0, 0], r, s = 1) =>
      put(
        g,
        c,
        [x + p[0] * k, y + p[1] * k, 0.1 + p[2] * k],
        r,
        typeof s === "number" ? s * k : [s[0] * k, s[1] * k, s[2] * k],
      ),
    );
  });
}

/* ---------- scrivania, due schermi, tastiera ---------- */

export function desk(put: Put, w: number, h: number) {
  put(box(w, 0.16, 1.9, 0.07, 3), pine, [0, h - 0.08, 0]);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      put(cylinder(0.09, 0.07, h - 0.14, 16), CREAM, [
        x * (w / 2 - 0.22),
        (h - 0.14) / 2,
        z * 0.76,
      ]);
  put(box(w - 0.5, 0.26, 0.1, 0.04, 2), CREAM, [0, h - 0.28, -0.7]);
}

/** Uno schermo sul suo piede; `gradient`: 0 in basso, 1 in alto */
export function monitor(put: Put, gradient: (t: number) => THREE.Color) {
  const [w, h] = [1.8, 1.12];
  put(
    slab(
      blob(0.36, 0.24, () => 1, 32),
      0.06,
      0.02,
    ),
    "#dcd6f0",
  );
  put(cylinder(0.05, 0.06, 0.5, 14), "#dcd6f0", [0, 0.28, -0.06]);
  put(box(w, h, 0.09, 0.04, 3), "#f1edfb", [0, 0.4 + h / 2, 0]);
  put(
    new THREE.PlaneGeometry(w - 0.12, h - 0.12, 1, 14).translate(0, 0, 0.055),
    (p) => gradient(p.y / (h - 0.12) + 0.5),
    [0, 0.4 + h / 2, 0],
  );
}

export function keyboard(put: Put) {
  put(box(1.15, 0.06, 0.36, 0.03, 2), "#f1edfb", [0, 0.03, 0]);
  for (let i = 0; i < 3; i++)
    put(box(1.02, 0.03, 0.075, 0.012, 1), "#cfc6ee", [0, 0.07, -0.1 + i * 0.1]);
  put(ball(1, 18, 12), CREAM, [0.86, 0.02, 0.02], [0, 0, 0], [0.1, 0.07, 0.15]);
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

/* ---------- mensola ad arco: il pothos che scende e la pianta grassa ---------- */

/** Telaio sottile appeso al muro: piano a y = 0, due archi con gli angoli tondi */
export function archShelf(put: Put, w: number, h: number) {
  const depth = 0.8;
  const r = 0.75;
  const x = w / 2;
  const turn = (cx: number, from: number): V3[] =>
    [0, 0.25, 0.5, 0.75, 1].map((k) => {
      const a = from - (k * PI) / 2;
      return [cx + Math.cos(a) * r, h - r + Math.sin(a) * r, 0];
    });
  const line: V3[] = [
    [-x, 0, 0],
    [-x, (h - r) / 2, 0],
    ...turn(-x + r, PI),
    [0, h, 0],
    ...turn(x - r, PI / 2),
    [x, (h - r) / 2, 0],
    [x, 0, 0],
  ];
  for (const z of [-depth / 2, depth / 2])
    put(tube(line, 0.045, 90, 7), SAGE, [0, 0, z]);
  // piano e traversi
  put(box(w + 0.09, 0.08, depth + 0.09, 0.03, 2), SAGE);
  for (const [tx, ty] of [
    [-x, (h - r) * 0.98],
    [x, (h - r) * 0.98],
    [-x + r, h],
    [x - r, h],
  ])
    put(cylinder(0.035, 0.035, depth, 8), SAGE, [tx, ty, 0], [PI / 2, 0, 0]);
}

export function clayPot(put: Put) {
  put(
    lathe(
      [
        [0, 0],
        [0.26, 0],
        [0.35, 0.42],
        [0.39, 0.43],
        [0.39, 0.55],
        [0.32, 0.55],
        [0.3, 0.48],
        [0, 0.48],
      ],
      36,
    ),
    "#f09a7c",
  );
}

/** Foglia a cuore: larga vicino al picciolo, a punta in fondo (verso y-) */
function heart() {
  const g = ball(1, 8, 8);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 0.5 + 0.5 * y; // 0 in punta, 1 al picciolo
    p.setXYZ(
      i,
      p.getX(i) * (0.35 + 0.65 * Math.sqrt(k)) * 0.8,
      y - 0.8,
      p.getZ(i) * 0.1 + 0.12 * (1 - y * y),
    );
  }
  g.computeVertexNormals();
  return g;
}

/** Pothos: un ciuffo in cima e i rami che scendono dal davanti, lunghi come in `falls` */
export function pothos(put: Put, falls: number[], seed: number) {
  const rnd = random(seed);
  const greens = ["#7cc08a", "#9bd08c", "#63ad84", "#b9dc92"];
  const leaf = heart();
  const place = (at: V3, turn: number, tip: number, size: number) =>
    put(leaf, greens[Math.floor(rnd() * 4)], at, [tip, turn, 0], size);
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4;
    const d = 0.14 + 0.26 * Math.sqrt(i / 15);
    place(
      [Math.sin(a) * d, 0.94 - d * 0.55, Math.cos(a) * d],
      a,
      -0.75 - rnd() * 0.4,
      0.17 + rnd() * 0.05,
    );
  }
  falls.forEach((fall, i) => {
    const x = (i - (falls.length - 1) / 2) * 0.26;
    const drift = (rnd() - 0.5) * 0.5;
    const curve = new THREE.CatmullRomCurve3(
      (
        [
          [x * 0.6, 0.5, 0.18],
          [x, 0.62, 0.44],
          [x * 1.2, 0.1, 0.56],
          [x * 1.2 + drift * 0.6, -fall * 0.55, 0.53],
          [x * 1.2 + drift, -fall, 0.5],
        ] as V3[]
      ).map((p) => new THREE.Vector3(...p)),
    );
    put(new THREE.TubeGeometry(curve, 24, 0.018, 5), "#7fae74");
    const n = Math.round(3 + fall * 5.5);
    for (let k = 1; k <= n; k++) {
      const p = curve.getPointAt(k / n);
      const side = k % 2 ? 1 : -1;
      place(
        [p.x + side * 0.05, p.y + 0.04, p.z + 0.03],
        side * (0.5 + rnd() * 0.4),
        -0.15 - rnd() * 0.25,
        0.13 + 0.06 * (1 - k / n) + rnd() * 0.03,
      );
    }
  });
}

/** Pianta grassa: una palla a coste con la figlia accanto e un fiore rosa. Terra a y = 0.48 */
export function cactus(put: Put) {
  const ribs = (r: number) => {
    const g = ball(r, 60, 14);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 - 0.13 * (0.5 - 0.5 * Math.cos(a * 10));
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const stripes = (p: THREE.Vector3) =>
    Math.cos(Math.atan2(p.z, p.x) * 10) > 0.2 ? "#8ccf9a" : "#4f9f7c";
  put(ribs(0.36), stripes, [-0.04, 0.8, 0], [0, 0, 0], [1, 1.25, 1]);
  put(ribs(0.17), stripes, [0.29, 0.66, 0.14], [0, 0, -0.25], [1, 1.2, 1]);
  const petal = ball(0.1, 8, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    put(
      petal,
      i % 2 ? "#ff86ae" : "#ff9fbf",
      [-0.04 + Math.cos(a) * 0.1, 1.27, Math.sin(a) * 0.1],
      [0, -a, 0.5],
      [1.2, 0.5, 0.75],
    );
  }
  put(ball(0.06, 10, 8), "#ffd56b", [-0.04, 1.3, 0]);
}

/* ---------- mobile basso di legno, e quello che ci sta sopra ---------- */

export function sideboard(put: Put, w: number, h: number) {
  const doors = 3;
  const step = w / doors;
  put(box(w, h, 1.3, 0.05, 3), "#e9b884", [0, h / 2, 0]);
  put(box(w + 0.05, 0.1, 1.4, 0.04, 2), "#fbdcb2", [0, h - 0.04, 0.02]);
  for (let i = 0; i < doors; i++) {
    const planks = 3;
    for (let k = 0; k < planks; k++) {
      const pw = (step - 0.06) / planks;
      put(
        box(pw - 0.012, h - 0.18, 0.09, 0.02, 1),
        k % 2 ? "#f6cd9b" : "#fad7a9",
        [-w / 2 + i * step + 0.03 + pw * (k + 0.5), h / 2 - 0.05, 0.65],
      );
    }
    // qualche nodo del pino
    for (const [u, v] of [
      [0.28, 0.66],
      [0.62, 0.3],
    ])
      put(
        ball(0.05, 12, 8),
        "#c98b58",
        [-w / 2 + (i + u + 0.06 * i) * step * 0.95, h * v, 0.695],
        [0, 0, 0],
        [0.8, 1.2, 0.18],
      );
  }
}

/** Scatola blu con sopra quella a righe */
export function boxes(put: Put) {
  put(box(1, 0.24, 0.66, 0.03, 2), "#7f97ee", [0, 0.12, 0]);
  put(
    new THREE.BoxGeometry(0.62, 0.32, 0.42, 36, 1, 1),
    (p) => (Math.floor((p.x + 0.32) / 0.069) % 2 ? CORAL : CREAM),
    [0.05, 0.4, 0],
  );
}
/** Candela alta sul portacandele a bolle */
export function candle(put: Put) {
  for (const [x, y, r] of [
    [-0.1, 0.12, 0.13],
    [0.1, 0.12, 0.13],
    [0, 0.28, 0.12],
  ])
    put(ball(r), "#ffe59a", [x, y, 0.02]);
  put(cylinder(0.045, 0.06, 0.72, 14), "#6cc3a0", [0, 0.74, 0]);
}
/** Pinguino di peluche, seduto */
export function penguin(put: Put) {
  const coat = "#35313f";
  const beak = "#ffb04f";
  put(ball(0.4, 24, 16), coat, [0, 0.42, 0], [0, 0, 0], [1, 1.08, 0.92]);
  put(
    ball(0.33, 16, 12),
    "#fffaf0",
    [0, 0.4, 0.13],
    [0, 0, 0],
    [0.92, 1, 0.84],
  );
  put(ball(0.33, 24, 16), coat, [0, 0.98, 0], [0, 0, 0], [1.04, 0.96, 0.96]);
  for (const s of [-1, 1]) {
    // la mascherina chiara, a cuore
    put(
      ball(0.19, 18, 12),
      "#fffaf0",
      [s * 0.115, 0.97, 0.18],
      [0, 0, 0],
      [0.95, 1.1, 0.78],
    );
    put(ball(0.036, 10, 8), "#2b2540", [s * 0.13, 1.03, 0.323]);
    put(
      ball(0.05, 10, 8),
      "#ffb3cd",
      [s * 0.215, 0.92, 0.285],
      [0, 0, 0],
      [1, 0.7, 0.5],
    );
    put(
      ball(0.2, 16, 12),
      coat,
      [s * 0.4, 0.47, 0.04],
      [0, 0, s * 0.42],
      [0.42, 1.25, 0.72],
    );
    put(
      ball(0.1, 14, 10),
      coat,
      [s * 0.17, 0.05, 0.36],
      [0, s * 0.25, 0],
      [0.95, 0.5, 1.2],
    );
  }
  put(ball(0.07, 16, 12), beak, [0, 0.94, 0.35], [0, 0, 0], [1.15, 0.7, 1.1]);
}
/** Due anelli di ceramica rosa, uno sull'altro */
export function rings(put: Put) {
  put(
    new THREE.TorusGeometry(0.26, 0.085, 10, 28),
    "#ff9fbf",
    [0, 0.085, 0],
    [PI / 2, 0, 0],
  );
  put(
    new THREE.TorusGeometry(0.24, 0.08, 10, 28),
    "#ffb3cd",
    [0.05, 0.22, 0.02],
    [PI / 2 + 0.18, 0.1, 0],
  );
}

/** Globo a righe che scende dal soffitto: centro a y = 0 */
export function globeLamp(put: Put, r: number, cable: number) {
  put(ball(r, 96, 48), (p) => {
    const a = Math.atan2(p.z, p.x);
    return Math.sin(a * 9 + (p.y / r) * 5.5) > 0.05 ? CORAL : "#fff7ec";
  });
  put(cylinder(0.12, 0.16, 0.12, 20), CREAM, [0, r + 0.02, 0]);
  put(cylinder(0.022, 0.022, cable, 8), CREAM, [0, r + cable / 2, 0]);
}

/* ---------- sedia da studio, corallo ---------- */

/** Dove siede il pupo */
export const CHAIR_SEAT = 1;

export function chair(put: Put) {
  // base a cinque razze, con le rotelle
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.3;
    put(
      tube(
        [
          [0, 0.36, 0],
          [Math.cos(a) * 0.5, 0.31, Math.sin(a) * 0.5],
          [Math.cos(a) * 1.02, 0.24, Math.sin(a) * 1.02],
        ],
        0.07,
        12,
        8,
      ),
      CREAM,
    );
    put(ball(0.13, 16, 12), "#b9aee6", [
      Math.cos(a) * 1.02,
      0.13,
      Math.sin(a) * 1.02,
    ]);
  }
  put(cylinder(0.11, 0.13, 0.6, 20), CREAM, [0, 0.6, 0]);
  // cuscino: un solido tornito, liscio (sulle facce piatte la mano libera aprirebbe delle righe)
  const cushion = lathe(
    Array.from({ length: 17 }, (_, i): [number, number] => {
      const a = (i / 16 - 0.5) * PI;
      const c = Math.cos(a);
      return [1.3 * c ** 0.45, 0.17 * Math.sin(a)];
    }),
    40,
  );
  put(cushion, CORAL, [0, 0.83, 0.05], [0, 0, 0], [1, 1, 0.94]);
  // schienale: un guscio che gira attorno, più alto dietro
  const N = 40;
  const REACH = 1.4; // quanto gira da ogni lato, in radianti
  const profile = Array.from({ length: 24 }, (_, i) => {
    const t = (i / 23) * PI * 2;
    return [1.4 + 0.12 * Math.cos(t), 1.1 + Math.sin(t)] as const;
  });
  const g = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    N,
    PI - REACH,
    REACH * 2,
  );
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const off = Math.abs(Math.atan2(x, -z)) / REACH; // 0 dietro, 1 ai lati
    const low = Math.sqrt(Math.max(0, 1 - off ** 4));
    const k = (y - 0.1) / 2; // 0 in basso, 1 in alto
    p.setY(
      i,
      0.95 + 0.6 * (1 - low) + k * (0.12 + 1.65 * low * (1 - 0.3 * off ** 2)),
    );
    const fat = Math.max(0.04, low);
    const r = Math.hypot(x, z);
    const s = (1.4 + (r - 1.4) * fat + 0.22 * k * (1 - off)) / r;
    p.setX(i, x * s);
    p.setZ(i, z * s);
  }
  g.computeVertexNormals();
  put(g, "#ff917f");
}
