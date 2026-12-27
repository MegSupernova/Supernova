import * as THREE from "three";

/*
 * La stella cadente nel quadro della Via Lattea: un velo trasparente davanti alla tela, grande
 * quanto lei, così la scia non esce dalla cornice. Attraversa il cielo di traverso al nastro.
 */
const LASTS = 1.15; // secondi

export function createShootingStar(w: number, h: number) {
  const uniforms = {
    uT: { value: -1 },
    uSize: { value: new THREE.Vector2(w, h) },
  };
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT;
        uniform vec2 uSize;
        varying vec2 vUv;
        void main() {
          if (uT < 0.0) discard;
          vec2 p = vUv * uSize;
          vec2 a = vec2(0.02, 0.97) * uSize;
          vec2 b = vec2(0.9, 0.2) * uSize;
          vec2 dir = normalize(b - a);
          vec2 d = p - mix(a, b, uT);
          float behind = -dot(d, dir) / uSize.x; // quanto sta dietro alla testa
          float off = abs(dot(d, vec2(-dir.y, dir.x))) / uSize.x;
          float len = 0.36 * smoothstep(0.0, 0.3, uT);
          float k = clamp(1.0 - behind / max(len, 0.001), 0.0, 1.0) * step(0.0, behind);
          float tail = k * k * smoothstep(0.004 + 0.008 * k, 0.0, off);
          float r = length(d) / uSize.x;
          float head = smoothstep(0.016, 0.004, r) + 0.5 * smoothstep(0.06, 0.0, r);
          float life = smoothstep(0.0, 0.12, uT) * smoothstep(1.0, 0.72, uT);
          float alpha = clamp(tail + head, 0.0, 1.0) * life;
          gl_FragColor = vec4(mix(vec3(0.75, 0.93, 1.0), vec3(1.0, 0.99, 0.93), k), alpha);
        }`,
    }),
  );
  veil.renderOrder = 2;
  let from = -1e9;
  return {
    veil,
    /** Parte; se una sta già passando, si lascia finire */
    go() {
      if (performance.now() - from > LASTS * 1000) from = performance.now();
    },
    update() {
      const t = (performance.now() - from) / 1000 / LASTS;
      uniforms.uT.value = t < 1 ? t : -1;
    },
  };
}
