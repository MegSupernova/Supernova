import * as THREE from "three";
import { BRUSH_GLSL } from "../contact/PaintedSea";

type OnUpdate = (
  fn: (time: number, near: number, still: boolean) => void,
) => void;

const PAT = 900;

/** Si abbassa sotto alla mano e, quando la mano se ne va, torna su con un rimbalzo morbido */
export function createPet(body: THREE.Mesh, onUpdate: OnUpdate) {
  let held = false;
  let until = 0;
  let last = 0;
  let k = 0;
  let speed = 0;
  onUpdate((_, __, still) => {
    const now = performance.now();
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    const goal = !still && (held || now < until) ? 1 : 0;
    if (still) {
      k = 0;
      speed = 0;
    } else {
      speed += (130 * (goal - k) - 13 * speed) * dt;
      k += speed * dt;
    }
    body.scale.set(1 + 0.06 * k, 1 - 0.15 * k, 1 + 0.06 * k);
    body.rotation.z = 0.045 * k * Math.sin(now * 0.006);
  });
  return {
    body,
    on() {
      held = true;
      until = performance.now() + PAT;
    },
    off() {
      held = false;
    },
  };
}

/** La luce è dipinta, non una luce vera: una in più farebbe ricompilare gli shader del pupo */
export function createLight(r: number, onUpdate: OnUpdate) {
  const glow = { value: 0 };
  let lit = false;
  let last = 0;
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 9, r * 9),
    new THREE.ShaderMaterial({
      uniforms: { uGlow: glow },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGlow;
        varying vec2 vAt;
        ${BRUSH_GLSL}
        void main() {
          float d = length(vAt) + 0.16 * (wash(vAt * 3.0 + 8.0) - 0.5);
          float a = pow(smoothstep(1.0, 0.1, d), 1.6);
          gl_FragColor = vec4(grain(vec3(1.0, 0.86, 0.5), 1.0), 0.75 * a * uGlow);
        }`,
    }),
  );
  halo.visible = false;
  onUpdate((_, __, still) => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const goal = lit ? 1 : 0;
    glow.value = still
      ? goal
      : THREE.MathUtils.damp(glow.value, goal, lit ? 9 : 5, dt);
    if (Math.abs(glow.value - goal) < 0.004) glow.value = goal;
    halo.visible = glow.value > 0;
  });
  return {
    glow,
    halo,
    on() {
      lit = true;
    },
    off() {
      lit = false;
    },
  };
}
