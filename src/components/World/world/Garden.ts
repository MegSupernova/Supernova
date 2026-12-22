import * as THREE from "three";
import { clamp, type Destination, mix, random } from "./config";
import {
  archedLeaf,
  type Breeze,
  bellSpire,
  bigFlower,
  blend,
  canopyLeaf,
  join,
  plantMaterial,
  solid,
  succulent,
  tulip,
} from "./flora";
import { clay, disposeTree, instances } from "./kit";
import { portalToWorld, type WorldPath } from "./WorldPath";

/*
 * Il giardino: alberi, cespugli, tulipani, fiori grandi, foglie ornamentali, piante grasse.
 *
 * Non è una semina a caso: ogni gruppo ha un posto scelto (accanto alle strade, ai lati
 * delle facciate, lungo il ruscello, sulla duna) e intorno alla radura l'erba resta libera.
 * Dentro al gruppo il caso decide solo le piccole differenze. Tutto per istanze.
 */

type Items = Parameters<typeof instances>[2];
type V3 = [number, number, number];

export interface Ground {
  height: (x: number, z: number) => number;
  /** prato libero: né strada, né portale, né acqua */
  open: (x: number, z: number) => boolean;
  /** distanza dal bagnasciuga: negativa a terra */
  coast: (x: number, z: number) => number;
}

/** Palla di una chioma: centro e raggi */
interface Lobe {
  c: THREE.Vector3;
  r: THREE.Vector3;
}

const GREEN = ["#7fbf8b", "#93cf93", "#6db187"];
const LILAC = ["#c6b0f2", "#b79fe9", "#d8c7fa"];
const BLUE = ["#6fb5a4", "#86c7b2", "#5fa596"];
const OLIVE = ["#b3cf7c", "#c6dc90", "#9dc074"];

export function createGarden(
  options: { portrait: boolean; lowPower: boolean },
  paths: Record<Destination, WorldPath>,
  ground: Ground,
  breeze: Breeze,
) {
  const { portrait, lowPower } = options;
  const { height, open, coast } = ground;
  const group = new THREE.Group();
  const rnd = random(21);
  const more = random(903);
  const around = (n: number) => (more() - 0.5) * 2 * n;
  const at = (d: Destination, x: number, z: number) =>
    portalToWorld(paths[d].place, x, z);

  const shadows: Items = []; // ombre di contatto alla base
  const contact = (x: number, z: number, r: number) =>
    shadows.push({ p: [x, height(x, z) + 0.035, z], s: [r, 1, r] });

  /* ---------- fogliame: foglioline che rivestono chiome e cespugli ---------- */
  const leaves: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const DOWN = new THREE.Vector3(0, -1, 0);
  const cover = (
    lobes: Lobe[],
    size: number,
    density: number,
    [dark, mid, light]: [string, string, string],
  ) => {
    let y0 = 1e9;
    let y1 = -1e9;
    for (const { c, r } of lobes) {
      y0 = Math.min(y0, c.y - r.y);
      y1 = Math.max(y1, c.y + r.y);
    }
    const n = new THREE.Vector3();
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const x = new THREE.Vector3();
    const y = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    for (const lobe of lobes) {
      const { c, r } = lobe;
      const area = 12.6 * ((r.x * r.y + r.y * r.z + r.x * r.z) / 3);
      const count = Math.round(
        ((area / (size * size)) * density) / (lowPower ? 1.7 : 1),
      );
      const s0 = size * (lowPower ? 1.25 : 1);
      for (let i = 0; i < count; i++) {
        // spirale di Fibonacci: copertura uniforme senza file
        const v = 1 - (2 * (i + 0.5)) / count;
        const a = i * 2.39996 + more() * 0.5;
        const h = Math.sqrt(1 - v * v);
        n.set(Math.cos(a) * h, v, Math.sin(a) * h);
        p.copy(n).multiply(r).add(c);
        // dietro non si vede mai, e sotto resta l'ombra della chioma
        if (n.z < -0.45 || n.y < -0.8) continue;
        if (
          lobes.some(
            (o) =>
              o !== lobe && q.copy(p).sub(o.c).divide(o.r).lengthSq() < 0.86,
          )
        )
          continue;
        n.divide(r).normalize();
        // la punta scende lungo la chioma e si stacca un po'
        y.copy(DOWN)
          .addScaledVector(n, 0.5 + n.y)
          .add(q.set(around(0.4), around(0.25), around(0.4)))
          .normalize();
        x.crossVectors(y, n).normalize();
        q.crossVectors(x, y);
        basis.makeBasis(x, y, q);
        const s = s0 * (0.8 + more() * 0.5);
        basis.scale(scale.set(s, s, s)).setPosition(p);
        const lit = clamp(
          0.15 +
            0.62 * ((p.y - y0) / (y1 - y0)) +
            0.24 * n.y -
            0.14 * n.x +
            around(0.13),
          0,
          1,
        );
        const [cr, cg, cb] =
          lit < 0.5
            ? blend(dark, mid, lit * 2)
            : blend(mid, light, lit * 2 - 1);
        leaves.push({ m: basis.clone(), c: new THREE.Color(cr, cg, cb) });
      }
    }
  };

  /* ---------- cespugli ---------- */
  const bushes: Items = [];
  const bush = (x: number, z: number, size: number, tint: string[]) => {
    const lobes: Lobe[] = [];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.28 + rnd();
      const r = k ? size * 0.62 : 0;
      const s = size * (k ? 0.5 + rnd() * 0.24 : 0.8);
      const p: V3 = [
        x + Math.cos(a) * r,
        height(x, z) + s * 0.62,
        z + Math.sin(a) * r * 0.8,
      ];
      bushes.push({
        p,
        r: [rnd() * 6, rnd() * 6, 0],
        s: [s, s * 0.92, s],
        c: tint[k % tint.length],
      });
      lobes.push({
        c: new THREE.Vector3(...p),
        r: new THREE.Vector3(s, s * 0.92, s),
      });
    }
    cover(lobes, 0.17 + size * 0.05, 1.15, tones(tint));
    contact(x, z, size * 1.5);
  };
  const tones = (t: string[]): [string, string, string] => {
    const shade = (c: string, to: string, k: number) =>
      `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;
    return [shade(t[2], "#3f6f86", 0.28), t[0], shade(t[1], "#fff8d0", 0.34)];
  };
  // accanto alle facciate
  const beside: [Destination, number, number, number, string[]][] = [
    ["ciao", -2.7, 0.9, 0.62, GREEN],
    ["ciao", 2.75, 0.6, 0.5, LILAC],
    ["lavori", portrait ? -4.3 : -5.1, 0.7, 0.8, GREEN],
    ["lavori", portrait ? 4.35 : 5.15, 0.5, 0.66, LILAC],
    ["contatti", 2.75, 0.8, 0.66, GREEN],
    ["contatti", -2.8, 0.5, 0.48, LILAC],
    ["ciao", -3.7, 0.1, 0.8, BLUE],
    ["contatti", 3.75, 0.1, 0.72, OLIVE],
  ];
  for (const [dest, x, z, size, tint] of beside) {
    // in verticale quelli interni finirebbero dietro al pupo, come due orecchie
    if (portrait && dest !== "lavori" && x * paths[dest].place.x < 0) continue;
    const p = at(dest, x, z);
    bush(p.x, p.z, size, tint);
  }
  const hedges: [number, number, number, string[]][] = portrait
    ? [
        [-6.6, -12.2, 1, OLIVE],
        [-5.2, -17.6, 1.1, BLUE],
        [5.4, -12.6, 0.8, GREEN],
      ]
    : [
        [-13.5, -4, 1.1, GREEN],
        [13.6, -3.4, 1, GREEN],
        [-6.2, -14.5, 1.2, GREEN],
        [6.4, -15, 1.3, GREEN],
        [-12.4, -7.6, 1, OLIVE],
        [-9.2, -15.6, 1, BLUE],
        [-14.8, -1.2, 0.9, BLUE],
        [12.2, -0.4, 0.75, OLIVE],
      ];
  for (const h of hedges) bush(...h);
  const bushMesh = instances(
    new THREE.IcosahedronGeometry(0.93, 3),
    clay("#d9e2dc", 0.95),
    bushes,
  );
  group.add(bushMesh);

  /* ---------- alberi: uno per uno ---------- */
  const wood: THREE.BufferGeometry[] = [];
  const crowns: THREE.BufferGeometry[] = [];
  const limb = (points: V3[], r0: number, r1: number, tone: string) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    );
    const segs = 14;
    const radial = 9;
    const g = new THREE.TubeGeometry(curve, segs, 1, radial);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / (radial + 1)) / segs;
      const c = curve.getPointAt(t);
      // si assottiglia, e alla base si allarga come una radice
      const r =
        mix(r0, r1, t ** 0.8) *
        (1 + 0.75 * Math.exp(-t * 11)) *
        (1 + 0.07 * Math.sin((i % (radial + 1)) * 2.1 + t * 9));
      p.setXYZ(
        i,
        c.x + (p.getX(i) - c.x) * r,
        c.y + (p.getY(i) - c.y) * r,
        c.z + (p.getZ(i) - c.z) * r,
      );
    }
    const top = points[points.length - 1][1];
    const low = points[0][1];
    wood.push(
      solid(g, (x, y, z) =>
        blend(
          tone,
          "#f3d3b8",
          0.34 * ((y - low) / (top - low)) +
            0.12 * Math.sin(y * 9 + x * 5 + z * 7),
        ),
      ),
    );
  };
  type Tree = {
    x: number;
    z: number;
    /** scala */
    s: number;
    kind: "tondo" | "slanciato" | "pino" | "fiorito" | "doppio";
    tones: [string, string, string];
  };
  /** Chiome disegnate a mano: [x, y, z, raggio, schiacciamento] per ogni volume */
  const CROWN: Record<
    Tree["kind"],
    [number, number, number, number, number][]
  > = {
    tondo: [
      [0.1, 4.1, 0, 1.45, 0.88],
      [-1.25, 3.55, 0.25, 1.05, 0.86],
      [1.3, 3.4, 0.2, 1.1, 0.84],
      [0.35, 5.05, -0.1, 0.98, 0.86],
      [-0.65, 4.75, 0.35, 0.86, 0.9],
      [0.25, 3.15, 0.75, 0.88, 0.78],
      [1.05, 4.35, 0.45, 0.8, 0.9],
    ],
    slanciato: [
      [0, 2.1, 0, 1, 1.35],
      [0.06, 3.2, 0.04, 0.95, 1.5],
      [-0.04, 4.2, 0, 0.74, 1.7],
      [0.03, 5.1, 0, 0.42, 2.2],
    ],
    pino: [
      [0.5, 5, 0, 1.5, 0.42],
      [-0.75, 4.8, 0.2, 1.15, 0.42],
      [1.65, 4.75, 0.15, 1.05, 0.42],
      [0.25, 5.42, -0.1, 1.05, 0.46],
      [1.05, 5.3, 0.3, 0.8, 0.46],
      [-1.5, 4.55, 0, 0.7, 0.42],
    ],
    fiorito: [
      [-0.15, 3.3, 0, 1.1, 0.82],
      [-1.15, 2.95, 0.2, 0.78, 0.82],
      [0.95, 3.05, 0.15, 0.88, 0.8],
      [0.3, 4.05, 0, 0.75, 0.86],
      [-0.6, 3.85, 0.2, 0.62, 0.9],
      [1.6, 2.6, 0.2, 0.52, 0.82],
    ],
    doppio: [
      [-0.95, 3.1, 0, 1.12, 0.9],
      [-1.5, 2.6, 0.3, 0.72, 0.85],
      [-0.55, 3.85, 0.1, 0.72, 0.9],
      [1.05, 4, 0, 1.02, 0.9],
      [1.6, 3.45, 0.2, 0.72, 0.86],
      [0.75, 4.75, 0.05, 0.66, 0.92],
    ],
  };
  const BRANCH: Record<Tree["kind"], V3[][]> = {
    tondo: [
      [
        [0, -0.2, 0],
        [0.12, 1.2, 0],
        [-0.08, 2.4, 0],
        [0.1, 3.9, 0],
      ],
      [
        [-0.02, 1.9, 0],
        [-0.55, 2.6, 0.12],
        [-1.2, 3.3, 0.2],
      ],
      [
        [0, 2.2, 0],
        [0.6, 2.7, 0.1],
        [1.2, 3.3, 0.15],
      ],
    ],
    slanciato: [
      [
        [0, -0.2, 0],
        [0.05, 1, 0],
        [0, 2.6, 0],
        [0, 4.6, 0],
      ],
    ],
    pino: [
      [
        [-0.5, -0.2, 0],
        [-0.1, 1.5, 0],
        [0.45, 3, 0],
        [0.4, 4.8, 0],
      ],
      [
        [0.42, 3, 0],
        [1, 3.8, 0.08],
        [1.6, 4.6, 0.1],
      ],
      [
        [0.45, 3.4, 0],
        [-0.1, 4.1, 0.1],
        [-0.9, 4.65, 0.12],
      ],
    ],
    fiorito: [
      [
        [0.2, -0.2, 0],
        [0, 0.9, 0],
        [-0.22, 1.9, 0],
        [-0.1, 3.2, 0],
      ],
      [
        [-0.1, 1.4, 0],
        [0.45, 2.1, 0.1],
        [0.95, 2.9, 0.1],
      ],
      [
        [-0.2, 1.8, 0],
        [-0.7, 2.3, 0.1],
        [-1.1, 2.8, 0.15],
      ],
    ],
    doppio: [
      [
        [-0.1, -0.2, 0],
        [-0.3, 1, 0],
        [-0.75, 2, 0],
        [-0.95, 3, 0],
      ],
      [
        [0.05, -0.2, 0.05],
        [0.25, 1.2, 0],
        [0.8, 2.5, 0],
        [1.05, 3.9, 0],
      ],
    ],
  };
  const LEAF: [string, string, string] = ["#4d9078", "#7fbf83", "#cfe59a"];
  const FRESH: [string, string, string] = ["#5b9c74", "#9bcf7e", "#e6eea0"];
  const SEA_PINE: [string, string, string] = ["#3f8279", "#62a988", "#b5d99c"];
  const CYPRESS: [string, string, string] = ["#4a9088", "#6db197", "#b3dba6"];
  const BLOSSOM: [string, string, string] = ["#d877ac", "#ffa9cf", "#fff0f3"];
  const TREES: Tree[] = portrait
    ? [
        { x: -6.9, z: -15.6, s: 1.02, kind: "tondo", tones: LEAF },
        { x: -9, z: -21, s: 1.1, kind: "slanciato", tones: CYPRESS },
        { x: -5.4, z: -24, s: 0.95, kind: "fiorito", tones: BLOSSOM },
        { x: 5.6, z: -18.5, s: 0.98, kind: "pino", tones: SEA_PINE },
      ]
    : [
        { x: -14.6, z: -10.4, s: 1.12, kind: "tondo", tones: LEAF },
        { x: -11.4, z: -16.4, s: 1.05, kind: "slanciato", tones: CYPRESS },
        { x: -12.9, z: -17.2, s: 0.82, kind: "slanciato", tones: CYPRESS },
        { x: -6.9, z: -17.6, s: 1.02, kind: "fiorito", tones: BLOSSOM },
        { x: -18.5, z: -16.5, s: 1.2, kind: "doppio", tones: FRESH },
        { x: -17.6, z: -4.2, s: 1.05, kind: "doppio", tones: FRESH },
        { x: 5.5, z: -18, s: 1.06, kind: "pino", tones: SEA_PINE },
        { x: 12.9, z: -6.6, s: 0.84, kind: "pino", tones: SEA_PINE },
        { x: 14.6, z: 0.6, s: 0.86, kind: "tondo", tones: FRESH },
      ];
  TREES.forEach(({ x, z, s, kind, tones: tint }, i) => {
    const y = height(x, z);
    // ognuno girato e deformato a modo suo: nessuna silhouette ripetuta
    const turn = ((i * 1.7) % 0.9) - 0.45;
    const flip = i % 2 ? -1 : 1;
    const put = (px: number, py: number, pz: number): V3 => {
      const lx = px * flip * s;
      const lz = pz * s;
      return [
        x + lx * Math.cos(turn) + lz * Math.sin(turn),
        y + py * s,
        z - lx * Math.sin(turn) + lz * Math.cos(turn),
      ];
    };
    BRANCH[kind].forEach((b, k) => {
      const r = kind === "pino" ? 0.17 : kind === "tondo" ? 0.25 : 0.19;
      limb(
        b.map((p) => put(...p)),
        r * s * (k && kind !== "doppio" ? 0.55 : 1),
        r * s * 0.3,
        kind === "fiorito" ? "#8d6a72" : "#a9785c",
      );
    });
    const lobes = CROWN[kind].map(([lx, ly, lz, r, flat]) => ({
      c: new THREE.Vector3(...put(lx, ly + around(0.12), lz)),
      r: new THREE.Vector3(r, r * flat, r).multiplyScalar(
        s * (0.92 + more() * 0.16),
      ),
    }));
    for (const { c, r } of lobes) {
      const g = new THREE.IcosahedronGeometry(0.95, lowPower ? 2 : 3);
      g.scale(r.x, r.y, r.z);
      g.translate(c.x, c.y, c.z);
      crowns.push(
        solid(g, (_x, py) =>
          blend(tint[0], tint[1], 0.75 * ((py - c.y) / r.y) + 0.25),
        ),
      );
    }
    cover(lobes, kind === "fiorito" ? 0.23 : 0.27, 1.2, tint);
    contact(x, z, 1.9 * s);
  });
  const plain = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
  });
  const woodMesh = new THREE.Mesh(join(wood), plain);
  const crownMesh = new THREE.Mesh(join(crowns), plain);
  woodMesh.castShadow = woodMesh.receiveShadow = true;
  crownMesh.castShadow = true;
  group.add(woodMesh, crownMesh);

  const leafMesh = new THREE.InstancedMesh(
    canopyLeaf(),
    plantMaterial(breeze, 0.07, { rigid: true, roughness: 0.85 }),
    leaves.length,
  );
  leaves.forEach(({ m, c }, i) => {
    leafMesh.setMatrixAt(i, m);
    leafMesh.setColorAt(i, c);
  });
  leafMesh.receiveShadow = true;
  group.add(leafMesh);

  /* ---------- fiori e foglie, a gruppi ---------- */
  const tulipsA: Items = [];
  const tulipsB: Items = [];
  const cosmos: Items = [];
  const dahlias: Items = [];
  const spires: Items = [];
  const broad: Items = [];
  const strap: Items = [];
  const rosettes: Items = [];
  // il centro resta libero: qui atterra il pupo
  const free = (x: number, z: number) => open(x, z) && Math.hypot(x, z) > 2.7;

  const TULIP = {
    rosa: ["#ff8fc4", "#ffb3d9", "#ff6fae"],
    rosso: ["#f2564f", "#ff7a66", "#e8434f"],
    giallo: ["#ffd23f", "#ffe07a", "#ffbf2e"],
    tenue: ["#ffd9c7", "#fff1dc", "#e7d3ff"],
  };
  const tulips = (
    x: number,
    z: number,
    n: number,
    spread: number,
    main: keyof typeof TULIP,
    guest: keyof typeof TULIP,
  ) => {
    const put: [number, number][] = [];
    for (let tries = 0; put.length < n && tries < n * 9; tries++) {
      // più fitti al centro, qualcuno scappa
      const a = more() * 6.283;
      const r = spread * more() ** 0.7;
      const px = x + Math.cos(a) * r * 1.25;
      const pz = z + Math.sin(a) * r * 0.8;
      if (!free(px, pz)) continue;
      if (put.some(([qx, qz]) => Math.hypot(px - qx, pz - qz) < 0.24)) continue;
      put.push([px, pz]);
      const tint = TULIP[more() > 0.24 ? main : guest];
      const s = (0.72 + more() * 0.46) * (1.08 - (r / spread) * 0.24);
      (more() > 0.45 ? tulipsA : tulipsB).push({
        p: [px, height(px, pz), pz],
        r: [around(0.09), more() * 6.283, around(0.09)],
        s: [s, s * (0.92 + more() * 0.2), s],
        c: tint[Math.floor(more() * tint.length)],
      });
    }
  };
  const flowers = (
    to: Items,
    x: number,
    z: number,
    n: number,
    spread: number,
    colors: string[],
    size: number,
  ) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + around(0.5);
      const r = n > 1 ? spread * (0.45 + more() * 0.55) : 0;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r * 0.7;
      if (!free(px, pz)) continue;
      const s = size * (0.8 + more() * 0.36);
      to.push({
        p: [px, height(px, pz), pz],
        r: [0, around(0.6), around(0.08)],
        s,
        c: colors[i % colors.length],
      });
    }
  };
  /** Ciuffo di foglie: le interne più dritte, le esterne ricadono */
  const tuft = (
    to: Items,
    x: number,
    z: number,
    n: number,
    size: number,
    colors: string[],
  ) => {
    if (!open(x, z)) return;
    const y = height(x, z) - 0.04;
    for (let i = 0; i < n; i++) {
      const inner = i / n;
      const a = i * 2.39996 + around(0.25);
      const s = size * (0.78 + inner * 0.3 + more() * 0.2);
      to.push({
        p: [x + Math.sin(a) * 0.08 * size, y, z + Math.cos(a) * 0.08 * size],
        r: [0, a, 0],
        s: [s, s * (0.62 + inner * 0.62), s * (1.06 - inner * 0.55)],
        c: colors[i % colors.length],
      });
    }
    contact(x, z, size * 0.85);
  };
  const rosette = (x: number, z: number, s: number, c: string) => {
    if (!open(x, z)) return;
    rosettes.push({
      p: [x, height(x, z) + 0.02, z],
      r: [0.16, more() * 6, 0],
      s,
      c,
    });
    contact(x, z, s * 0.6);
  };

  const JUNGLE = ["#4fa57c", "#6bbd86", "#3f9680", "#8acb7f"];
  const LAGOON = ["#4f9fa0", "#74bcae", "#5eb097"];
  const REED = ["#9ccb7a", "#7fbd84", "#b9d98a"];
  const CORAL = ["#ff8a72", "#ffb19b"];
  const COBALT = ["#6b8ff0", "#8fb0ff"];
  const PLUM = ["#b48cf0", "#d3b6ff"];
  const LEMON = ["#ffd65a", "#ffe89a"];
  const ROSE = ["#ff83b8", "#ffb5d6"];

  if (portrait) {
    tulips(-2.7, 1.2, 9, 0.95, "rosa", "tenue");
    tulips(3.1, 2.2, 9, 0.95, "giallo", "rosso");
    tulips(-4.6, 4.4, 10, 1.1, "rosso", "rosa");
    tulips(1.9, -7.6, 7, 0.8, "rosa", "giallo");
    tulips(-1.9, -8.8, 7, 0.8, "tenue", "rosa");
    tulips(4.4, 6.4, 8, 1, "tenue", "rosa");
    tuft(broad, -6.1, -0.6, 9, 1.65, JUNGLE);
    tuft(broad, 6.3, -0.4, 8, 1.45, LAGOON);
    tuft(broad, -5.7, 6.6, 9, 1.6, LAGOON);
    tuft(broad, -4.7, -11.2, 8, 1.4, JUNGLE);
    tuft(strap, 5.4, 4, 15, 1.35, REED);
    tuft(strap, -5.4, 1.9, 14, 1.2, REED);
    tuft(strap, 5.6, -9.8, 14, 1.3, REED);
    flowers(cosmos, -4.7, 0.2, 3, 0.6, CORAL, 1.15);
    flowers(dahlias, 4.8, 1.1, 3, 0.6, COBALT, 1.1);
    flowers(spires, 5.4, -2, 3, 0.6, PLUM, 1.35);
    flowers(spires, -4.3, 6.6, 3, 0.6, PLUM, 1.25);
    flowers(cosmos, 3.6, 4.6, 3, 0.7, LEMON, 1.05);
    rosette(-3.4, 3, 0.8, "#8fcdb8");
    rosette(4.2, 3.2, 0.72, "#b9a5e8");
    rosette(2.2, 5.2, 0.66, "#f2a6b8");
    rosette(-2.4, 6, 0.74, "#9fd3a6");
  } else {
    // lungo le strade
    tulips(-4.9, -1.9, 11, 1.05, "rosa", "tenue");
    tulips(5.1, -2, 11, 1.05, "giallo", "rosso");
    tulips(-2.7, -6.9, 9, 0.9, "rosso", "giallo");
    tulips(3.6, -7.6, 9, 0.9, "tenue", "rosa");
    // ai margini
    tulips(-9.4, -1, 12, 1.2, "giallo", "rosa");
    tulips(9.8, -1.2, 12, 1.2, "rosa", "rosso");
    tulips(-4.4, 3.2, 8, 0.9, "tenue", "rosa");
    tulips(4.9, 2.7, 8, 0.9, "rosso", "tenue");
    tulips(-7.6, -12.2, 10, 1.1, "rosa", "tenue");
    tulips(7.3, -12.6, 9, 1, "giallo", "tenue");
    tulips(-14.6, -6.6, 9, 1.1, "rosso", "rosa");
    // punti di interesse: foglie grandi con un fiore accanto
    tuft(broad, -7.6, 1, 10, 1.75, JUNGLE);
    tuft(broad, 7.9, 0.7, 9, 1.6, LAGOON);
    tuft(broad, -11.8, -4.4, 10, 1.9, LAGOON);
    tuft(broad, 11.7, -4.5, 9, 1.55, JUNGLE);
    tuft(broad, -5.9, -11.2, 9, 1.55, JUNGLE);
    tuft(broad, 6, -11, 8, 1.3, LAGOON);
    tuft(strap, -6.4, 0.2, 16, 1.25, REED);
    tuft(strap, 6.7, -0.4, 15, 1.2, REED);
    tuft(strap, -10.6, -2.8, 16, 1.4, REED);
    tuft(strap, 10.9, -2.8, 15, 1.35, REED);
    tuft(strap, -4.9, -9.9, 13, 1, REED);
    flowers(cosmos, -8.6, 0.1, 3, 0.65, CORAL, 1.25);
    flowers(dahlias, 8.9, 0.1, 3, 0.65, COBALT, 1.2);
    flowers(spires, -10.3, -4.2, 4, 0.7, PLUM, 1.45);
    flowers(spires, 9.9, -3.6, 3, 0.6, ROSE, 1.35);
    flowers(dahlias, -6.6, -9.4, 3, 0.6, LEMON, 1.05);
    flowers(cosmos, 5.4, -9.4, 3, 0.6, ROSE, 1.05);
    flowers(cosmos, -12.9, -2.4, 3, 0.8, LEMON, 1.25);
    flowers(spires, 5.2, -13.9, 3, 0.6, PLUM, 1.3);
    flowers(spires, -5, -13.6, 3, 0.6, COBALT, 1.35);
    rosette(-6.1, 1.8, 0.85, "#8fcdb8");
    rosette(6.3, 1.7, 0.8, "#b9a5e8");
    rosette(5.5, 1.3, 0.55, "#f2a6b8");
    rosette(-5.4, 1.4, 0.6, "#f5bfa8");
    rosette(-3.9, -5.7, 0.62, "#9fd3a6");
    rosette(4.7, -5.2, 0.66, "#8cc6cf");
    rosette(-9.9, -3.6, 0.7, "#b9a5e8");
    rosette(10.2, -4.2, 0.7, "#8fcdb8");
  }
  // sul ruscello e sulla duna: canne ed erbe da spiaggia
  for (let i = 0; i < (portrait ? 9 : 15); i++) {
    const z = mix(portrait ? -2 : 0, -24, i / 14);
    for (let x = portrait ? 4 : 7; x < 20; x += 0.25) {
      const k = coast(x, z) + around(0.9);
      if (k < -6) continue;
      if (k < -3.6 && more() > 0.25)
        tuft(strap, x, z + around(0.5), 9, 0.62 + more() * 0.4, REED);
      break;
    }
  }

  const green = plantMaterial(breeze, 0.045);
  const petal = plantMaterial(breeze, 0.055, { roughness: 0.6 });
  const plump = plantMaterial(breeze, 0, { roughness: 0.5 });
  const sets: [THREE.BufferGeometry, THREE.Material, Items, boolean][] = [
    [tulip(0.15), petal, tulipsA, true],
    [tulip(0.62), petal, tulipsB, true],
    [bigFlower(7, 1, false), petal, cosmos, true],
    [bigFlower(11, 3, true), petal, dahlias, true],
    [bellSpire(), petal, spires, true],
    [
      archedLeaf(0.2, 2.1, 0.09, "#c4d8cc", "#ffffff", 12, 1),
      green,
      broad,
      true,
    ],
    [
      archedLeaf(0.042, 2.35, 0, "#bcd2c2", "#ffffff", 12, 1),
      green,
      strap,
      false,
    ],
    [succulent(), plump, rosettes, true],
  ];
  for (const [geometry, material, list, cast] of sets) {
    if (!list.length) {
      geometry.dispose();
      continue;
    }
    const m = instances(geometry, material, list);
    m.castShadow = cast && !lowPower;
    group.add(m);
  }

  /* ---------- sassi levigati sulla riva ---------- */
  const pebbles: Items = [];
  for (let i = 0; i < (portrait ? 26 : 46); i++) {
    const z = 2 - more() * 26;
    const k = -2.8 + more() * 3.1;
    // si cerca la x che sta a quella distanza dall'acqua
    let x = 20;
    while (coast(x, z) > k && x > 0) x -= 0.1;
    const s = 0.07 + more() ** 3 * 0.34;
    pebbles.push({
      p: [x, height(x, z) + s * 0.14, z],
      r: [around(0.2), more() * 6, around(0.2)],
      s: [s * (1 + more() * 0.5), s * 0.55, s],
      c: ["#f6ece4", "#e3d6ee", "#cfdcea", "#f3cfc4"][i % 4],
    });
  }
  const pebbleMesh = instances(
    new THREE.SphereGeometry(1, 16, 10),
    clay("#ffffff", 0.7),
    pebbles,
  );
  group.add(pebbleMesh);

  /* ---------- ombre di contatto ---------- */
  const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const contactMesh = instances(
    disc,
    new THREE.ShaderMaterial({
      name: "contatto",
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          float a = smoothstep(1.0, 0.1, length(vAt));
          gl_FragColor = vec4(0.09, 0.2, 0.24, a * a * 0.5);
        }`,
    }),
    shadows,
  );
  contactMesh.castShadow = contactMesh.receiveShadow = false;
  group.add(contactMesh);

  // istanze sparse su tutto il prato: il controllo d'inquadratura non serve
  group.traverse((o) => {
    o.frustumCulled = false;
  });
  return { group, dispose: () => disposeTree(group) };
}
