import * as THREE from "three";
import { clamp, type Destination, mix, random } from "./config";
import {
  archedLeaf,
  type Breeze,
  bellSpire,
  bigFlower,
  blend,
  canopyLeaf,
  daisy,
  join,
  lavender,
  plantMaterial,
  rosemary,
  solid,
  tulip,
} from "./flora";
import {
  type Accent,
  footprints,
  type GardenPlan,
  type Leafage,
  type Petal,
  type Tone,
  type TreeKind,
  type TreeTone,
} from "./gardenPlan";
import { clay, disposeTree, instances } from "./kit";
import type { WorldPath } from "./WorldPath";

/*
 * Il giardino messo a dimora: prende il progetto (`gardenPlan.ts`: cosa, dove e perché) e
 * ne fa alberi, cespugli, aromatiche, tulipani, margherite, foglie ornamentali.
 * Dentro a ogni gruppo il caso decide solo le piccole differenze. Tutto per istanze.
 */

type Items = Parameters<typeof instances>[2];
type V3 = [number, number, number];

export interface Ground {
  height: (x: number, z: number) => number;
  /** prato libero: né strada, né portale, né acqua */
  open: (x: number, z: number) => boolean;
  /** distanza dal bagnasciuga: negativa a terra */
  coast: (x: number, z: number) => number;
  paths: Record<Destination, WorldPath>;
}

/** Palla di una chioma: centro e raggi */
interface Lobe {
  c: THREE.Vector3;
  r: THREE.Vector3;
}

const SHRUB: Record<Tone, string[]> = {
  verde: ["#7fbf8b", "#93cf93", "#6db187"],
  lilla: ["#c6b0f2", "#b79fe9", "#d8c7fa"],
  blu: ["#6fb5a4", "#86c7b2", "#5fa596"],
  oliva: ["#a9c47a", "#bdd48c", "#93b56f"],
};
const PETAL: Record<Petal, string[]> = {
  rosaChiaro: ["#ffb8da", "#ffc6e1"],
  rosaScuro: ["#ee4f9a", "#f762a8"],
  rosso: ["#f2564f", "#e8434f"],
  giallo: ["#ffe04d", "#ffd83a"],
};
const LEAFAGE: Record<Leafage, string[]> = {
  giungla: ["#4fa57c", "#6bbd86", "#3f9680", "#8acb7f"],
  laguna: ["#4f9fa0", "#74bcae", "#5eb097"],
};
const ACCENT: Record<Accent, string[]> = {
  corallo: ["#ff8a72", "#ffb19b"],
  cobalto: ["#6b8ff0", "#8fb0ff"],
  prugna: ["#b48cf0", "#d3b6ff"],
  limone: ["#ffd65a", "#ffe89a"],
  rosa: ["#ff83b8", "#ffb5d6"],
};
const REED = ["#9ccb7a", "#7fbd84", "#b9d98a"];
/** Chiome: ombra, mezzo, luce */
const CANOPY: Record<TreeTone, [string, string, string]> = {
  foglia: ["#4d9078", "#7fbf83", "#cfe59a"],
  fresco: ["#5b9c74", "#9bcf7e", "#e6eea0"],
  pino: ["#3f8279", "#62a988", "#b5d99c"],
  cipresso: ["#4a9088", "#6db197", "#b3dba6"],
  fiore: ["#d877ac", "#ffa9cf", "#fff0f3"],
};

export function createGarden(
  options: { portrait: boolean; lowPower: boolean },
  plan: GardenPlan,
  ground: Ground,
  breeze: Breeze,
) {
  const { portrait, lowPower } = options;
  const { height, open, coast, paths } = ground;
  const group = new THREE.Group();
  const rnd = random(21);
  const more = random(903);
  const around = (n: number) => (more() - 0.5) * 2 * n;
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
  for (const [x, z, size, tone] of plan.shrubs) bush(x, z, size, SHRUB[tone]);
  const bushMesh = instances(
    new THREE.IcosahedronGeometry(0.93, 3),
    clay("#d9e2dc", 0.95),
    bushes,
  );
  group.add(bushMesh);

  /* ---------- alberi: uno per uno ---------- */
  const wood: THREE.BufferGeometry[] = [];
  const crowns: THREE.BufferGeometry[] = [];
  const thickness = (r0: number, r1: number, t: number) =>
    mix(r0, r1, t ** 0.8);
  /** `root`: quanto si allarga alla base (solo i tronchi, che escono da terra) */
  const limb = (
    points: THREE.Vector3[],
    r0: number,
    r1: number,
    tone: string,
    root = 0,
  ) => {
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const segs = 14;
    const radial = 9;
    const g = new THREE.TubeGeometry(curve, segs, 1, radial);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / (radial + 1)) / segs;
      const c = curve.getPointAt(t);
      const r =
        thickness(r0, r1, t) *
        (1 + root * Math.exp(-t * 11)) *
        (1 + 0.07 * Math.sin((i % (radial + 1)) * 2.1 + t * 9));
      p.setXYZ(
        i,
        c.x + (p.getX(i) - c.x) * r,
        c.y + (p.getY(i) - c.y) * r,
        c.z + (p.getZ(i) - c.z) * r,
      );
    }
    const top = points[points.length - 1].y;
    const low = points[0].y;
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
    return curve;
  };
  /** Chiome disegnate a mano: [x, y, z, raggio, schiacciamento] per ogni volume */
  const CROWN: Record<TreeKind, [number, number, number, number, number][]> = {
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
  // la base sta ben sotto terra: sulle colline il terreno disegnato è più grezzo di `height`
  const BRANCH: Record<TreeKind, V3[][]> = {
    tondo: [
      [
        [0, -0.9, 0],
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
        [0, -0.9, 0],
        [0.05, 1, 0],
        [0, 2.6, 0],
        [0, 4.6, 0],
      ],
    ],
    pino: [
      [
        [-0.5, -0.9, 0],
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
        [0.2, -0.9, 0],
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
        [-0.1, -0.9, 0],
        [-0.3, 1, 0],
        [-0.75, 2, 0],
        [-0.95, 3, 0],
      ],
      [
        [0.05, -0.9, 0.05],
        [0.25, 1.2, 0],
        [0.8, 2.5, 0],
        [1.05, 3.9, 0],
      ],
    ],
  };
  plan.trees.forEach(({ x, z, s, kind, tone }, i) => {
    const tint = CANOPY[tone];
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
    const bark = kind === "fiorito" ? "#8d6a72" : "#a9785c";
    const r0 = s * (kind === "pino" ? 0.17 : kind === "tondo" ? 0.25 : 0.19);
    const r1 = r0 * 0.3;
    let trunk: THREE.CatmullRomCurve3 | undefined;
    for (const b of BRANCH[kind]) {
      const points = b.map((p) => new THREE.Vector3(...put(...p)));
      if (!trunk || kind === "doppio") {
        trunk = limb(points, r0, r1, bark, 0.75);
        continue;
      }
      // il ramo nasce dentro il tronco, più sottile e nella sua direzione, poi se ne stacca:
      // così la base resta nascosta e l'attacco è una biforcazione, non un tubo appoggiato
      let from = 0;
      let near = Number.POSITIVE_INFINITY;
      for (let t = 0; t <= 1; t += 0.02) {
        const d = trunk.getPointAt(t).distanceTo(points[0]);
        if (d < near) {
          near = d;
          from = t;
        }
      }
      limb(
        [
          trunk.getPointAt(Math.max(0, from - 0.07)),
          trunk.getPointAt(from),
          ...points.slice(1),
        ],
        thickness(r0, r1, from) * 0.82,
        r1 * 0.9,
        bark,
      );
    }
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
  const daisies: Items = [];
  const cosmos: Items = [];
  const dahlias: Items = [];
  const spires: Items = [];
  const broad: Items = [];
  const strap: Items = [];
  const taken = footprints(plan);
  // il centro resta libero (qui atterra il pupo) e nessun fiore spunta dentro a una pianta
  const free = (x: number, z: number, lawn = 2.7) =>
    open(x, z) &&
    coast(x, z) < -5.2 &&
    Math.hypot(x, z) > lawn &&
    !taken.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + 0.08);

  const planted: [number, number][] = [];
  const tulipAt = (px: number, pz: number, h: number, petals: Petal) => {
    const tint = PETAL[petals];
    const s = h * (0.9 + more() * 0.2);
    planted.push([px, pz]);
    (more() > 0.4 ? tulipsA : tulipsB).push({
      p: [px, height(px, pz), pz],
      r: [around(0.09), more() * 6.283, around(0.09)],
      s: [s, s * (0.94 + more() * 0.14), s],
      c: tint[Math.floor(more() * tint.length)],
    });
  };
  const outside = (Object.keys(paths) as Destination[]).map((dest) => ({
    dest,
    points: paths[dest].outside,
  }));
  /** lontano dalle altre strade: vicino al pupo partono tutte dallo stesso punto */
  const apart = (dest: Destination, x: number, z: number) =>
    outside.every(
      (o) =>
        o.dest === dest ||
        o.points.every((p) => Math.hypot(x - p.x, z - p.z) > 1.9),
    );
  for (const { along, colors, h, step } of plan.tulipRows) {
    const path = paths[along];
    for (const side of [-1, 1]) {
      let i = side > 0 ? 1 : 0; // i due lati sfalsati
      for (let s = 2.6; s < path.door - 0.9; s += step) {
        const at = path.at(s + around(0.07));
        // il bordo della strada ondeggia: ci si sposta in fuori finché c'è prato
        for (let off = 1.05; off < 1.7; off += 0.08) {
          const d = side * (off + 0.05 + around(0.05));
          const x = at.x + Math.cos(at.heading) * d;
          const z = at.z - Math.sin(at.heading) * d;
          if (!free(x, z) || !apart(along, x, z)) continue;
          tulipAt(x, z, h, colors[i++ % 2]);
          break;
        }
      }
    }
  }

  const flowers = (
    to: Items,
    [x, z, size, accent, n]: GardenPlan["spires"][number],
  ) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + around(0.5);
      const r = 0.62 * (0.45 + more() * 0.55);
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r * 0.7;
      if (!free(px, pz)) continue;
      planted.push([px, pz]);
      to.push({
        p: [px, height(px, pz), pz],
        r: [0, around(0.6), around(0.08)],
        s: size * (0.78 + more() * 0.4),
        c: ACCENT[accent][i % 2],
      });
    }
  };
  for (const f of plan.spires) flowers(spires, f);
  for (const f of plan.dahlias) flowers(dahlias, f);
  for (const f of plan.cosmos) flowers(cosmos, f);

  // maglia a quinconce, ogni margherita un po' fuori posto: uniforme, ma non in fila
  const { gap, x: across, z: deep } = plan.daisies;
  for (let row = 0, z = deep[0]; z < deep[1]; row++, z += gap * 0.866)
    for (let x = across[0] + (row % 2) * gap * 0.5; x < across[1]; x += gap) {
      const px = x + around(gap * 0.2);
      const pz = z + around(gap * 0.2);
      const s = 0.42 + more() * 0.16;
      if (!free(px, pz, 2.1)) continue;
      // si fermano dove l'erba comincia a sfumare (vedi `edge` in GrassSystem)
      if (Math.hypot(px, pz + 4) > 13.6 + more() * 1.2) continue;
      if (planted.some(([qx, qz]) => Math.hypot(px - qx, pz - qz) < 0.3))
        continue;
      daisies.push({
        p: [px, height(px, pz), pz],
        r: [around(0.1), around(0.9), around(0.12)],
        s: [s, s * (0.85 + more() * 0.3), s],
        c: ["#ffffff", "#ffffff", "#fffaf0", "#fff0f6"][Math.floor(more() * 4)],
      });
    }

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

  for (const [x, z, size, tone] of plan.leaves)
    tuft(broad, x, z, 9, size, LEAFAGE[tone]);
  for (const [x, z, size] of plan.reeds) tuft(strap, x, z, 15, size, REED);

  /* aromatiche: ogni pianta girata e proporzionata a modo suo */
  const herbs = (spots: GardenPlan["lavender"], colors?: string[]) =>
    spots.map(([x, z, size], i) => {
      contact(x, z, size * 0.95);
      return {
        p: [x, height(x, z) - 0.02, z] as V3,
        r: [0, i * 2.1 + more(), 0] as V3,
        s: [
          size,
          size * (0.9 + more() * 0.2),
          size * (0.92 + more() * 0.16),
        ] as V3,
        c: colors?.[i % colors.length],
      };
    });
  const lavenders = herbs(plan.lavender, ["#8e6be0", "#a184ec", "#7d5fd6"]);
  const rosemaries = herbs(plan.rosemary);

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
  const herb = plantMaterial(breeze, 0.03, { roughness: 0.95 });
  const sets: [THREE.BufferGeometry, THREE.Material, Items, boolean][] = [
    [tulip(0.15), petal, tulipsA, true],
    [tulip(0.62), petal, tulipsB, true],
    [daisy(), petal, daisies, false],
    [lavender(!lowPower), herb, lavenders, true],
    [rosemary(!lowPower), herb, rosemaries, true],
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
