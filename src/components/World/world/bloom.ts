import * as THREE from "three";

/** Il prato che nasce: una macchia d'acquerello che si allarga dai piedi del pupo. Cancella
 *  quello che sta fuori, così sotto restano la pagina e i testi che se ne vanno. */
export function createBloom(renderer: THREE.WebGLRenderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAt: { value: new THREE.Vector2() },
      uSize: { value: new THREE.Vector2(1, 1) },
      uReach: { value: 0 },
    },
    vertexShader:
      "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform vec2 uAt;
      uniform vec2 uSize;
      uniform float uReach;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = p - i;
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = (vUv * uSize - uAt) / min(uSize.x, uSize.y);
        float edge = noise(p * 5.0) * 0.22 + noise(p * 17.0) * 0.07;
        float inside = smoothstep(0.0, 0.26, uReach - length(p) - edge);
        gl_FragColor = vec4(0.0, 0.0, 0.0, inside);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.SrcAlphaFactor,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(plane);
  const camera = new THREE.Camera();
  return {
    draw(k: number, x: number, y: number, w: number, h: number) {
      const { uAt, uSize, uReach } = material.uniforms;
      uAt.value.set(x, h - y);
      uSize.value.set(w, h);
      const side = Math.min(w, h);
      const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) / side;
      uReach.value = k * (far + 0.6);
      renderer.render(scene, camera);
    },
    dispose() {
      plane.geometry.dispose();
      material.dispose();
    },
  };
}
