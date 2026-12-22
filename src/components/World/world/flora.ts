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

/** Pianta grassa a rosetta, raggio circa 0,5 */
export function succulent() {
  const parts: THREE.BufferGeometry[] = [];
  const rings: [number, number, number][] = [
    [9, 0.34, 0.22],
    [8, 0.27, 0.62],
    [6, 0.19, 1.02],
    [4, 0.11, 1.35],
  ];
  rings.forEach(([n, len, up], ring) => {
    for (let k = 0; k < n; k++) {
      const g = new THREE.SphereGeometry(1, 8, 6);
      const p = g.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const t = z * 0.5 + 0.5; // 0 attaccatura, 1 punta
        const w = 0.42 + 0.75 * Math.sin(Math.PI * t * 0.8);
        const tip = t > 0.93 ? 0.35 : 1;
        p.setXYZ(
          i,
          p.getX(i) * w * 0.42 * tip,
          p.getY(i) * 0.24 * tip,
          t * 1.45,
        );
      }
      parts.push(
        move(
          solid(
            g,
            (_x, _y, z) => {
              const t = z / 1.45;
              const e = 0.62 + 0.42 * t;
              return [e + 0.16 * t ** 4, e, e];
            },
            1,
          ),
          {
            p: [0, 0.05 + ring * 0.035, 0],
            r: [-up, ((k + ring * 0.5) / n) * TAU, 0],
            s: len,
          },
        ),
      );
    }
  });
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
