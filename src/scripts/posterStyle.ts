import type * as THREE from "three";
import { BRUSH_GLSL } from "../components/World/world/contact/PaintedSea";
import { SEA, SHORE_GLSL } from "../components/World/world/Landscape";

/*
 * Prova: il prato come un'illustrazione ad aerografo degli anni '70, sul genere del poster
 * Olivetti di Margherita. Sfumature lisce, verdi profondi e ocra, colline viola, nuvole color
 * sabbia, un filo di luce sui contorni e sponde rosso mattone. Non è una copia del poster.
 * Lo usa paintedMeadow.ts con /test-poster.
 */

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

const PALETTE = /* glsl */ `
  const vec3 P_DEEP = vec3(0.09, 0.25, 0.15);
  const vec3 P_GREEN = vec3(0.29, 0.46, 0.17);
  const vec3 P_OLIVE = vec3(0.53, 0.62, 0.22);
  const vec3 P_OCHRE = vec3(0.87, 0.62, 0.2);
  const vec3 P_BRICK = vec3(0.6, 0.23, 0.14);
  const vec3 P_GLOW = vec3(1.0, 0.93, 0.7);
  const vec3 P_RIVER = vec3(0.62, 0.7, 0.9);
  const vec3 P_BLUE = vec3(0.38, 0.51, 0.74);
  const vec3 P_PLUM = vec3(0.45, 0.31, 0.53);
  const vec3 P_TEAL = vec3(0.23, 0.44, 0.5);
  const vec3 P_TAN = vec3(0.7, 0.52, 0.37);
  // pennellate sottili, quasi invisibili, e la grana della stampa
  vec3 print(vec3 c, vec2 q) {
    c *= 0.982 + 0.036 * noise(vec2(q.x * 3.0 + q.y * 0.6, q.y * 26.0));
    return c + (hash(gl_FragCoord.xy) - 0.5) * 0.022;
  }`;

/** Riva e mare, uguali sul terreno e nello sfondo */
export const POSTER_SHORE = /* glsl */ `
  ${PALETTE}
  uniform float uTime;
  vec3 posterShore(vec2 g) {
    float k = coast(g);
    float w = k - 0.42 - 0.3 * sin(uTime * 0.486 + 0.7 * sin(g.y * 0.21));
    vec3 sand = mix(P_OCHRE, P_GLOW, 0.3 + 0.5 * smoothstep(-5.0, -0.5, k));
    vec3 sea = mix(P_RIVER, P_BLUE, smoothstep(0.5, 22.0, w));
    sea = mix(sea, P_RIVER * 1.1, 0.35 * smoothstep(0.6, 0.8, noise(vec2(g.y * 0.12, k * 0.9 + uTime * 0.2))));
    vec3 c = mix(sand, sea, smoothstep(-0.05, 0.05, w));
    c = mix(c, P_BRICK, smoothstep(-0.7, -0.45, w) * smoothstep(-0.05, -0.15, w) * 0.8);
    return mix(c, P_GLOW, smoothstep(0.14, 0.05, abs(w - 0.05)));
  }`;

/** Prato: verde scuro davanti, oliva in mezzo, campi ocra in fondo; strade con la sponda */
export const POSTER_GROUND = /* glsl */ `
  if (coast(vP.xz) > 0.0 && vP.y < ${SEA.toFixed(2)}) discard;
  vec4 road = texture2D(uMask, vec2(vP.x / 44.0 + 0.5, (vP.z + 6.0) / 44.0 + 0.5));
  float roll = 2.4 * sin(vP.x * 0.21 + 0.6) + 1.1 * sin(vP.x * 0.47 + vP.z * 0.1);
  float depth = -vP.z + roll;
  vec3 lawn = mix(mix(P_DEEP, P_GREEN, 0.3), P_GREEN * 1.05, smoothstep(-10.0, -1.5, depth));
  lawn = mix(lawn, P_OLIVE, smoothstep(-3.5, 6.0, depth));
  // dossi morbidi, come schiariti ad aerografo
  float swell = sin(vP.x * 0.5 - vP.z * 0.32 + 1.4 * sin(vP.z * 0.35));
  lawn = mix(lawn, lawn * vec3(1.35, 1.25, 1.0), 0.6 * smoothstep(0.1, 1.0, swell));
  lawn = mix(lawn, P_DEEP, 0.3 * smoothstep(-0.2, -1.0, swell));
  // campi in fondo: ognuno sfuma dentro di sé e finisce con un bordo netto
  float field = fract((depth - 13.0) / 9.0);
  float turn = mod(floor((depth - 13.0) / 9.0), 2.0);
  vec3 far = mix(turn < 0.5 ? P_OCHRE : P_OLIVE, turn < 0.5 ? P_BRICK : P_GREEN, 0.4 * field);
  far = mix(far, P_GLOW, 0.5 * smoothstep(0.94, 0.99, field));
  lawn = mix(lawn, far, smoothstep(12.9, 13.1, depth));
  int which = int(floor(road.g * 2.0 + 0.5));
  vec3 soil = which == 0 ? vec3(0.88, 0.5, 0.34) : which == 1 ? P_RIVER : P_OCHRE * 1.08;
  soil = mix(soil, P_GLOW, 0.35 * smoothstep(0.6, 1.0, road.r));
  float on = road.r + 0.06 * (noise(vP.xz * 1.4) - 0.5);
  lawn = mix(lawn, P_DEEP, 0.45 * smoothstep(0.02, 0.2, on));
  lawn = mix(lawn, P_BRICK, smoothstep(0.2, 0.24, on));
  lawn = mix(lawn, P_GLOW, smoothstep(0.36, 0.38, on) * smoothstep(0.46, 0.43, on) * 0.9);
  lawn = mix(lawn, soil, smoothstep(0.5, 0.54, on));
  lawn = mix(lawn, P_BRICK, smoothstep(0.3, 0.36, road.a));
  lawn = mix(lawn, P_RIVER, smoothstep(0.5, 0.56, road.a));
  float sandy = smoothstep(-5.9, -5.6, coast(vP.xz) + 0.8 * sin(vP.z * 0.5));
  diffuseColor.rgb = mix(lawn, posterShore(vP.xz), sandy);
  float under = length((vP.xz - vec2(0.25, 0.0)) * vec2(0.85, 1.2));
  diffuseColor.rgb = mix(diffuseColor.rgb, P_DEEP * 0.8, 0.85 * smoothstep(1.5, 0.4, under));`;

/** Monti: verdi vicino, viola in mezzo, ottanio lontano, con un filo di luce sul crinale */
export const POSTER_RIDGE = /* glsl */ `
  float far = length(vP.xz);
  float az = atan(vP.x, -vP.z);
  if (az > 0.02 || (az > -0.16 && vP.y < far * 0.035)) discard;
  float up = clamp(vP.y / (far * 0.19), 0.0, 1.0);
  vec3 low = far < 50.0 ? P_OLIVE : far < 76.0 ? vec3(0.8, 0.6, 0.62) : far < 110.0 ? vec3(0.74, 0.66, 0.8) : vec3(0.72, 0.8, 0.8);
  vec3 top = far < 50.0 ? P_GREEN * 0.8 : far < 76.0 ? P_PLUM : far < 110.0 ? vec3(0.38, 0.36, 0.62) : P_TEAL;
  diffuseColor.rgb = mix(low, top, smoothstep(0.05, 0.75, up));
  // un colle arato: solchi curvi color terracotta
  if (far > 50.0 && far < 76.0) {
    float plot = smoothstep(0.02, 0.0, abs(az + 0.44 + 0.3 * up) - 0.075);
    float furrow = 0.5 + 0.5 * sin((az + 0.35 * up) * 210.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(P_BRICK, vec3(0.93, 0.62, 0.4), furrow), 0.85 * plot);
  }`;

/** Cielo, sole, nuvole e mare */
export const posterSky = (portrait: boolean) => /* glsl */ `
  uniform float uGrain;
  varying vec3 vPos;
  ${SHORE_GLSL}
  ${BRUSH_GLSL}
  ${POSTER_SHORE}
  const vec2 SUN = vec2(${portrait ? "0.13, 0.075" : "0.235, 0.075"});

  // una nuvola a cavolfiore: sbuffi dal più alto al più basso, base piatta e strisce sotto
  vec4 puff(vec4 under, vec2 p, vec3 at, float px) {
    vec2 d = p - at.xy;
    float r = at.z * (1.0 + 0.075 * abs(sin(atan(d.y, d.x) * 4.5 + at.x * 9.0)));
    float in_ = smoothstep(r, r - px, length(d)) * smoothstep(0.0, px, p.y);
    float light = clamp(0.5 + (d.y * 0.6 - d.x * 0.45) / r * 0.62, 0.0, 1.0);
    vec3 c = mix(P_TAN, vec3(0.97, 0.88, 0.72), light);
    c = mix(c, vec3(0.62, 0.42, 0.32), 0.45 * smoothstep(0.25, 0.0, p.y));
    c = mix(c, P_GLOW, 0.6 * smoothstep(r * 0.86, r * 0.97, length(d)) * light);
    return vec4(mix(under.rgb, c, in_), max(under.a, in_));
  }
  vec3 cloud(vec3 sky, vec2 s, vec2 at, float size) {
    vec2 p = (s - at) / size;
    if (abs(p.x) > 1.5 || p.y > 0.95 || p.y < -0.3) return sky;
    float px = 0.0014 / size;
    float wisp = smoothstep(1.0, 0.9, length(p / vec2(1.25, 0.05)));
    wisp = max(wisp, smoothstep(1.0, 0.85, length((p + vec2(0.35, 0.13)) / vec2(0.7, 0.025))));
    wisp = max(wisp, smoothstep(1.0, 0.85, length((p - vec2(0.5, -0.2)) / vec2(0.45, 0.02))));
    vec4 c = vec4(mix(sky, vec3(0.8, 0.6, 0.45), wisp), 0.0);
    c = puff(c, p, vec3(0.02, 0.56, 0.21), px);
    c = puff(c, p, vec3(-0.2, 0.42, 0.2), px);
    c = puff(c, p, vec3(0.24, 0.4, 0.2), px);
    c = puff(c, p, vec3(0.0, 0.32, 0.22), px);
    c = puff(c, p, vec3(-0.44, 0.24, 0.18), px);
    c = puff(c, p, vec3(0.46, 0.22, 0.19), px);
    c = puff(c, p, vec3(-0.2, 0.16, 0.2), px);
    c = puff(c, p, vec3(0.22, 0.15, 0.21), px);
    c = puff(c, p, vec3(-0.68, 0.08, 0.14), px);
    c = puff(c, p, vec3(0.7, 0.07, 0.14), px);
    c = puff(c, p, vec3(-0.44, 0.04, 0.14), px);
    c = puff(c, p, vec3(0.48, 0.03, 0.14), px);
    c = puff(c, p, vec3(0.02, 0.02, 0.16), px);
    return c.rgb;
  }
  vec3 sun(vec3 c, vec2 d) {
    float r = length(d);
    c = mix(c, vec3(0.97, 0.8, 0.36), smoothstep(0.0365, 0.0355, r));
    vec3 disc = mix(vec3(0.95, 0.5, 0.2), vec3(0.83, 0.25, 0.12), smoothstep(-0.03, 0.03, d.x - d.y));
    return mix(c, disc, smoothstep(0.0285, 0.0275, r));
  }
  void main() {
    vec3 ray = normalize(vPos - cameraPosition);
    vec2 s = vec2(atan(ray.x, -ray.z), ray.y);
    float h = max(s.y, 0.0);
    vec3 c = mix(vec3(0.95, 0.85, 0.68), vec3(0.6, 0.76, 0.76), smoothstep(0.0, 0.09, h));
    c = mix(c, vec3(0.2, 0.43, 0.56), smoothstep(0.06, 0.24, h));
    c = sun(c, s - SUN);
    float drift = 0.004 * sin(uTime * 0.05);
    c = cloud(c, s, vec2(-0.25 + drift, 0.142), 0.045);
    c = cloud(c, s, vec2(${portrait ? "-0.07, 0.128" : "-0.02, 0.092"}) + vec2(drift, 0.0), ${portrait ? "0.08" : "0.1"});
    c = cloud(c, s, SUN + vec2(0.035 - drift, -0.035), 0.05);
    c = cloud(c, s, vec2(0.43 - drift, 0.1), 0.075);
    c = cloud(c, s, vec2(0.105 + drift, 0.045), 0.03);
    if (ray.y < 0.0) {
      vec2 g = cameraPosition.xz + ray.xz * ((cameraPosition.y - ${SEA.toFixed(2)}) / -ray.y);
      c = mix(P_BLUE * 0.92, posterShore(g), smoothstep(0.0, 0.06, -ray.y));
      // il sole si specchia, a strisce
      vec2 m = vec2(s.x - SUN.x + 0.0016 * sin(s.y * 900.0 + uTime), (-s.y - 0.045) * 1.25);
      c = mix(c, sun(c, m), 0.85 * step(-0.55, sin(s.y * 1500.0)));
      c = mix(c, P_GLOW, 0.8 * smoothstep(0.0022, 0.0, -ray.y));
    }
    gl_FragColor = vec4(print(c, s * 40.0), 1.0);
  }`;

export const POSTER_GRASS = /* glsl */ `
  varying float vT;
  varying vec3 vTone;
  ${BRUSH_GLSL}
  ${PALETTE}
  void main() {
    vec3 c = mix(P_DEEP, P_GREEN, smoothstep(0.0, 0.5, vT));
    c = mix(c, vTone.x > 0.75 ? P_OCHRE : P_OLIVE * 1.15, smoothstep(0.45, 1.0, vT));
    gl_FragColor = vec4(c, 1.0);
  }`;

/** Dentro alle porte: lo stesso cielo sfumato, tinto del colore della stanza */
export const POSTER_DOOR = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vAt;
  ${BRUSH_GLSL}
  ${PALETTE}
  void main() {
    vec3 room = pow(uColor, vec3(0.4545));
    vec3 c = mix(P_GLOW, room * room * vec3(0.62, 0.78, 0.84), smoothstep(0.2, 4.6, vAt.y));
    gl_FragColor = vec4(print(c, vAt), 1.0);
  }`;

/** Il materiale: colore pieno, sfumato ad aerografo dalla luce all'ombra */
export function posterBase(s: Shader, custom: boolean) {
  s.vertexShader = s.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vP;")
    .replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvP = position;",
    );
  s.fragmentShader = s.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>\nvarying vec3 vP;\n${BRUSH_GLSL}${custom ? "" : PALETTE}`,
    )
    .replace(
      "#include <shadowmap_pars_fragment>",
      "#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>",
    )
    .replace(
      "#include <opaque_fragment>",
      /* glsl */ `
      vec3 c = diffuseColor.rgb;
      float fall = smoothstep(0.1, 0.9, 1.0 - getShadowMask());
      ${
        custom
          ? "c = mix(c, c * vec3(0.4, 0.52, 0.5), 0.8 * fall);"
          : /* glsl */ `
      // i pastelli del prato diventano colori da stampa: più saturi e più profondi
      c = max(mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.4), 0.0);
      c = pow(c, vec3(1.45)) * vec3(1.04, 0.98, 0.86);
      float lit = 0.5 + 0.5 * dot(normal, normalize(vec3(-0.5, 0.75, 0.45)));
      c = mix(c * c * vec3(0.5, 0.6, 0.62), c, smoothstep(0.2, 0.68, lit));
      c = mix(c, mix(c, P_GLOW, 0.55), smoothstep(0.72, 1.0, lit));
      c = mix(c, c * vec3(0.4, 0.5, 0.55), 0.75 * fall);
      float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      c = mix(c, P_GLOW, 0.6 * smoothstep(0.72, 0.86, rim) * (1.0 - 0.7 * fall));`
      }
      gl_FragColor = vec4(print(c, vP.xz + vP.y), 1.0);`,
    )
    .replace("#include <tonemapping_fragment>", "")
    .replace("#include <colorspace_fragment>", "");
}
