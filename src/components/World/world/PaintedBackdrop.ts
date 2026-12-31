import * as THREE from "three";
import { layoutFor, smooth } from "./config";
import { BRUSH_GLSL, createPaintedSea } from "./contact/PaintedSea";
import type { Environment } from "./EnvironmentManager";

const BINS = 256;
const FROM = -116;
const TO = 15;
const RIDGES = [45, 68, 99, 138];
const EDGES = [0, 53, 78, 110, 999];
const ROOM_SUN = [0.1, 0.12, 0.085];

/** Cambia un pezzo di uno shader; se non c'è più si vede subito */
export const swap = (code: string, from: string, to: string) => {
  if (!code.includes(from)) throw new Error(`Shader dipinto: manca «${from}»`);
  return code.replace(from, () => to);
};

function skyline(mountains: THREE.BufferGeometry) {
  const data = new Float32Array(BINS * RIDGES.length);
  const pos = mountains.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const far = Math.hypot(x, z);
    const row = EDGES.findIndex((e) => far < e) - 1;
    const deg = THREE.MathUtils.radToDeg(Math.atan2(x, -z));
    const at = Math.round(((deg - FROM) / (TO - FROM)) * (BINS - 1));
    if (at < 0 || at >= BINS) continue;
    for (let k = Math.max(0, at - 1); k <= Math.min(BINS - 1, at + 1); k++)
      data[row * BINS + k] = Math.max(data[row * BINS + k], pos.getY(i));
  }
  const soft = data.map((_, i) => {
    const row = Math.floor(i / BINS) * BINS;
    let sum = 0;
    for (let k = -3; k <= 3; k++)
      sum += data[row + THREE.MathUtils.clamp((i % BINS) + k, 0, BINS - 1)];
    return sum / 7;
  });
  const texture = new THREE.DataTexture(
    soft,
    BINS,
    RIDGES.length,
    THREE.RedFormat,
    THREE.FloatType,
  );
  texture.needsUpdate = true;
  return texture;
}

const MOUNTAINS = /* glsl */ `
  uniform sampler2D uRidge;
  uniform vec3 uSun;
  #define SUN uSun.xy
  #define SUN_R uSun.z
  float crest(int row, float az) {
    float u = clamp((degrees(az) - ${FROM}.0) / ${TO - FROM}.0, 0.0, 1.0) * ${BINS - 1}.0;
    int i = int(u);
    float a = texelFetch(uRidge, ivec2(i, row), 0).r;
    float b = texelFetch(uRidge, ivec2(min(i + 1, ${BINS - 1}), row), 0).r;
    return mix(a, b, u - float(i));
  }
  vec3 ridge(vec3 under, vec3 ray, int row, float r, vec3 top, vec3 mid) {
    float a = dot(ray.xz, ray.xz);
    float b = dot(uEye.xz, ray.xz);
    float t = (-b + sqrt(max(b * b - a * (dot(uEye.xz, uEye.xz) - r * r), 0.0))) / a;
    vec3 p = uEye + ray * t;
    float az = atan(p.x, -p.z);
    float h = crest(row, az);
    float melt = r * mix(0.006, 0.024, smoothstep(0.35, 0.65, noise(vec2(az * 9.0 + float(row) * 5.0, p.y / r * 9.0))));
    float on = smoothstep(melt, -melt, p.y - h) * smoothstep(0.035, 0.075, h / r)
      * smoothstep(-0.045, 0.01, p.y / r);
    float up = clamp(p.y / (r * 0.2), 0.0, 1.0);
    vec3 c = mix(CREAM, mid, smoothstep(0.02, 0.4, up));
    c = mix(c, top, 0.85 * smoothstep(0.3, 0.85, up));
    return mix(under, c, on);
  }`;

const PAINT_MOUNTAINS = /* glsl */ `
  const vec3 ROSE = vec3(0.99, 0.79, 0.78);
  c = ridge(c, ray, 3, ${RIDGES[3]}.0, ROSE, PEACH);
  c = ridge(c, ray, 2, ${RIDGES[2]}.0, BLUE, LILAC);
  c = ridge(c, ray, 1, ${RIDGES[1]}.0, mix(BLUE, LEAF, 0.6), LILAC);
  c = ridge(c, ray, 0, ${RIDGES[0]}.0, vec3(0.68, 0.79, 0.74), vec3(0.8, 0.87, 0.8));`;

export function paintBackdrop(env: Environment, aspect: number) {
  const { portrait, portals } = layoutFor(aspect);
  const sea = createPaintedSea(
    { ...portals.contatti, x: 0, z: 0, rot: 0 },
    portrait,
    {
      x: 1e4,
      z: 0,
      yaw: 0,
    },
  );
  let ridge: THREE.DataTexture | null = null;
  env.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.Material;
    if (material.name === "mare" || material.name === "nuvole")
      o.visible = false;
    else if (material.name === "terreno") meltShore(o, material);
    else if (material instanceof THREE.MeshStandardMaterial) {
      o.geometry.computeBoundingSphere();
      if ((o.geometry.boundingSphere?.radius ?? 0) < 60) return;
      ridge = skyline(o.geometry);
      o.visible = false;
    }
  });

  const base = portrait ? [0.125, 0.085, 0.05] : [0.235, 0.088, 0.05];
  const sun = new THREE.Vector3(...base);
  const { mesh } = sea;
  const material = mesh.material;
  Object.assign(material.uniforms, {
    uRidge: { value: ridge },
    uSun: { value: sun },
  });
  let code = material.fragmentShader;
  code = swap(code, "const vec2 SUN = vec2(0.1, 0.12);", MOUNTAINS);
  code = swap(code, "m * mix(0.38, 0.8,", "0.0 * m * mix(0.38, 0.8,");
  code = swap(code, "const float SUN_R = 0.085;", "");
  code = swap(
    code,
    "vec3 c = paintSky(",
    `if (s.y > 0.36) discard;
    if (ray.y < -0.05) {
      vec2 under = uEye.xz + ray.xz * (uEye.y / -ray.y);
      if (coast(under) < -9.0 && distance(under, uEye.xz) < 40.0) {
        gl_FragColor = vec4(CREAM, 1.0);
        return;
      }
    }
    vec3 c = paintSky(`,
  );
  code = swap(
    code,
    "gl_FragColor = vec4(grain(c, uGrain), 1.0);",
    `${PAINT_MOUNTAINS}
    gl_FragColor = vec4(grain(c, uGrain), 1.0 - smoothstep(0.17, 0.36, s.y));`,
  );
  material.fragmentShader = code;
  material.transparent = true;
  mesh.geometry.dispose();
  mesh.geometry = new THREE.SphereGeometry(300, 24, 16);

  const paint = mesh.onBeforeRender;
  const ahead = new THREE.Vector3();
  const { rot } = portals.contatti;
  mesh.onBeforeRender = (...args) => {
    paint.apply(mesh, args);
    args[2].getWorldDirection(ahead);
    const t = smooth(0, 1, Math.atan2(ahead.x, -ahead.z) / -rot);
    sun.set(
      THREE.MathUtils.lerp(base[0], ROOM_SUN[0] - rot, t),
      THREE.MathUtils.lerp(base[1], ROOM_SUN[1], t),
      THREE.MathUtils.lerp(base[2], ROOM_SUN[2], t),
    );
  };
  env.group.add(mesh);

  const { update, dispose } = env;
  env.update = (state) => {
    update(state);
    sea.update(state.still ? 0 : state.time, 0);
  };
  env.dispose = () => {
    dispose();
    ridge?.dispose();
  };
}

export const MEADOW_GLSL = /* glsl */ `
  vec3 meadow(vec2 p) {
    float broad = wash(p * vec2(0.13, 0.2) + 3.0);
    float dab = wash(p * vec2(0.34, 0.62) + 20.0);
    vec3 c = mix(vec3(0.63, 0.86, 0.66), vec3(0.9, 0.93, 0.68), smoothstep(0.36, 0.62, broad));
    c = mix(c, vec3(0.42, 0.72, 0.65), 0.6 * smoothstep(0.52, 0.72, dab));
    c = mix(c, c * vec3(0.78, 0.9, 0.86), 0.7 * smoothstep(0.022, 0.0, abs(broad - 0.52)));
    return mix(c, LILAC, 0.5 * smoothstep(0.5, 0.75, wash(p * 0.11 + 41.0)));
  }`;

const FIELDS = /* glsl */ `
  ${BRUSH_GLSL}
  ${MEADOW_GLSL}
  vec3 dusty(vec3 c) { return grain(c, 1.5); }
  vec3 fields(vec3 near, vec2 p, float far, vec3 n) {
    vec3 calm = mix(vec3(0.7, 0.89, 0.69), vec3(0.79, 0.92, 0.7), wash(p * 0.07 + 8.0));
    vec3 c = mix(near, calm, 0.88 * smoothstep(11.0, 17.0, far));
    float side = dot(n, normalize(vec3(-0.6, 0.35, 0.6)));
    c = mix(c, CREAM, 0.22 * smoothstep(0.4, 0.75, side));
    c = mix(c, mix(LEAF, BLUE, 0.35), 0.2 * smoothstep(0.32, 0.0, side));
    c = mix(c, CREAM, 0.5 * smoothstep(24.0, 52.0, far));
    return grain(c, 1.5);
  }`;

function meltShore(ground: THREE.Mesh, material: THREE.Material) {
  const before = material.onBeforeCompile;
  material.transparent = true;
  ground.renderOrder = -5;
  material.customProgramCacheKey = () => "terreno-dipinto";
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vUp;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvUp = normal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `varying vec3 vUp;\n${FIELDS}\nvoid main() {`)
      .replace(
        "vec3 field = uFar",
        "vec3 dabs = meadow(vPlace);\n        lawn = mix(lawn, pow(dabs, vec3(2.2)), 0.75);\n        vec3 field = uFar",
      )
      .replace(
        "vec3 lawn = mix(uGrassA",
        `if (onRoad > 0.0) {
          float wet = wash(vPlace * 1.1 + 9.0);
          soil = mix(soil, soil * vec3(0.94, 0.72, 0.78), 0.6 * smoothstep(0.5, 0.68, wet));
          soil = mix(soil, vec3(0.99, 0.94, 0.86), 0.55 * smoothstep(0.46, 0.28, wet));
        }
        vec3 lawn = mix(uGrassA`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
      float away = smoothstep(10.0, 16.5, far);
      if (away > 0.0)
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fields(dabs, vPlace, far, normalize(vUp)), away);
      gl_FragColor.rgb = mix(dusty(gl_FragColor.rgb), gl_FragColor.rgb, away);
      gl_FragColor.a = smoothstep(-2.6, -5.2, coast(vPlace) + (vnoise(vPlace * 0.9) - 0.5) * 1.4);
      if (gl_FragColor.a < 0.01) discard;`,
      );
  };
}
