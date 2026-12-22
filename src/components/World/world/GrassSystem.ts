import * as THREE from "three";
import { CLR, random } from "./config";

/*
 * Erba: fili istanziati, un solo draw call. Il vento, il pupo che li piega e l'onda d'aria
 * del suo atterraggio stanno nel vertex shader.
 */

export interface GrassField {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    /** ombra del pupo, 0..1 */
    uShade: { value: number };
    /** quanto il pupo tocca l'erba, 0..1 */
    uTouch: { value: number };
    /** onda dell'atterraggio: raggio raggiunto e forza */
    uGust: { value: THREE.Vector2 };
    /** posizione del pupo nel mondo (x, z) */
    uPupo: { value: THREE.Vector2 };
    uWind: { value: number };
  };
}

/** Un filo: striscia a punta, 3 segmenti */
function bladeGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  const rows = 3;
  const pos: number[] = [];
  for (let i = 0; i < rows; i++) {
    const t = i / rows;
    const w = 0.5 * (1 - t * 0.75);
    pos.push(-w, t, 0, w, t, 0);
  }
  pos.push(0, 1, 0);
  const idx: number[] = [];
  for (let i = 0; i < rows - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  idx.push(rows * 2 - 2, rows * 2 - 1, rows * 2);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function createGrass(
  count: number,
  area: { x: number; z0: number; z1: number },
  height: (x: number, z: number) => number,
  /** quanto è libero il terreno: 0 strada, 1 prato */
  free: (x: number, z: number) => number,
): GrassField {
  const rnd = random(7);
  const place: number[] = [];
  const seed: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = (rnd() * 2 - 1) * area.x;
    const z = area.z0 + rnd() * (area.z1 - area.z0);
    const f = free(x, z);
    if (rnd() > f) continue;
    place.push(x, height(x, z), z);
    // giro, altezza (più bassa vicino alle strade), tono, piega
    seed.push(
      rnd() * 6.283,
      (0.55 + rnd() * 0.6) * (0.45 + 0.55 * f),
      rnd(),
      rnd(),
    );
  }
  const geometry = bladeGeometry();
  geometry.instanceCount = place.length / 3;
  geometry.setAttribute(
    "aPlace",
    new THREE.InstancedBufferAttribute(new Float32Array(place), 3),
  );
  geometry.setAttribute(
    "aSeed",
    new THREE.InstancedBufferAttribute(new Float32Array(seed), 4),
  );
  const uniforms = {
    uTime: { value: 0 },
    uShade: { value: 0 },
    uTouch: { value: 0 },
    uGust: { value: new THREE.Vector2() },
    uPupo: { value: new THREE.Vector2() },
    uWind: { value: 1 },
    uDeep: { value: new THREE.Color(CLR.grassDeep) },
    uMid: { value: new THREE.Color(CLR.grass) },
    uTip: { value: new THREE.Color(CLR.grassTip) },
    uFar: { value: new THREE.Color(CLR.grassFar) },
  };
  const material = new THREE.ShaderMaterial({
    name: "erba",
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aPlace;
      attribute vec4 aSeed;
      uniform float uTime, uShade, uTouch, uWind;
      uniform vec2 uPupo, uGust;
      varying float vT;
      varying vec3 vTone;
      void main() {
        float t = position.y;
        // distanza dal centro del prato (verso chi guarda conta meno)
        float far = length(vec2(aPlace.x, min(aPlace.z + 4.0, (aPlace.z + 4.0) * 0.7)));
        // verso il bordo del mondo l'erba si abbassa e sfuma
        float edge = 1.0 - smoothstep(14.0, 20.0, far);
        float h = 0.31 * aSeed.y * edge;
        float w = 0.042 * (0.7 + aSeed.w * 0.6) * step(0.01, h);
        vec2 dir = vec2(cos(aSeed.x), sin(aSeed.x));
        vec3 p = vec3(dir.x * position.x * w, t * h, dir.y * position.x * w);
        float gust = sin(uTime * 1.1 + aPlace.x * 0.45 + aPlace.z * 0.3)
          + 0.5 * sin(uTime * 2.3 + aPlace.x * 1.3 - aPlace.z * 0.9);
        vec2 bend = vec2(-dir.y, dir.x) * (aSeed.w - 0.5) * 0.9 + vec2(0.16, 0.06) * gust * uWind;
        // il pupo passa: i fili si aprono e si schiacciano
        vec2 away = aPlace.xz - uPupo;
        float r = length(away);
        float press = 1.0 - smoothstep(0.55, 1.45, r);
        press *= uTouch;
        bend += away / max(r, 0.05) * (press * 1.7 + uGust.y * 2.4 * exp(-pow((r - uGust.x) / 1.3, 2.0)));
        p.xz += bend * t * t * h;
        p.y *= 1.0 - 0.72 * press;
        vT = t;
        float sun = 1.0 - 0.42 * uShade * exp(-pow(length((aPlace.xz - uPupo) - vec2(0.45, -0.6)) / 1.15, 2.0) * 1.4);
        vTone = vec3(aSeed.z, sun, smoothstep(9.0, 19.0, far));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(aPlace + p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeep, uMid, uTip, uFar;
      varying float vT;
      varying vec3 vTone;
      void main() {
        vec3 c = mix(uDeep, uMid, smoothstep(0.0, 0.55, vT));
        c = mix(c, uTip, smoothstep(0.4, 1.0, vT) * (0.35 + 0.6 * vTone.x));
        c = mix(c, uFar, vTone.z * 0.85) * mix(vec3(0.62, 0.55, 0.85), vec3(1.0), vTone.y);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
