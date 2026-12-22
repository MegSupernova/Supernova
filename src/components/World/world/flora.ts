import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/*
 * Botanica del mondo: forme delle piante, modellate a codice come fogli e petali curvi.
 *
 * Ogni specie è una geometria sola, con i colori nei vertici, e si ripete per istanze.
 * `aTint` dice quali vertici prendono il colore dell'istanza (i petali) e quali tengono
 * il proprio (steli e foglie). Il vento è nel vertex shader, uguale a quello dell'erba.
 */

export interface Breeze {
  uTime: { value: number };
  uWind: { value: number };
}

type V3 = [number, number, number];
const TAU = Math.PI * 2;
const c1 = new THREE.Color();
const c2 = new THREE.Color();
/** Sfumatura tra due colori */
export const blend = (a: string, b: string, t: number): V3 => {
  c1.set(a).lerp(c2.set(b), Math.min(1, Math.max(0, t)));
  return [c1.r, c1.g, c1.b];
};

/** Superficie curva da due parametri: u lungo la foglia, v da un bordo all'altro (-1..1) */
export function sheet(
  nu: number,
  nv: number,
  at: (u: number, v: number) => V3,
  color: (u: number, v: number) => V3,
  tint = 0,
) {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = i / nu;
      const v = (j / nv) * 2 - 1;
      pos.push(...at(u, v));
      col.push(...color(u, v));
      if (i < nu && j < nv) {
        const a = i * (nv + 1) + j;
        idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return finish(g, tint);
}

/** Solido già fatto (sfera, tubo) nello stesso formato */
export function solid(
  g: THREE.BufferGeometry,
  color: (x: number, y: number, z: number) => V3,
  tint = 0,
) {
  g.deleteAttribute("uv");
  const p = g.getAttribute("position");
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++)
    col.set(color(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  if (!g.index) g.setIndex([...Array(p.count).keys()]);
  return finish(g, tint);
}

function finish(g: THREE.BufferGeometry, tint: number) {
  g.computeVertexNormals();
  const n = g.getAttribute("position").count;
  g.setAttribute(
    "aTint",
    new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1),
  );
  return g;
}

export function join(list: THREE.BufferGeometry[]) {
  const out = mergeGeometries(list);
  for (const g of list) g.dispose();
  return out;
}

const move = (
  g: THREE.BufferGeometry,
  { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: { p?: V3; r?: V3; s?: number | V3 },
) => {
  const o = new THREE.Object3D();
  o.position.set(...p);
  o.rotation.set(r[0], r[1], r[2], "YXZ");
  if (typeof s === "number") o.scale.setScalar(s);
  else o.scale.set(...s);
  o.updateMatrix();
  return g.applyMatrix4(o.matrix);
};

/** Materiale delle piante. `rigid`: si sposta tutta insieme (le foglie delle chiome) */
export function plantMaterial(
  breeze: Breeze,
  sway: number,
  {
    rigid = false,
    roughness = 0.78,
    side = THREE.DoubleSide as THREE.Side,
  } = {},
) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    side,
  });
  m.defines = { ...m.defines, ...(rigid ? { SWAY_RIGID: "" } : {}) };
  const uSway = { value: sway };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, breeze, { uSway });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aTint;\nuniform float uTime, uWind, uSway;",
      )
      .replace(
        "#include <color_vertex>",
        "#include <color_vertex>\nvColor.rgb = mix(color.rgb, vColor.rgb, aTint);",
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = position;
        #endif
        float air = sin(uTime * 1.1 + root.x * 0.45 + root.z * 0.3)
          + 0.5 * sin(uTime * 2.1 + root.x * 1.3 - root.z * 0.9 + root.y * 1.7);
        #ifdef SWAY_RIGID
          transformed += vec3(0.6, 0.5, 0.3) * air * uSway * uWind;
        #else
          transformed.xz += vec2(0.8, 0.35) * air * uSway * uWind * position.y * position.y;
        #endif`,
      );
  };
  return m;
}

/* ---------- foglie ---------- */

/**
 * Foglia arcuata, lunga circa 1: parte da terra, sale e ricade verso z+.
 * `width` mezza larghezza, `droop` quanto ricade, `wave` bordo ondulato.
 */
export function archedLeaf(
  width: number,
  droop: number,
  wave: number,
  dark: string,
  light: string,
  nu = 12,
  tint = 0,
) {
  // linea di mezzo, integrata passo passo
  const mid: [number, number, number][] = [[0, 0, 1.35]];
  for (let i = 1; i <= nu; i++) {
    const a = 1.35 - droop * (i / nu) ** 1.5;
    const [y, z] = mid[i - 1];
    mid.push([y + Math.sin(a) / nu, z + Math.cos(a) / nu, a]);
  }
  return sheet(
    nu,
    4,
    (u, v) => {
      const [y, z, a] = mid[Math.round(u * nu)];
      const stalk = 0.012 + 0.05 * width;
      const w = stalk + width * Math.sin(Math.PI * u ** 0.85) ** 0.75;
      // a doccia: i bordi più alti della nervatura
      const lift =
        Math.abs(v) ** 1.4 * w * 0.42 +
        wave * Math.sin(u * 21 + v) * Math.abs(v) * w;
      return [v * w, y + lift * Math.cos(a), z - lift * Math.sin(a)];
    },
    (u, v) =>
      Math.abs(v) < 0.1
        ? blend(light, "#f4f7c8", 0.35)
        : blend(dark, light, u * 0.75 + Math.abs(v) * 0.25),
    tint,
  );
}

const stem = (h: number, lean: number, r = 0.016) =>
  solid(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.05, 0),
        new THREE.Vector3(lean * 0.2, h * 0.5, 0),
        new THREE.Vector3(lean, h, 0),
      ]),
      6,
      r,
      5,
    ),
    (_x, y) => blend("#4f9a68", "#8fc77f", y / h),
  );

/* ---------- fiori (alti circa 1, base a y = 0) ---------- */

export function tulip(open: number) {
  const parts = [stem(0.72, 0.03)];
  for (const k of [0, 1, 2])
    parts.push(
      move(archedLeaf(0.075, 1 + k * 0.25, 0.05, "#4d9a70", "#86c48a", 8), {
        r: [0, 0.7 + k * 2.2, 0],
        s: 0.62 - k * 0.07,
      }),
    );
  for (let k = 0; k < 6; k++) {
    const inner = k % 2;
    const a0 = (k / 6) * TAU;
    parts.push(
      sheet(
        10,
        6,
        (u, v) => {
          const belly = Math.sin(Math.PI * (0.08 + u * (0.72 - open * 0.25)));
          const r =
            (0.02 + 0.155 * belly ** 0.8 + open * 0.07 * u * u) *
            (inner ? 0.88 : 1);
          const half = 0.72 * Math.sin(Math.PI * (0.16 + 0.8 * u)) ** 0.75;
          const a = a0 + v * half;
          // petalo a cucchiaio: il centro sporge, la punta si arriccia in fuori
          const rr = r * (1 - 0.1 * v * v) + open * 0.05 * u ** 5;
          return [
            0.03 + Math.cos(a) * rr,
            0.7 + u * (inner ? 0.34 : 0.32) - 0.035 * v * v * u,
            Math.sin(a) * rr,
          ];
        },
        (u, v) => {
          const k = 0.7 + 0.3 * Math.min(1, u * 1.7) + 0.06 * (1 - v * v);
          return [k, k * (0.96 + 0.04 * u), k];
        },
        1,
      ),
    );
  }
  return join(parts);
}

/** Fiore a petali larghi, rivolto verso chi guarda. `rings` giri di petali */
export function bigFlower(petals: number, rings: number, pointed: boolean) {
  const parts = [
    stem(0.8, 0.05, 0.02),
    ...[0.4, 2.9, 4.6].map((a, i) =>
      move(archedLeaf(0.16, 1.5, 0.12, "#3f8f6a", "#7cc088", 8), {
        p: [0.01, 0.06 + i * 0.13, 0],
        r: [0, a, 0],
        s: 0.4 - i * 0.04,
      }),
    ),
  ];
  const head: THREE.BufferGeometry[] = [];
  for (let ring = 0; ring < rings; ring++) {
    const len = 0.31 * (1 - ring * 0.25);
    const rise = 0.12 + ring * 0.32;
    const n = petals;
    for (let k = 0; k < n; k++) {
      const a = ((k + ring * 0.5) / n) * TAU;
      const w = (pointed ? 1 : 1.42) * ((len * Math.PI) / n) * 1.02;
      head.push(
        sheet(
          6,
          4,
          (u, v) => {
            const shape = pointed
              ? Math.sin(Math.PI * (0.1 + 0.88 * u)) ** 0.8
              : Math.sin(Math.PI * (0.1 + 0.62 * u ** 1.1)) *
                (u > 0.98 ? 0.86 : 1);
            const d = 0.03 + u * len * (pointed ? 1 : 1 - 0.1 * v ** 4 * u);
            const y =
              rise * u * len +
              0.05 * Math.sin(u * Math.PI) -
              0.05 * u * u +
              0.03 * v * v * u +
              ring * 0.018;
            const s = v * w * shape;
            return [
              Math.cos(a) * d - Math.sin(a) * s,
              y,
              Math.sin(a) * d + Math.cos(a) * s,
            ];
          },
          (u, v) => {
            // gola più scura, nervatura chiara
            const t = 0.62 + 0.38 * Math.min(1, u * 1.8) + 0.08 * (1 - v * v);
            return [t, t * (0.9 + 0.1 * u), t];
          },
          1,
        ),
      );
    }
  }
  const heart = new THREE.SphereGeometry(0.075, 14, 8);
  heart.scale(1, 0.7, 1);
  heart.translate(0, 0.045 + (rings - 1) * 0.02, 0);
  head.push(
    solid(heart, (x, y, z) =>
      blend(
        "#e08a2e",
        "#ffd957",
        y * 9 + Math.sin(x * 190) * Math.sin(z * 190) * 0.4,
      ),
    ),
  );
  parts.push(move(join(head), { p: [0.05, 0.8, 0], r: [0.75, 0, 0] }));
  return join(parts);
}

/** Spiga di campanelle: più fitte e piccole verso la punta */
export function bellSpire() {
  const parts = [
    stem(1, 0.05, 0.018),
    ...[0, 1, 2, 3].map((k) =>
      move(archedLeaf(0.11, 1.7, 0.08, "#4a9a78", "#93cf93", 8), {
        r: [0, k * 1.6 + 0.4, 0],
        s: 0.42,
      }),
    ),
  ];
  const n = 17;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const a = k * 2.4;
    const s = 0.125 * (1 - t * 0.68);
    const bell = sheet(
      5,
      8,
      (u, v) => {
        const r = 0.18 + 0.32 * Math.sin(u * 1.5) + 0.22 * u ** 4;
        const b = v * Math.PI;
        const lobe = 1 + 0.14 * u ** 3 * Math.cos(b * 5);
        return [Math.cos(b) * r * lobe, -u * 1.15, Math.sin(b) * r * lobe];
      },
      (u) => {
        const c = 0.72 + 0.34 * u;
        return [c, c, c];
      },
      1,
    );
    parts.push(
      move(bell, {
        p: [0.03 + Math.sin(a) * 0.035, 0.42 + t * 0.6, Math.cos(a) * 0.035],
        r: [-0.95 + t * 0.4, a, 0],
        s,
      }),
    );
  }
  return join(parts);
}

/** Fogliolina delle chiome: a cucchiaio, punta verso y+, dorso verso z+ */
export const canopyLeaf = () =>
  sheet(
    3,
    2,
    (u, v) => {
      const w = 0.36 * Math.sin(Math.PI * (0.1 + 0.84 * u)) ** 0.8;
      return [v * w, u - 0.3, 0.16 * Math.sin(u * 2.6) - 0.12 * v * v];
    },
    (u, v) => {
      const k = 0.8 + 0.2 * u + (v === 0 ? 0.07 : 0);
      return [k, k, k * 0.98];
    },
    1,
  );

/* ---------- margherita e aromatiche (base a y = 0) ---------- */

/** Dado deterministico delle forme: stessa pianta a ogni visita */
const dice = (seed: number) => {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
};

/** Margherita: petali stretti e bianchi in un giro solo, cuore giallo bombato */
export function daisy() {
  const parts = [
    stem(0.9, 0.04, 0.02),
    ...[0.5, 2.5, 4.4].map((a) =>
      move(archedLeaf(0.13, 2, 0, "#4d9a63", "#8cc97c", 4), {
        r: [0, a, 0],
        s: 0.34,
      }),
    ),
  ];
  const head: THREE.BufferGeometry[] = [];
  const n = 13;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const long = 0.27 * (0.92 + 0.12 * Math.sin(k * 2.7));
    head.push(
      sheet(
        4,
        2,
        (u, v) => {
          const d = 0.05 + u * long;
          const w = v * 0.056 * Math.sin(Math.PI * (0.18 + 0.68 * u)) ** 0.7;
          const y =
            0.05 * Math.sin(u * 2.6) +
            0.012 * Math.sin(k * 1.9) -
            0.018 * v * v;
          return [
            Math.cos(a) * d - Math.sin(a) * w,
            y,
            Math.sin(a) * d + Math.cos(a) * w,
          ];
        },
        (u, v) => {
          const t = 0.8 + 0.2 * Math.min(1, u * 2.2) + (v === 0 ? 0 : 0.03);
          return [t, t, t];
        },
        1,
      ),
    );
  }
  const heart = new THREE.SphereGeometry(0.1, 12, 7);
  heart.scale(1, 0.62, 1);
  heart.translate(0, 0.03, 0);
  head.push(
    solid(heart, (x, y, z) =>
      blend(
        "#f2b01e",
        "#ffe45c",
        0.25 + y * 9 + Math.sin(x * 150) * Math.sin(z * 150),
      ),
    ),
  );
  parts.push(move(join(head), { p: [0.04, 0.9, 0], r: [0.6, 0, 0] }));
  return join(parts);
}

/** Punto su una linea che parte dal centro, sale e si apre: `out` quanto si allarga */
const fan = (a: number, out: number, h: number, t: number): V3 => [
  Math.cos(a) * out * (0.18 + 0.82 * t ** 1.25),
  h * t ** 0.92,
  Math.sin(a) * out * (0.18 + 0.82 * t ** 1.25),
];

/**
 * Lavanda: cuscino tondo di foglie sottili grigio argento, da cui escono steli dritti
 * con la spiga viola a verticilli (più stretta in cima, un anello staccato sotto).
 */
export function lavender(rich: boolean) {
  const d = dice(77);
  const parts: THREE.BufferGeometry[] = [];
  const leafs = rich ? 210 : 100;
  for (let i = 0; i < leafs; i++) {
    const t = (i + 0.5) / leafs;
    parts.push(
      move(archedLeaf(0.036, 0.9, 0, "#6f9c7c", "#b4d0b0", 3), {
        p: [Math.cos(i * 2.4) * 0.12 * t, 0, Math.sin(i * 2.4) * 0.12 * t],
        r: [0.25 + t * 0.62, i * 2.39996 + d() * 0.5, 0],
        s: 0.42 + d() * 0.3,
      }),
    );
  }
  const spikes = rich ? 44 : 26;
  for (let i = 0; i < spikes; i++) {
    const t = Math.sqrt((i + 0.5) / spikes);
    const a = i * 2.39996 + d() * 0.4;
    const out = 0.52 * t;
    const h = (1 - 0.3 * t * t) * (0.86 + d() * 0.2);
    // stelo: un filo a sezione triangolare
    parts.push(
      solid(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(
            [0, 0.5, 1].map((k) => new THREE.Vector3(...fan(a, out, h, k))),
          ),
          3,
          0.0075,
          3,
        ),
        (_x, y) => blend("#7c9f80", "#a9c39b", y),
      ),
    );
    // spiga: corone di fiorellini, la prima staccata
    const rows = 7;
    for (let k = 0; k < rows; k++) {
      const u = k ? 0.74 + 0.27 * (k / (rows - 1)) : 0.68;
      const [x, y, z] = fan(a, out, h, u);
      const r = (k ? 0.047 : 0.034) * (1 - 0.6 * (k / rows) ** 1.7);
      const g = new THREE.IcosahedronGeometry(1, rich ? 1 : 0);
      const p = g.getAttribute("position");
      for (let q = 0; q < p.count; q++) {
        // bordo a petali
        const w =
          1 + 0.22 * Math.cos(Math.atan2(p.getZ(q), p.getX(q)) * 5 + k * 1.3);
        p.setXYZ(q, p.getX(q) * w, p.getY(q) * 0.82, p.getZ(q) * w);
      }
      parts.push(
        move(
          solid(
            g,
            (_x, py) => {
              const c = 0.68 + 0.3 * (py * 0.5 + 0.5) + 0.1 * (k / rows);
              return [c, c * 0.97, c];
            },
            1,
          ),
          { p: [x, y, z], r: [0, k * 0.7, 0], s: r },
        ),
      );
    }
  }
  return join(parts);
}

/**
 * Rosmarino: rami legnosi che partono bassi e risalgono, ognuno a modo suo, fitti di
 * aghi verde scuro (chiari sotto); qualche fiorellino azzurro verso le punte.
 */
export function rosemary(rich: boolean) {
  const d = dice(1312);
  const parts: THREE.BufferGeometry[] = [];
  const branches = rich ? 32 : 19;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < branches; i++) {
    const t = Math.sqrt((i + 0.3) / branches);
    const a = i * 2.39996 + d() * 0.9;
    const out = 0.62 * t * (0.75 + d() * 0.5);
    const h = (1.02 - 0.42 * t * t) * (0.72 + d() * 0.45);
    const twist = (d() - 0.5) * 0.3;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.05, -0.04, Math.sin(a) * 0.05),
      new THREE.Vector3(
        Math.cos(a + twist) * out * 0.72,
        h * 0.34,
        Math.sin(a + twist) * out * 0.72,
      ),
      new THREE.Vector3(Math.cos(a) * out, h * 0.7, Math.sin(a) * out),
      new THREE.Vector3(
        Math.cos(a - twist) * out * 0.98,
        h,
        Math.sin(a - twist) * out * 0.98,
      ),
    ]);
    parts.push(
      solid(new THREE.TubeGeometry(curve, 6, 0.014, 4), (_x, y) =>
        blend("#8a6a55", "#7f9a6a", y / h - 0.1),
      ),
    );
    const needles = Math.round((rich ? 62 : 40) * (0.7 + 0.3 * h));
    for (let k = 0; k < needles; k++) {
      const u = 0.07 + 0.93 * (k / (needles - 1));
      const c = curve.getPointAt(u);
      const dir = curve.getTangentAt(u);
      const side = new THREE.Vector3(1, 0, 0).applyAxisAngle(up, k * 2.4 + i);
      const grow = side
        .multiplyScalar(1 - 0.55 * u ** 5)
        .addScaledVector(dir, 0.75 + 0.5 * u ** 4)
        .normalize();
      const len = 0.135 * (1 - 0.35 * u ** 3) * (0.85 + d() * 0.3);
      const flat = new THREE.Vector3().crossVectors(grow, dir).normalize();
      const shade = 0.25 + 0.55 * u + d() * 0.2;
      parts.push(
        sheet(
          2,
          1,
          (s, v) => {
            const w = 0.0125 * v * (s > 0.9 ? 0.35 : 1);
            const q = c
              .clone()
              .addScaledVector(grow, s * len)
              .addScaledVector(flat, w);
            return [q.x, q.y - 0.02 * s * s, q.z];
          },
          (s) => blend("#2f6b52", "#7fae7c", shade * (0.55 + 0.45 * s)),
        ),
      );
    }
    // fiori: piccoli, a gruppetti, non su tutti i rami
    if (i % 3 === 0)
      for (let k = 0; k < 5; k++) {
        const c = curve.getPointAt(0.66 + k * 0.065);
        parts.push(
          move(
            solid(new THREE.IcosahedronGeometry(0.019, 0), () =>
              blend("#a9b8f5", "#d5dcff", d()),
            ),
            {
              p: [
                c.x + Math.cos(k * 2.4) * 0.045,
                c.y + 0.01,
                c.z + Math.sin(k * 2.4) * 0.045,
              ],
            },
          ),
        );
      }
  }
  return join(parts);
}
