import * as THREE from "three";
import { clamp, random, smooth } from "./config";
import { type Breeze, blend, join, sheet, solid } from "./flora";
import { disposeTree } from "./kit";

/*
 * Il paesaggio intorno al prato: montagne a sinistra, mare e spiaggia a destra, un ruscello,
 * nuvole e, ogni tanto, qualche uccello. Sta tutto oltre i portali: qui si decide anche la
 * forma della costa, che il terreno (EnvironmentManager) e il mare condividono.
 */

/** Livello del mare: il prato sta poco sopra lo zero */
export const SEA = -0.42;
/** Foschia: ci sfuma tutto quello che è lontano. È il colore del cielo sull'orizzonte */
export const HAZE = "#dcefff";

/**
 * Linea di costa: x del bagnasciuga a ogni z. Una cala dietro ai portali, poi la spiaggia
 * si allunga verso un promontorio. Sugli schermi stretti è più vicina.
 */
export const shoreX = (z: number, shift: number) =>
  8.2 +
  shift +
  8.2 * Math.exp(Math.min(z, 12) / 14) +
  4.5 * Math.exp(-(((z + 52) / 14) ** 2)) -
  12 * smooth(-58, -92, z) +
  0.5 * Math.sin(z * 0.35) +
  0.4 * Math.sin(z * 0.13 + 1);
/** Sugli schermi stretti la costa è più vicina */
export const shoreShift = (portrait: boolean) => (portrait ? -3.6 : 0);
/** La stessa curva per gli shader */
export const SHORE_GLSL = /* glsl */ `
  uniform float uShore;
  float coast(vec2 p) {
    float bay = (p.y + 52.0) / 14.0;
    float line = 8.2 + uShore + 8.2 * exp(min(p.y, 12.0) / 14.0)
      + 4.5 * exp(-bay * bay) - 12.0 * smoothstep(58.0, 92.0, -p.y)
      + 0.5 * sin(p.y * 0.35) + 0.4 * sin(p.y * 0.13 + 1.0);
    return p.x - line;
  }`;

/** Il ruscello scende dalle colline, passa dietro Lavori e arriva alla spiaggia */
export function streamPoints(portrait: boolean, shift: number) {
  const dz = portrait ? -3 : 0;
  const mouth = -26 + dz;
  const curve = new THREE.CatmullRomCurve3(
    (
      [
        [-24, -46],
        [-13, -37],
        [-7.6, -31],
        [-11.4, -25.5],
        [-7.2, -21],
        [-1, -20.4],
        [3.4, -23.6],
      ] as const
    )
      .map(([x, z]) => new THREE.Vector3(portrait ? x * 0.72 : x, 0, z + dz))
      .concat(new THREE.Vector3(shoreX(mouth, shift) + 1.5, 0, mouth)),
  );
  return curve.getPoints(110);
}

const noise = (a: number, b: number) =>
  Math.sin(a * 1.7 + 0.4) * Math.cos(b * 1.3 - 0.8) * 0.55 +
  Math.sin(a * 3.1 - b * 2.3 + 1.1) * 0.3 +
  Math.sin(a * 6.3 + b * 4.7) * 0.15;

export interface Landscape {
  group: THREE.Group;
  update: (state: { dt: number; time: number; still: boolean }) => void;
  dispose: () => void;
}

export function createLandscape(
  options: { portrait: boolean; shift: number; lowPower: boolean },
  stream: THREE.Vector3[],
  breeze: Breeze,
): Landscape {
  const { portrait, shift, lowPower } = options;
  const group = new THREE.Group();
  const rnd = random(64);
  const haze = new THREE.Color(HAZE);

  /* ---------- montagne: quattro quinte ad arco, dalla più vicina alla più lontana ---------- */
  // cime: [direzione in gradi (0 davanti, negativo a sinistra), altezza, larghezza in gradi]
  type Peak = [number, number, number];
  const RIDGES: {
    r: number;
    depth: number;
    low: string;
    high: string;
    fade: number;
    peaks: Peak[];
  }[] = [
    {
      r: 37,
      depth: 9,
      low: "#5da578",
      high: "#93cc84",
      fade: 0.03,
      peaks: [
        [-104, 5.5, 15],
        [-82, 4.2, 13],
        [-62, 5.6, 12],
        [-44, 4, 10],
        [-30, 4.7, 8],
        [-17, 3, 6.5],
        [-8, 1.6, 5],
      ],
    },
    {
      r: 56,
      depth: 14,
      low: "#4a9b8b",
      high: "#7fc09a",
      fade: 0.1,
      peaks: [
        [-108, 11, 14],
        [-88, 8.5, 11],
        [-70, 11.5, 11],
        [-52, 8.6, 8],
        [-38, 10.8, 8],
        [-24, 7.6, 6],
        [-13, 8.2, 5.4],
        [-3, 3.6, 4.4],
      ],
    },
    {
      r: 82,
      depth: 20,
      low: "#5592b8",
      high: "#86bccb",
      fade: 0.2,
      peaks: [
        [-112, 18, 12],
        [-92, 15, 10],
        [-76, 19, 9],
        [-60, 15, 8],
        [-45, 18.6, 7.4],
        [-31, 16.4, 6],
        [-19, 18.4, 5.4],
        [-8, 12, 4.6],
        [1, 6.4, 4],
      ],
    },
    {
      r: 118,
      depth: 24,
      low: "#7ba5d8",
      high: "#a2c5e8",
      fade: 0.36,
      peaks: [
        [-100, 25, 11],
        [-68, 26, 9],
        [-52, 23, 7],
        [-37, 27, 6.4],
        [-25, 23, 5],
        [-13.5, 24.5, 4.6],
        [-3, 17, 4],
        [5, 8, 3.6],
        [11, 3.4, 3],
      ],
    },
  ];
  const ridgeHeight = (peaks: Peak[], deg: number) => {
    // unione morbida delle cime: valli rotonde, niente spigoli
    let sum = 0;
    for (const [at, h, w] of peaks) {
      const t = Math.abs(deg - at) / w;
      // un fianco più ripido dell'altro
      const k = deg > at ? 2.3 : 1.9;
      sum += (h * Math.exp(-(t ** k) * 1.1)) ** 3;
    }
    return Math.cbrt(sum);
  };
  const ridgePoint = (
    ridge: (typeof RIDGES)[number],
    deg: number,
    v: number,
  ): [number, number, number] => {
    const h = ridgeHeight(ridge.peaks, deg);
    const a = THREE.MathUtils.degToRad(deg);
    // costoni: la parete rientra e sporge, così la luce disegna i volumi
    const rib = noise(deg * 0.16 + ridge.r, v * 1.4) * ridge.depth * 0.24;
    const back = ridge.depth * v ** 1.25 + rib * Math.sin(Math.PI * v);
    const y =
      h * Math.sin(Math.min(1, v * 1.08) * Math.PI * 0.5) ** 1.15 -
      (v > 0.93 ? (v - 0.93) * h : 0) +
      noise(deg * 0.32, v * 3 + ridge.r) * h * 0.035;
    const r = ridge.r + back;
    return [Math.sin(a) * r, y - 0.7, -Math.cos(a) * r];
  };
  const FROM = -116;
  const TO = 15;
  const steps = lowPower ? 110 : 190;
  const mountains = join(
    RIDGES.map((ridge) =>
      sheet(
        steps,
        lowPower ? 10 : 16,
        (u, v) => ridgePoint(ridge, FROM + (TO - FROM) * u, v * 0.5 + 0.5),
        (u, v) => {
          const k = v * 0.5 + 0.5;
          const patch = noise(u * 34 + ridge.r, k * 5);
          const [r, g, b] = blend(ridge.low, ridge.high, k * 0.8 + patch * 0.3);
          // foschia: più in basso e più lontano, più chiaro
          const f = clamp(ridge.fade + (1 - k) ** 2 * 0.3, 0, 1);
          return [
            r + (haze.r - r) * f,
            g + (haze.g - g) * f,
            b + (haze.b - b) * f,
          ];
        },
      ),
    ),
  );
  const mountainMesh = new THREE.Mesh(
    mountains,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      side: THREE.DoubleSide,
      envMapIntensity: 0.8,
    }),
  );
  group.add(mountainMesh);

  /* ---------- boschetti sulle prime colline: chiome piccole, una sola geometria ---------- */
  const copse = new THREE.InstancedMesh(
    join(
      (
        [
          [0, 0.15, 0, 1],
          [-0.75, -0.15, 0.25, 0.66],
          [0.72, -0.1, 0.2, 0.74],
          [0.2, 0.75, 0.1, 0.62],
        ] as const
      ).map(([x, y, z, r]) => {
        const g = new THREE.IcosahedronGeometry(r, 2);
        g.translate(x, y, z);
        return solid(g, (px, py) => {
          const k = 0.7 + 0.3 * smooth(-0.8, 1.1, py - px * 0.3);
          return [k, k, k];
        });
      }),
    ),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    lowPower ? 70 : 150,
  );
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < copse.count; i++) {
    // a boschetti stretti e ben piantati: una chioma sola sul pendio sembra sospesa
    const seat = Math.floor(i / 6);
    const base = random(seat * 7 + 3);
    const far = base() > 0.62;
    const ridge = RIDGES[far ? 1 : 0];
    const deg = -108 + base() * 98 + (rnd() - 0.5) * (far ? 1.5 : 2);
    const v = 0.24 + base() * 0.5 + (rnd() - 0.5) * 0.05;
    const [x, y, z] = ridgePoint(ridge, deg, v);
    const s = (far ? 0.62 : 0.46) * (0.6 + rnd() * 0.7);
    const tall = rnd() > 0.75 ? 1.45 : 0.92;
    o.position.set(x, y - s * tall * 0.1, z);
    o.scale.set(s, s * tall, s);
    o.rotation.y = rnd() * 6;
    o.updateMatrix();
    copse.setMatrixAt(i, o.matrix);
    color.set(["#5fa57c", "#79b982", "#94cb8a", "#6aae92"][i % 4]);
    copse.setColorAt(i, color.lerp(haze, ridge.fade + 0.05));
  }
  group.add(copse);

  /* ---------- mare ---------- */
  const seaGeo = new THREE.PlaneGeometry(
    1,
    1,
    lowPower ? 60 : 110,
    lowPower ? 60 : 110,
  );
  seaGeo.rotateX(-Math.PI / 2);
  const sp = seaGeo.getAttribute("position");
  for (let i = 0; i < sp.count; i++) {
    // maglia fitta vicino alla riva, larga verso l'orizzonte
    const u = sp.getX(i) + 0.5;
    const v = 0.5 - sp.getZ(i);
    sp.setXYZ(i, -8 + 60 * u + 280 * u ** 4, SEA, 34 - 90 * v - 220 * v ** 4);
  }
  const seaUniforms = {
    ...breeze,
    uShore: { value: shift },
    uFoam: { value: new THREE.Color("#ffffff") },
    uShallow: { value: new THREE.Color("#b4efe2") },
    uMid: { value: new THREE.Color("#83d6ea") },
    uDeep: { value: new THREE.Color("#5db2ea") },
    uHaze: { value: haze.clone().convertLinearToSRGB() },
  };
  const sea = new THREE.Mesh(
    seaGeo,
    new THREE.ShaderMaterial({
      name: "mare",
      uniforms: seaUniforms,
      vertexShader: /* glsl */ `
        ${SHORE_GLSL}
        uniform float uTime;
        varying vec2 vPlace;
        varying float vDist;
        void main() {
          vec3 p = position;
          vPlace = p.xz;
          float off = smoothstep(0.0, 9.0, coast(p.xz));
          // le creste seguono la costa e vanno tutte verso riva (come nel fragment shader)
          float m = coast(p.xz) + uTime * 0.36;
          p.y += off * (0.07 * sin(m * 0.55) + 0.05 * sin(m * 0.9 + 1.3 * sin(p.z * 0.24)));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${SHORE_GLSL}
        uniform float uTime;
        uniform vec3 uFoam, uShallow, uMid, uDeep, uHaze;
        varying vec2 vPlace;
        varying float vDist;
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x),
                     mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          float k = coast(vPlace);
          // m: distanza dalla riva in un sistema che avanza verso la spiaggia. Tutto quello
          // che si muove è disegnato lì, così le onde hanno una sola direzione
          float m = k + uTime * 0.36;
          float n = vnoise(vPlace * vec2(0.22, 0.5));
          vec3 c = mix(uShallow, uMid, smoothstep(0.4, 5.5, k + n * 1.6));
          c = mix(c, uDeep, smoothstep(5.0, 24.0, k + n * 5.0));
          // onde: mezzelune chiare, come tratti di pennello. Lontano si sciolgono
          float near = 1.0 - smoothstep(26.0, 95.0, vDist);
          float swell = m * 1.35 + vnoise(vec2(m * 0.16, vPlace.y * 0.2)) * 3.2;
          float crest = smoothstep(0.86, 0.99, sin(swell));
          float gaps = smoothstep(0.52, 0.72, vnoise(vec2(m * 0.5, vPlace.y * 0.3) + 7.0));
          c = mix(c, uFoam, crest * gaps * 0.5 * near * smoothstep(1.2, 4.0, k));
          c *= 1.0 + 0.05 * sin(swell - 0.9) * near;
          // riva: un bordo di schiuma sottile che va e viene
          float breath = 0.34 * sin(uTime * 0.486 + 0.7 * sin(vPlace.y * 0.21)) + 0.1 * sin(vPlace.y * 0.9);
          float lace = vnoise(vec2(m, vPlace.y) * 3.2) * 0.22;
          float edge = k - 0.42 - breath - lace;
          c = mix(c, uFoam, (1.0 - smoothstep(0.0, 0.2, abs(edge))) * 0.85);
          c = mix(c, uFoam, (1.0 - smoothstep(0.0, 0.16, abs(edge - 1.15 + breath * 0.5))) * 0.3);
          c = mix(c, uFoam, (1.0 - smoothstep(-0.2, 0.0, edge)) * 0.25);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // foschia nei colori dello schermo: deve incontrare il cielo, che è CSS
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, smoothstep(30.0, 230.0, vDist) * 0.86);
        }`,
    }),
  );
  sea.frustumCulled = false;
  group.add(sea);

  /* ---------- ruscello: un nastro che segue la curva ---------- */
  const n = stream.length - 1;
  const ribbon = sheet(
    n,
    4,
    (u, v) => {
      const i = Math.round(u * n);
      const a = stream[Math.max(0, i - 1)];
      const b = stream[Math.min(n, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      const w = (0.55 + 0.5 * u + 0.16 * Math.sin(i * 0.5)) * v;
      const p = stream[i];
      return [
        p.x - ((b.z - a.z) / l) * w,
        0.03 + (SEA - 0.03) * smooth(0.86, 1, u) + 0.012,
        p.z + ((b.x - a.x) / l) * w,
      ];
    },
    (u, v) => [u, v * 0.5 + 0.5, 0],
  );
  const brook = new THREE.Mesh(
    ribbon,
    new THREE.ShaderMaterial({
      name: "ruscello",
      uniforms: seaUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 color;
        varying vec2 vUv2;
        varying vec2 vPlace;
        void main() {
          vUv2 = color.xy;
          vPlace = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uFoam, uShallow, uMid;
        varying vec2 vUv2;
        varying vec2 vPlace;
        void main() {
          float side = abs(vUv2.y * 2.0 - 1.0);
          float wob = 0.07 * sin(vUv2.x * 90.0);
          float a = 1.0 - smoothstep(0.78 + wob, 0.9 + wob, side);
          vec3 c = mix(uMid, uShallow, smoothstep(0.2, 0.85, side));
          // la corrente: fili chiari che scendono piano
          float run = sin(vUv2.x * 130.0 - uTime * 0.9 + sin(vUv2.y * 7.0) * 1.6);
          c = mix(c, uFoam, smoothstep(0.82, 0.98, run) * (1.0 - side) * 0.55);
          c = mix(c, uFoam, smoothstep(0.66 + wob, 0.8 + wob, side) * 0.5);
          gl_FragColor = vec4(c, a * smoothstep(1.0, 0.93, vUv2.x));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  group.add(brook);

  /* ---------- nuvole ---------- */
  const cloudMat = new THREE.ShaderMaterial({
    name: "nuvole",
    uniforms: {
      uLight: { value: new THREE.Color("#ffffff") },
      uShade: { value: new THREE.Color("#cfe2f8") },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying float vY;
      void main() {
        vN = normalize(mat3(instanceMatrix) * normal);
        vY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight, uShade;
      varying vec3 vN;
      varying float vY;
      void main() {
        vec3 n = normalize(vN);
        float l = n.y * 0.75 - n.x * 0.3 + n.z * 0.25 + vY * 0.35;
        gl_FragColor = vec4(mix(uShade, uLight, smoothstep(-0.45, 0.5, l)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const cloudShape = (puffs: [number, number, number, number][]) =>
    join(
      puffs.map(([x, y, z, r]) => {
        const g = new THREE.SphereGeometry(r, 24, 16);
        g.translate(x, y, z);
        const p = g.getAttribute("position");
        // pancia piatta e un po' irregolare
        for (let i = 0; i < p.count; i++)
          if (p.getY(i) < 0) p.setY(i, p.getY(i) * 0.28);
        return solid(g, () => [1, 1, 1]);
      }),
    );
  const SHAPES = [
    cloudShape([
      [-1.5, 0.12, 0, 0.52],
      [-0.75, 0.38, 0.1, 0.78],
      [0.2, 0.55, 0, 0.95],
      [1.05, 0.3, 0.12, 0.7],
      [1.75, 0.1, 0, 0.45],
      [0.5, 0.12, 0.5, 0.6],
    ]),
    cloudShape([
      [-0.95, 0.12, 0, 0.5],
      [-0.2, 0.4, 0, 0.74],
      [0.55, 0.22, 0.1, 0.6],
      [1.15, 0.08, 0, 0.36],
    ]),
    cloudShape([
      [-2.1, 0.06, 0, 0.4],
      [-1.4, 0.2, 0, 0.56],
      [-0.5, 0.3, 0.1, 0.66],
      [0.3, 0.52, 0, 0.8],
      [1.2, 0.42, 0, 0.66],
      [2, 0.14, 0.1, 0.46],
    ]),
  ];
  // [direzione, quota in gradi sull'orizzonte, distanza, misura, forma]
  const CLOUDS: [number, number, number, number, number][] = [
    [-26, 10.4, 150, 5.4, 0],
    [-9, 9.2, 185, 4.6, 1],
    [5.5, 8.2, 170, 6, 2],
    [15, 4.6, 230, 5, 1],
    [21, 9.6, 145, 5.6, 0],
    [31, 5.8, 200, 6.4, 2],
    [-38, 12.4, 190, 6.4, 2],
    [-4, 15.5, 160, 5.6, 0],
    [12, 14.4, 200, 5, 1],
    [46, 9, 170, 6.6, 0],
    [64, 6.5, 190, 6, 2],
    [-60, 14, 170, 6.4, 1],
    [-84, 13, 180, 6, 0],
    [88, 9, 180, 6, 1],
  ];
  const clouds = SHAPES.map((g, shape) => {
    const mine = CLOUDS.filter((c) => c[4] === shape);
    const m = new THREE.InstancedMesh(g, cloudMat, mine.length);
    m.frustumCulled = false;
    m.userData.list = mine;
    group.add(m);
    return m;
  });
  const placeClouds = (time: number) => {
    for (const m of clouds) {
      (m.userData.list as typeof CLOUDS).forEach(([deg, up, dist, s], i) => {
        const near = 200 / dist;
        const a = THREE.MathUtils.degToRad(
          (portrait ? deg * 0.62 : deg) + time * 0.012 * near,
        );
        o.position.set(
          Math.sin(a) * dist,
          5.5 + Math.tan(THREE.MathUtils.degToRad(up)) * dist,
          -Math.cos(a) * dist,
        );
        o.rotation.set(0, -a, 0);
        o.scale.setScalar(s * (portrait ? 0.86 : 1));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  };
  placeClouds(0);

  /* ---------- uccelli: uno stormo piccolo, ogni tanto ---------- */
  const FLOCK = 5;
  const wing = (side: number) =>
    sheet(
      8,
      2,
      (u, v) => {
        const chord = 0.17 * (1 - u) ** 0.6 + 0.012;
        // ala a gomito: avanti fino al polso, poi indietro
        const sweep = u < 0.45 ? u * 0.22 : 0.099 - (u - 0.45) * 0.42;
        return [
          side * (0.04 + u),
          0.03 * (1 - v * v) * (1 - u),
          v * chord - sweep,
        ];
      },
      (u) => blend("#f7f9ff", "#51618c", smooth(0.35, 0.95, u)),
    );
  const torso = new THREE.SphereGeometry(1, 12, 8);
  torso.scale(0.075, 0.07, 0.3);
  const birdGeo = join([
    wing(-1),
    wing(1),
    solid(torso, (_x, _y, z) => blend("#dfe6f6", "#7f8db3", z * -3)),
  ]);
  const beat = new Float32Array(FLOCK);
  const beatAttr = new THREE.InstancedBufferAttribute(beat, 1);
  birdGeo.setAttribute("aBeat", beatAttr);
  const birds = new THREE.InstancedMesh(
    birdGeo,
    new THREE.ShaderMaterial({
      name: "uccelli",
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute float aBeat;
        attribute vec3 color;
        varying vec3 vC;
        void main() {
          vec3 p = position;
          float span = abs(p.x);
          p.y += aBeat * span * (0.45 + 0.45 * span);
          p.x *= 1.0 - 0.18 * abs(aBeat) * span;
          vC = color;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          gl_FragColor = vec4(vC, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
    FLOCK,
  );
  birds.frustumCulled = false;
  birds.visible = false;
  group.add(birds);
  let flight = -7; // secondi: negativi = attesa del prossimo passaggio
  let way = 1;
  let count = 3;
  const CROSSING = 24;
  const fly = (time: number) => {
    const t = flight / CROSSING;
    const half = portrait ? 30 : 58;
    for (let i = 0; i < FLOCK; i++) {
      // formazione sciolta: ognuno col suo ritmo
      const lag = i * 0.028 + (i % 2) * 0.012;
      const deg = (-half + 2 * half * (t * 1.16 - lag)) * way;
      const a = THREE.MathUtils.degToRad(deg);
      const dist = 47 + (i % 3) * 3.2;
      const y =
        9.6 +
        i * 0.42 +
        Math.sin(t * 5 + i) * 0.7 +
        Math.sin(time * 0.9 + i * 2) * 0.12;
      o.position.set(Math.sin(a) * dist, y, -Math.cos(a) * dist);
      o.rotation.set(0, -a - (way * Math.PI) / 2, 0);
      o.scale.setScalar(i < count ? 0.92 - i * 0.05 : 0);
      o.updateMatrix();
      birds.setMatrixAt(i, o.matrix);
      // qualche battito, poi planata
      const flap = smooth(-0.25, 0.35, Math.sin(time * 0.85 + i * 1.9));
      beat[i] = 0.16 + flap * 0.62 * Math.sin(time * 8.2 + i * 2.1);
    }
    birds.instanceMatrix.needsUpdate = true;
    beatAttr.needsUpdate = true;
  };

  return {
    group,
    update({ dt, time, still }) {
      if (still) {
        birds.visible = false;
        return;
      }
      placeClouds(time);
      flight += Math.min(dt, 0.1);
      if (flight > CROSSING) {
        flight = -(18 + rnd() * 22);
        way = rnd() > 0.5 ? 1 : -1;
        count = 2 + Math.floor(rnd() * 4);
      }
      birds.visible = flight > 0;
      if (birds.visible) fly(time);
    },
    dispose: () => disposeTree(group),
  };
}
