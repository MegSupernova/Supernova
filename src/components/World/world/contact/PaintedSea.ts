import * as THREE from "three";
import { type PortalPlace, smooth } from "../config";
import { SEA, SHORE_GLSL, shoreShift } from "../Landscape";

/*
 * Il mare dipinto di Contatti: cielo, acqua e riva in un'unica stesura, come un acquerello
 * a pigmento soffuso (colori che si sciolgono, bordi sfocati, grana fine). Niente pareti né
 * pavimento: per ogni pixel si segue lo sguardo fino al cielo o al piano y = 0, quindi
 * l'orizzonte sta all'altezza degli occhi e dalla porta prosegue quello del prato.
 *
 * La costa è la stessa del prato (SHORE_GLSL), nello stesso posto e con le onde allo stesso
 * passo: guardando dalla porta la riva vera continua in quella dipinta. I colori sono già
 * quelli dello schermo (niente luci né tone mapping): si mescolano come pigmenti.
 */

/** Colori della tavolozza, in ordine d'uso */
const PAINT = {
  cream: "#fffaea",
  blush: "#fde3e0",
  peach: "#fbcaa6",
  coral: "#f58f72",
  honey: "#f9cf8b",
  lilac: "#cfcffa",
  blue: "#7fa8ee",
  deep: "#6d97e2",
  leaf: "#8fb6cc",
} as const;

const glsl = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(4));
  return `vec3(${c.join(", ")})`;
};

const COLORS = Object.entries(PAINT)
  .map(([name, hex]) => `const vec3 ${name.toUpperCase()} = ${glsl(hex)};`)
  .join("\n");

/** Colori e pennelli, gli stessi per tutto quello che sta nel dipinto */
export const BRUSH_GLSL = /* glsl */ `
      ${COLORS}
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float wash(vec2 p) {
        return noise(p) * 0.62 + noise(p * 2.03 + 11.7) * 0.27 + noise(p * 4.1 + 5.3) * 0.11;
      }
      // grana: più fitta dove c'è più pigmento
      vec3 grain(vec3 c, float size) {
        vec2 cell = floor(gl_FragCoord.xy / size);
        float dust = hash(cell) + hash(cell + 71.3) - 1.0;
        float pigment = 1.0 - min(c.r, min(c.g, c.b));
        return c + dust * (0.018 + 0.13 * pigment);
      }
`;

export function createPaintedSea(
  place: PortalPlace,
  portrait: boolean,
  /** la sdraio: la sua ombra è dipinta sulla sabbia */
  bed: { x: number; z: number; yaw: number },
) {
  const uniforms = {
    uTime: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uPupo: { value: new THREE.Vector3() },
    uGrain: { value: 1 },
    uBed: {
      value: new THREE.Vector4(
        bed.x,
        bed.z,
        Math.cos(bed.yaw),
        Math.sin(bed.yaw),
      ),
    },
    uShore: { value: shoreShift(portrait) },
    /** la porta nel mondo: posizione, coseno e seno della rotazione */
    uPlace: {
      value: new THREE.Vector4(
        place.x,
        place.z,
        Math.cos(place.rot),
        Math.sin(place.rot),
      ),
    },
    /** quota dell'acqua: da fuori quella vera, da dentro il piano su cui sta il pupo */
    uSea: { value: SEA },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uGrain, uSea;
      uniform vec4 uPlace, uBed;
      uniform vec3 uEye, uPupo;
      varying vec3 vPos;
      ${SHORE_GLSL}

      ${BRUSH_GLSL}
      float blot(vec2 p, vec2 c, vec2 r) {
        vec2 d = (p - c) / r;
        return exp(-dot(d, d));
      }

      // il sole è un tondo di corallo poco sopra l'orizzonte
      const vec2 SUN = vec2(0.1, 0.12);
      const float SUN_R = 0.085;

      vec3 paintSky(vec2 s) {
        vec2 bend = s + 0.05 * (vec2(noise(s * 7.0), noise(s * 7.0 + 9.0)) - 0.5);
        vec3 c = mix(PEACH, BLUSH, smoothstep(-0.02, 0.12, s.y));
        c = mix(c, CREAM, smoothstep(0.05, 0.3, s.y));
        // velature lilla, larghe, che si spostano appena
        float veil = wash(vec2(s.x * 1.7 - uTime * 0.006, s.y * 5.0 + 2.0));
        c = mix(c, LILAC, 0.6 * smoothstep(0.46, 0.72, veil) * smoothstep(0.52, 0.12, s.y));
        // sole: alone di pesca e miele, poi il disco, tondo, con l'orlo che si scioglie
        c = mix(c, PEACH, 0.75 * blot(bend, SUN, vec2(0.23, 0.2)));
        c = mix(c, HONEY, 0.7 * blot(bend, SUN, vec2(0.135)));
        float disc = length(mix(s, bend, 0.18) - SUN) / SUN_R;
        c = mix(c, CORAL, 0.92 * smoothstep(1.22, 0.62, disc));
        // promontori: netti sul crinale, sciolti verso il basso, come le foglie
        float far = 0.085 * blot(vec2(s.x, 0.0), vec2(-0.62, 0.0), vec2(0.3, 1.0))
                  + 0.05 * blot(vec2(s.x, 0.0), vec2(-0.2, 0.0), vec2(0.17, 1.0))
                  + 0.075 * blot(vec2(s.x, 0.0), vec2(0.86, 0.0), vec2(0.26, 1.0));
        float m = smoothstep(0.012, -0.012, bend.y - far) * smoothstep(0.004, 0.03, far);
        c = mix(c, mix(LEAF, BLUE, smoothstep(0.05, 0.0, s.y)), m * mix(0.38, 0.8, smoothstep(0.0, 0.07, s.y)));
        return c;
      }

      void main() {
        vec3 ray = normalize(vPos - uEye);
        // azimut e altezza sull'orizzonte
        vec2 s = vec2(atan(ray.x, -ray.z), ray.y);
        vec3 c = paintSky(vec2(s.x, max(s.y, 0.0)));

        if (ray.y < 0.0) {
          // punto a terra, e lo stesso nel mondo (g). La spiaggia scende verso l'acqua
          float drop = 0.0;
          vec2 p, g;
          for (int i = 0; i < 3; i++) {
            p = uEye.xz + ray.xz * ((uEye.y - drop) / -ray.y);
            g = uPlace.xy + vec2(p.x * uPlace.z + p.y * uPlace.w, p.y * uPlace.z - p.x * uPlace.w);
            drop = uSea * smoothstep(-5.0, 0.0, coast(g));
          }
          float k = coast(g); // distanza dalla riva: > 0 verso il largo
          float breath = 0.34 * sin(uTime * 0.486 + 0.7 * sin(g.y * 0.21)) + 0.1 * sin(g.y * 0.9);
          float w = k - 0.42 - breath; // > 0: acqua
          float far = length(p - uEye.xz);
          // le pennellate seguono la riva; più al largo, più larghe
          vec2 q = vec2((g.y + 12.0) / (8.0 + max(k, 0.0)) * 2.2, log(6.0 + max(k, 0.0)) * 4.6);

          /* sabbia */
          vec3 sand = mix(CREAM, BLUSH, 0.75 * smoothstep(0.4, 0.75, wash(g * 0.2 + 3.0)));
          sand = mix(sand, PEACH, 0.5 * smoothstep(0.5, 0.8, wash(g * 0.16 + 21.0)));
          sand = mix(sand, LILAC, 0.75 * smoothstep(-2.4, 0.2, k + 0.8 * (noise(g * 0.5) - 0.5)));
          // verso l'interno, lontano: dune che si perdono
          sand = mix(sand, mix(LEAF, LILAC, 0.55), 0.6 * smoothstep(-3.0, -12.0, k) * smoothstep(16.0, 42.0, far));

          /* acqua */
          float flow = wash(q + vec2(0.0, uTime * 0.05));
          float fine = wash(q * vec2(1.3, 2.2) + vec2(0.0, uTime * 0.09) + 40.0);
          // verso l'orizzonte i segni si fondono: niente righe sottili
          float calm = smoothstep(0.012, 0.09, -ray.y);
          flow = mix(0.5, flow, calm);
          fine = mix(0.54, fine, calm);
          vec3 sea = mix(LILAC, BLUE, smoothstep(0.2, 7.0, w + 3.0 * (flow - 0.5)));
          sea = mix(sea, DEEP, 0.75 * smoothstep(5.0, 24.0, w) * smoothstep(0.3, 0.6, flow));
          sea = mix(sea, LILAC, 0.75 * smoothstep(0.44, 0.78, fine));
          sea = mix(sea, BLUSH, 0.5 * smoothstep(0.64, 0.84, flow));
          // il sole nell'acqua: una scia che si spezza venendo verso riva
          float lane = blot(vec2(s.x, 0.0), vec2(SUN.x, 0.0), vec2(0.1 + 0.05 * fine, 1.0));
          float broken = smoothstep(0.3, 0.68, fine + 0.3 * smoothstep(0.1, 0.0, -ray.y));
          sea = mix(sea, PEACH, 0.8 * lane * broken);
          sea = mix(sea, CORAL, 0.75 * lane * lane * broken * smoothstep(0.17, 0.0, -ray.y));
          // all'orizzonte acqua e cielo si sciolgono
          sea = mix(c, sea, 0.35 + 0.65 * smoothstep(0.0, 0.05, -ray.y));

          vec3 ground = mix(sand, sea, smoothstep(-0.25, 0.9, w));
          // schiuma: due orli di carta lasciata bianca
          float lace = 0.5 * (noise(vec2(k + uTime * 0.36, g.y) * 1.3) - 0.5);
          float foam = exp(-pow((w + lace - 0.2) / 0.34, 2.0))
                     + 0.6 * exp(-pow((w + lace * 1.6 - 1.9 - 0.4 * sin(uTime * 0.31)) / 0.6, 2.0)) * smoothstep(0.35, 0.6, noise(vec2(g.y * 0.4, 3.0 + uTime * 0.04)));
          ground = mix(ground, CREAM, 0.9 * min(foam, 1.0));

          // ombra del pupo: una macchia di blu che sfuma nel lilla
          vec2 d = p - uPupo.xz - vec2(-0.25, -0.1);
          // (sulla sdraio non tocca terra: resta quella della sdraio, leggera)
          float down = smoothstep(0.6, 2.2, length(uPupo.xz - uBed.xy));
          float shade = down * exp(-dot(d, d) / 1.9);
          ground = mix(ground, LILAC, 0.85 * shade);
          ground = mix(ground, BLUE, 0.75 * down * exp(-dot(d, d) / 0.75));
          // ombra della sdraio: lunga come lei, morbida sui bordi
          vec2 b = p - uBed.xy - vec2(-0.25, -0.1);
          b = abs(vec2(b.x * uBed.z - b.y * uBed.w, b.x * uBed.w + b.y * uBed.z)) - vec2(0.85, 1.6);
          float under = 1.0 - smoothstep(-0.25, 0.85, length(max(b, 0.0)) + min(max(b.x, b.y), 0.0));
          ground = mix(ground, LILAC, 0.4 * under);
          ground = mix(ground, BLUE, 0.16 * under * under);
          c = mix(c, ground, smoothstep(0.0, mix(0.03, 0.006, step(0.0, w)), -ray.y));
        }

        gl_FragColor = vec4(grain(c, uGrain), 1.0);
      }`,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10; // è lo sfondo: tutto il resto gli sta davanti
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    // il mondo scorre sotto il pupo, che resta nell'origine: si riporta tutto alla stanza
    mesh.worldToLocal(
      uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld),
    );
    mesh.worldToLocal(uniforms.uPupo.value.set(0, 0, 0));
    uniforms.uGrain.value = Math.max(1, renderer.getPixelRatio() * 0.75);
  };
  return {
    mesh,
    /** `near`: 0 sul prato, 1 dentro */
    update(time: number, near: number) {
      uniforms.uTime.value = time;
      uniforms.uSea.value = SEA * (1 - smooth(0.35, 1, near));
    },
  };
}
