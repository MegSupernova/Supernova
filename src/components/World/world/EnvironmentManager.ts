import * as THREE from "three";
import {
  CLR,
  clamp,
  DESTINATIONS,
  type Destination,
  random,
  smooth,
} from "./config";
import { createGrass } from "./GrassSystem";
import { box, clay, disposeTree, instances } from "./kit";
import { portalToWorld, type WorldPath } from "./WorldPath";

/*
 * Il prato: terreno con dislivelli leggeri, tre strade scavate nell'erba (ognuna col suo
 * materiale), cespugli e fiori. È lì da prima che il pupo cada: ci atterra sopra.
 */

const SIZE = 44; // lato del terreno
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
  }) => void;
  dispose: () => void;
}

export function createEnvironment(
  paths: Record<Destination, WorldPath>,
  lowPower: boolean,
): Environment {
  const group = new THREE.Group();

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
      data.set([a * 255, which * 127, smooth(3.2, 0.6, d) * 255, 255], k * 4);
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
    return (0.28 + 0.42 * noise(x, z)) * (1 - Math.max(flat, portals));
  };

  /* ---------- terreno ---------- */
  const seg = lowPower ? 60 : 110;
  const groundGeo = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
  groundGeo.rotateX(-Math.PI / 2);
  groundGeo.translate(0, 0, CENTER_Z);
  const pos = groundGeo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // la strada è appena incassata nel prato
    pos.setY(i, height(x, z) - 0.05 * amountAt(x, z));
  }
  groundGeo.computeVertexNormals();
  const groundUniforms = {
    uMask: { value: mask },
    uPupo: { value: new THREE.Vector2() },
    uShade: { value: 0 },
    uPick: { value: new THREE.Vector3() },
    uGrassA: { value: new THREE.Color(CLR.grassDeep) },
    uGrassB: { value: new THREE.Color(CLR.grass) },
    uFar: { value: new THREE.Color("#e9f5ea") },
    // terra rosata, ghiaia lilla chiara, sabbia gialla
    uSoil: {
      value: ["#f6cdbd", "#ddd4f2", "#f7e2a6"].map((c) => new THREE.Color(c)),
    },
  };
  const groundMat = new THREE.MeshStandardMaterial({
    name: "terreno",
    roughness: 1,
    transparent: true,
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
        uniform vec3 uPick, uGrassA, uGrassB, uFar, uSoil[3];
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
        float far = length(vPlace - vec2(0.0, -4.0));
        lawn = mix(lawn, uFar, smoothstep(9.0, 19.0, far) * 0.9);
        // bordo della strada: un filo d'ombra dell'erba
        float rim = smoothstep(0.2, 0.55, road.r) * (1.0 - smoothstep(0.55, 0.95, road.r));
        diffuseColor.rgb = mix(lawn, soil, onRoad) * (1.0 - 0.2 * rim);
        // ombra di contatto del pupo: compare e si stringe mentre arriva
        float under = length(vPlace - uPupo - vec2(0.1, -0.12));
        diffuseColor.rgb *= mix(vec3(0.5, 0.42, 0.62), vec3(1.0), smoothstep(0.15, 2.1 - 0.85 * uShade, under) * uShade + 1.0 - uShade);
        float edge = 1.0 - smoothstep(14.5, 20.5, far + (vnoise(vPlace) - 0.5) * 3.0);
        diffuseColor.a = edge;`,
      );
  };
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  group.add(ground);

  /* ---------- erba ---------- */
  const portrait = Math.abs(paths.ciao.place.x) < 5;
  const grass = createGrass(
    lowPower ? 42000 : 90000,
    { x: portrait ? 10 : 17, z0: -20, z1: 11 },
    height,
    (x, z) => (clearing(x, z) ? 0 : 1 - smooth(0.12, 0.6, amountAt(x, z))),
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

  /* ---------- cespugli e fiori ---------- */
  const plants = new THREE.Group();
  group.add(plants);
  const bushes: Parameters<typeof instances>[2] = [];
  const bush = (x: number, z: number, size: number, tint: string[]) => {
    const n = 5;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.28 + rnd();
      const r = k ? size * 0.62 : 0;
      const s = size * (k ? 0.5 + rnd() * 0.24 : 0.8);
      bushes.push({
        p: [
          x + Math.cos(a) * r,
          height(x, z) + s * 0.62,
          z + Math.sin(a) * r * 0.8,
        ],
        r: [rnd() * 6, rnd() * 6, 0],
        s: [s, s * 0.92, s],
        c: tint[k % tint.length],
      });
    }
  };
  const green = ["#7fbf8b", "#93cf93", "#6db187"];
  const lilac = ["#c6b0f2", "#b79fe9", "#d8c7fa"];
  // accanto alle facciate, e qualcuno a chiudere la scena ai lati
  const beside: [Destination, number, number, number, string[]][] = [
    ["ciao", -2.7, 0.9, 0.62, green],
    ["ciao", 2.75, 0.6, 0.5, lilac],
    ["lavori", portrait ? -4.3 : -5.1, 0.7, 0.8, green],
    ["lavori", portrait ? 4.35 : 5.15, 0.5, 0.66, lilac],
    ["contatti", 2.75, 0.8, 0.66, green],
    ["contatti", -2.8, 0.5, 0.48, lilac],
  ];
  for (const [dest, x, z, size, tint] of beside) {
    // in verticale quelli interni finirebbero dietro al pupo, come due orecchie
    if (portrait && dest !== "lavori" && x * paths[dest].place.x < 0) continue;
    const p = portalToWorld(paths[dest].place, x, z);
    bush(p.x, p.z, size, tint);
  }
  if (!portrait)
    for (const [x, z, s] of [
      [-13.5, -4, 1.1],
      [13.6, -3.4, 1],
      [-6.2, -14.5, 1.2],
      [6.4, -15, 1.3],
    ])
      bush(x, z, s, green);
  plants.add(
    instances(
      new THREE.IcosahedronGeometry(1, 3),
      clay("#ffffff", 0.95),
      bushes,
    ),
  );

  const petals: Parameters<typeof instances>[2] = [];
  const hearts: Parameters<typeof instances>[2] = [];
  const tints = [CLR.white, CLR.pink, CLR.yellow, "#d9c8ff"];
  for (let i = 0; i < (lowPower ? 60 : 130); i++) {
    const x = (rnd() * 2 - 1) * (portrait ? 8 : 14);
    const z = -15 + rnd() * 23;
    if (amountAt(x, z) > 0.05 || clearing(x, z)) continue;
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
  for (const m of plants.children.slice(1)) m.castShadow = false;

  const pick = [0, 0, 0];
  let lastGap = 0;
  let gust = 9; // secondi dall'ultimo impatto
  let gustPower = 0;
  return {
    group,
    update({ time, gap, pupo, selected, dt, still }) {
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
      grass.uniforms.uTime.value = time;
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
