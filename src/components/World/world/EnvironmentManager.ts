import * as THREE from "three";
import {
  CLR,
  clamp,
  DESTINATIONS,
  type Destination,
  random,
  smooth,
} from "./config";
import { createGarden } from "./Garden";
import { createGrass } from "./GrassSystem";
import { box, clay, disposeTree, instances } from "./kit";
import {
  createLandscape,
  HAZE,
  SEA,
  SHORE_GLSL,
  shoreX,
  streamPoints,
} from "./Landscape";
import type { WorldPath } from "./WorldPath";

/*
 * Il prato: terreno con dislivelli leggeri, tre strade scavate nell'erba (ognuna col suo
 * materiale), margherite. Il terreno prosegue nel paesaggio: colline a sinistra, spiaggia a
 * destra. Intorno crescono il giardino (Garden) e il panorama (Landscape). È tutto lì da
 * prima che il pupo cada: ci atterra sopra.
 */

const SIZE = 44; // lato della parte con strade ed erba
const CENTER_Z = -6;
const MASK = 256; // risoluzione della mappa delle strade

const noise = (x: number, z: number) =>
  Math.sin(x * 0.55 + 1.3) * Math.cos(z * 0.47 - 0.6) * 0.6 +
  Math.sin(x * 1.21 - z * 0.83) * 0.28 +
  Math.sin(x * 2.3 + z * 1.9 + 2) * 0.12;

export interface Environment {
  group: THREE.Group;
  update: (state: {
    time: number;
    /** altezza del pupo da terra, in raggi del corpo (0 o meno: appoggiato) */
    gap: number;
    pupo: { x: number; z: number };
    selected: Destination | null;
    dt: number;
    still: boolean;
    /** animazioni in pausa: `time` è fermo, resta solo ciò che muove il pupo */
    paused: boolean;
  }) => void;
  dispose: () => void;
}

export function createEnvironment(
  paths: Record<Destination, WorldPath>,
  lowPower: boolean,
): Environment {
  const group = new THREE.Group();
  const portrait = Math.abs(paths.ciao.place.x) < 5;
  const shift = portrait ? -3.6 : 0; // costa più vicina sugli schermi stretti
  /** distanza dal bagnasciuga: negativa a terra, positiva in mare */
  const coast = (x: number, z: number) => x - shoreX(z, shift);
  const stream = streamPoints(portrait, shift);
  const streamFar = (x: number, z: number) => {
    let d = 1e9;
    if (z > -14) return d; // il ruscello passa solo dietro a Lavori
    for (const p of stream) d = Math.min(d, Math.hypot(x - p.x, z - p.z));
    return d;
  };

  /* ---------- strade: distanza dalla linea di mezzo ---------- */
  const near = (x: number, z: number) => {
    let best = 1e9;
    let which = 0;
    DESTINATIONS.forEach((dest, i) => {
      const p = paths[dest].outside;
      for (let k = 0; k < p.length - 1; k += 3) {
        const a = p[k];
        const b = p[Math.min(k + 3, p.length - 1)];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = clamp(
          ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz),
          0,
          1,
        );
        const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
        if (d < best) {
          best = d;
          which = i;
        }
      }
    });
    return { d: best, which };
  };
  /** 1 sulla strada, 0 nel prato; la larghezza varia un po' lungo il percorso */
  const pathAmount = (x: number, z: number, d: number) => {
    const w = 0.82 + 0.16 * noise(x * 1.7, z * 1.7);
    const road = 1 - smooth(w - 0.12, w + 0.3, d);
    // le strade cominciano poco più in là: il pupo atterra sull'erba
    return (
      road * smooth(1.7, 2.6, Math.hypot(x, z) + 0.25 * noise(x * 3, z * 3))
    );
  };
  // spianate davanti ai portali: niente erba dentro le facciate
  const clearing = (x: number, z: number) => {
    let c = 0;
    for (const dest of DESTINATIONS) {
      const { place } = paths[dest];
      const dx = x - place.x;
      const dz = z - place.z;
      const lx = dx * Math.cos(place.rot) - dz * Math.sin(place.rot);
      const lz = dx * Math.sin(place.rot) + dz * Math.cos(place.rot);
      const half = dest === "lavori" ? (portrait ? 3.9 : 4.7) : 2.5;
      if (Math.abs(lx) < half && lz > -0.4 && lz < 1.35) c = 1;
    }
    return c;
  };

  const data = new Uint8Array(MASK * MASK * 4);
  const amount = new Float32Array(MASK * MASK);
  for (let j = 0; j < MASK; j++) {
    for (let i = 0; i < MASK; i++) {
      const x = ((i + 0.5) / MASK - 0.5) * SIZE;
      const z = ((j + 0.5) / MASK - 0.5) * SIZE + CENTER_Z;
      const { d, which } = near(x, z);
      const a = pathAmount(x, z, d);
      const k = j * MASK + i;
      amount[k] = a;
      // sponde del ruscello; a zero sul bordo della mappa, che oltre si ripete
      const bank =
        smooth(2.1, 1, streamFar(x, z)) *
        smooth(0, 6, Math.min(i, j, MASK - i));
      data.set(
        [a * 255, which * 127, smooth(3.2, 0.6, d) * 255, bank * 255],
        k * 4,
      );
    }
  }
  const mask = new THREE.DataTexture(data, MASK, MASK);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  const amountAt = (x: number, z: number) => {
    const i = clamp(Math.floor((x / SIZE + 0.5) * MASK), 0, MASK - 1);
    const j = clamp(
      Math.floor(((z - CENTER_Z) / SIZE + 0.5) * MASK),
      0,
      MASK - 1,
    );
    return amount[j * MASK + i];
  };
  const nearPath = (x: number, z: number) => {
    const i = clamp(Math.floor((x / SIZE + 0.5) * MASK), 0, MASK - 1);
    const j = clamp(
      Math.floor(((z - CENTER_Z) / SIZE + 0.5) * MASK),
      0,
      MASK - 1,
    );
    return data[(j * MASK + i) * 4 + 2] / 255;
  };
  /** Dislivelli: solo lontano da strade, portali e radura (il pupo rotola in piano) */
  const height = (x: number, z: number) => {
    const flat = Math.max(nearPath(x, z), 1 - smooth(1.5, 5, Math.hypot(x, z)));
    let portals = 0;
    for (const dest of DESTINATIONS) {
      const { place } = paths[dest];
      portals = Math.max(
        portals,
        1 - smooth(3.4, 6, Math.hypot(x - place.x, z - place.z)),
      );
    }
    let h = (0.28 + 0.42 * noise(x, z)) * (1 - Math.max(flat, portals));
    // oltre il prato il terreno si alza in colline
    const away = Math.hypot(x, z + 4);
    if (away > 17) {
      h +=
        smooth(17, 34, away) *
        (1.1 + 1.3 * Math.sin(x * 0.19 + 1) * Math.cos(z * 0.16));
      // letto del ruscello
      const s = streamFar(x, z);
      h = h * smooth(0.8, 5, s) - 0.16 * smooth(1.5, 0.5, s);
    }
    // verso il mare: prato, poi sabbia che scende sotto l'acqua
    const k = coast(x, z);
    if (k > -10) {
      const sand = k < 0 ? SEA * (1 + k / 6) : SEA - 0.22 * k;
      h = h + (Math.max(sand, -3) - h) * smooth(-10, -5, k);
    }
    return h;
  };

  /* ---------- terreno ---------- */
  // maglia fitta dove ci sono strade e portali, sempre più larga verso le colline
  const inner = lowPower ? 60 : 110;
  const outer = lowPower ? 14 : 24;
  const axis = (c: number, before: number, after: number) => {
    const list: number[] = [];
    for (let i = outer; i > 0; i--)
      list.push(c - SIZE / 2 - before * (i / outer) ** 1.6);
    for (let i = 0; i <= inner; i++) list.push(c + (i / inner - 0.5) * SIZE);
    for (let i = 1; i <= outer; i++)
      list.push(c + SIZE / 2 + after * (i / outer) ** 1.6);
    return list;
  };
  const xs = axis(0, 26, 10);
  const zs = axis(CENTER_Z, 66, 16);
  const groundGeo = new THREE.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1);
  const pos = groundGeo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = xs[i % xs.length];
    const z = zs[Math.floor(i / xs.length)];
    // la strada è appena incassata nel prato
    pos.setXYZ(i, x, height(x, z) - 0.05 * amountAt(x, z), z);
  }
  groundGeo.computeVertexNormals();
  const groundUniforms = {
    uMask: { value: mask },
    uPupo: { value: new THREE.Vector2() },
    uShade: { value: 0 },
    uPick: { value: new THREE.Vector3() },
    uGrassA: { value: new THREE.Color(CLR.grassDeep) },
    uGrassB: { value: new THREE.Color(CLR.grass) },
    uFar: { value: new THREE.Color(CLR.grassFar) },
    uHaze: { value: new THREE.Color(HAZE) },
    uSand: { value: new THREE.Color("#fbe6c0") },
    uShore: { value: shift },
    // terra rosata, ghiaia lilla chiara, sabbia gialla
    uSoil: {
      value: ["#f6cdbd", "#ddd4f2", "#f7e2a6"].map((c) => new THREE.Color(c)),
    },
  };
  const groundMat = new THREE.MeshStandardMaterial({
    name: "terreno",
    roughness: 1,
  });
  groundMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, groundUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPlace;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvPlace = position.xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec2 vPlace;
        uniform sampler2D uMask;
        uniform float uShade;
        uniform vec2 uPupo;
        uniform vec3 uPick, uGrassA, uGrassB, uFar, uHaze, uSand, uSoil[3];
        ${SHORE_GLSL}
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x),
                     mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        vec4 road = texture2D(uMask, vec2(vPlace.x / ${SIZE}.0 + 0.5, (vPlace.y + ${-CENTER_Z}.0) / ${SIZE}.0 + 0.5));
        float grain = vnoise(vPlace * 9.0) * 0.6 + vnoise(vPlace * 27.0) * 0.4;
        float onRoad = smoothstep(0.35, 0.62, road.r + (grain - 0.5) * 0.35);
        int which = int(floor(road.g * 2.0 + 0.5));
        vec3 soil = which == 0 ? uSoil[0] : which == 1 ? uSoil[1] : uSoil[2];
        float pick = which == 0 ? uPick.x : which == 1 ? uPick.y : uPick.z;
        soil *= 0.86 + 0.2 * grain + 0.22 * pick;
        vec3 lawn = mix(uGrassA, uGrassB, 0.35 + 0.5 * vnoise(vPlace * 0.8) + 0.25 * (grain - 0.5));
        float far = length(vec2(vPlace.x, min(vPlace.y + 4.0, (vPlace.y + 4.0) * 0.7)));
        // oltre l'erba vera: chiazze larghe, come campi dipinti
        vec3 field = uFar * (0.93 + 0.14 * smoothstep(0.35, 0.65, vnoise(vPlace * 0.16 + 3.0)) + 0.06 * (grain - 0.5));
        lawn = mix(lawn, field, smoothstep(9.0, 19.0, far));
        lawn = mix(lawn, uHaze, smoothstep(22.0, 90.0, -vPlace.y) * 0.45);
        // sponde del ruscello e spiaggia
        float sea = coast(vPlace);
        float sandy = smoothstep(-6.4, -5.1, sea + (vnoise(vPlace * 0.9) - 0.5) * 1.7 + (grain - 0.5) * 0.6);
        vec3 sand = uSand * (0.95 + 0.09 * grain);
        // increspature del vento e bagnasciuga più scuro
        sand *= 1.0 - 0.035 * smoothstep(0.3, 0.9, sin(sea * 5.0 + vnoise(vPlace * 0.7) * 7.0)) * smoothstep(-0.8, -1.8, sea);
        sand = mix(sand, sand * vec3(0.86, 0.82, 0.8), smoothstep(-1.1, 0.1, sea + (grain - 0.5) * 0.3));
        lawn = mix(lawn, sand, max(sandy, smoothstep(0.25, 0.8, road.a + (grain - 0.5) * 0.4) * 0.8));
        // bordo della strada: un filo d'ombra dell'erba
        float rim = smoothstep(0.2, 0.55, road.r) * (1.0 - smoothstep(0.55, 0.95, road.r));
        diffuseColor.rgb = mix(lawn, soil, onRoad) * (1.0 - 0.2 * rim);
        // ombra di contatto del pupo: compare e si stringe mentre arriva
        float under = length(vPlace - uPupo - vec2(0.1, -0.12));
        diffuseColor.rgb *= mix(vec3(0.5, 0.42, 0.62), vec3(1.0), smoothstep(0.15, 2.1 - 0.85 * uShade, under) * uShade + 1.0 - uShade);`,
      );
  };
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  group.add(ground);

  /* ---------- erba ---------- */
  const wet = (x: number, z: number) =>
    coast(x, z) > -5.6 || streamFar(x, z) < 1.7;
  const grass = createGrass(
    lowPower ? 42000 : 90000,
    { x: portrait ? 10 : 17, z0: -20, z1: portrait ? 16 : 11 },
    height,
    (x, z) =>
      clearing(x, z) || streamFar(x, z) < 1.7
        ? 0
        : (1 - smooth(0.12, 0.6, amountAt(x, z))) * smooth(-5, -7, coast(x, z)),
  );
  group.add(grass.mesh);

  /* ---------- pietre: ogni strada ha le sue ---------- */
  const rnd = random(21);
  const stones: Record<Destination, THREE.InstancedMesh> = {} as never;
  const stoneMats = {} as Record<Destination, THREE.MeshStandardMaterial>;
  for (const dest of DESTINATIONS) {
    const path = paths[dest];
    const list: Parameters<typeof instances>[2] = [];
    const slab = dest === "lavori";
    for (let s = 2.4; s < path.door - 0.4; s += slab ? 0.86 : 0.5) {
      const { x, z, heading } = path.at(s);
      if (slab) {
        // lastre regolari, posate a mano: progetto con un po' di gioco
        list.push({
          p: [x + (rnd() - 0.5) * 0.12, -0.02, z],
          r: [0, heading + (rnd() - 0.5) * 0.14, 0],
          s: [1.02 + rnd() * 0.26, 1, 1],
          c: ["#f7f3ff", "#e6dcfb", "#cfe4fb"][Math.floor(rnd() * 3)],
        });
      } else {
        for (const side of [-1, 1]) {
          const off = side * (0.16 + rnd() * 0.42);
          const size = 0.17 + rnd() * 0.15;
          list.push({
            p: [
              x + Math.cos(heading) * off,
              -0.03,
              z - Math.sin(heading) * off + (rnd() - 0.5) * 0.25,
            ],
            r: [0, rnd() * 6, 0],
            s: [size, 0.07, size * (0.75 + rnd() * 0.3)],
            c: (dest === "ciao"
              ? ["#ffe9e2", "#f3a99a", "#ffc9cf"]
              : ["#fff6d6", "#ffd766", "#f3c9a0"])[Math.floor(rnd() * 3)],
          });
        }
      }
    }
    stoneMats[dest] = clay("#ffffff", 0.85);
    stones[dest] = instances(
      slab ? box(1, 0.1, 0.66, 0.045, 2) : new THREE.SphereGeometry(1, 14, 10),
      stoneMats[dest],
      list,
    );
    group.add(stones[dest]);
  }

  /* ---------- giardino e panorama ---------- */
  const breeze = { uTime: grass.uniforms.uTime, uWind: grass.uniforms.uWind };
  const garden = createGarden(
    { portrait, lowPower },
    paths,
    {
      height,
      coast,
      open: (x, z) => amountAt(x, z) < 0.05 && !clearing(x, z),
    },
    breeze,
  );
  const landscape = createLandscape(
    { portrait, shift, lowPower },
    stream,
    breeze,
  );
  group.add(garden.group, landscape.group);

  /* ---------- margherite ---------- */
  const plants = new THREE.Group();
  group.add(plants);
  const petals: Parameters<typeof instances>[2] = [];
  const hearts: Parameters<typeof instances>[2] = [];
  const tints = [CLR.white, CLR.pink, CLR.yellow, "#d9c8ff"];
  for (let i = 0; i < (lowPower ? 60 : 130); i++) {
    const x = (rnd() * 2 - 1) * (portrait ? 8 : 14);
    const z = -15 + rnd() * 23;
    if (amountAt(x, z) > 0.05 || clearing(x, z) || wet(x, z)) continue;
    const y = height(x, z) + 0.3 + rnd() * 0.14;
    const size = 0.07 + rnd() * 0.045;
    const c = tints[Math.floor(rnd() * tints.length)];
    hearts.push({
      p: [x, y + size * 0.3, z],
      s: size * 0.62,
      c: c === CLR.yellow ? CLR.white : CLR.yellow,
    });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.283 + i;
      petals.push({
        p: [x + Math.cos(a) * size, y, z + Math.sin(a) * size],
        r: [0, -a, 0.35],
        s: [size * 0.85, size * 0.28, size * 0.6],
        c,
      });
    }
  }
  const dot = new THREE.SphereGeometry(1, 8, 6);
  plants.add(
    instances(dot, clay("#ffffff", 0.8), petals),
    instances(dot.clone(), clay("#ffffff", 0.8), hearts),
  );
  for (const m of plants.children) m.castShadow = false;

  const pick = [0, 0, 0];
  let lastGap = 0;
  let gust = 9; // secondi dall'ultimo impatto
  let gustPower = 0;
  return {
    group,
    update({ time, gap, pupo, selected, dt, still, paused }) {
      // ombra: sfuma con la quota; erba piegata solo quando la tocca davvero
      const shade = Math.exp(-0.9 * Math.max(0, gap));
      groundUniforms.uShade.value = shade;
      grass.uniforms.uShade.value = shade;
      grass.uniforms.uTouch.value = 1 - smooth(0, 0.3, gap);
      // impatto: un'onda d'aria corre nell'erba, tanto più forte quanto più è veloce
      if (gap <= 0.01 && lastGap > 0.01 && !still) {
        gust = 0;
        gustPower = clamp((lastGap - gap) / Math.max(dt, 1e-3) / 9, 0.1, 1);
      }
      lastGap = gap;
      gust += dt;
      grass.uniforms.uGust.value.set(
        0.8 + gust * 8,
        gustPower * Math.exp(-gust * 2.6),
      );
      groundUniforms.uPupo.value.set(pupo.x, pupo.z);
      landscape.update({ dt: paused ? 0 : dt, time, still });
      // movimento ridotto: fermi anche mare e ruscello, che usano lo stesso orologio
      grass.uniforms.uTime.value = still ? 0 : time;
      grass.uniforms.uWind.value = still ? 0 : 1;
      grass.uniforms.uPupo.value.set(pupo.x, pupo.z);
      DESTINATIONS.forEach((dest, i) => {
        pick[i] = THREE.MathUtils.damp(
          pick[i],
          selected === dest ? 1 : 0,
          7,
          dt,
        );
        stoneMats[dest].emissive.set("#ffffff");
        stoneMats[dest].emissiveIntensity = 0.16 * pick[i];
      });
      groundUniforms.uPick.value.set(pick[0], pick[1], pick[2]);
    },
    dispose() {
      disposeTree(group);
      mask.dispose();
    },
  };
}
