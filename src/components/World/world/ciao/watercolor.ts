import * as THREE from "three";
import { BRUSH_GLSL } from "../contact/PaintedSea";
import { merge, mesh } from "../kit";

/*
 * Acquerello per gli oggetti di una stanza: stessi colori, velature e grana del mare di
 * Contatti (BRUSH_GLSL). Il pigmento si raccoglie e si dirada, le ombre sono velature lilla
 * coi bordi mossi, di taglio il colore si scioglie nella carta.
 *
 * I colori sono già quelli dello schermo (niente luci né tone mapping): dalla luce della
 * stanza si prende solo l'ombra portata. Tutti i pezzi finiscono in una geometria sola.
 */

type V3 = [number, number, number];
type Paint = string | ((p: THREE.Vector3) => string | THREE.Color);

/** Una pianta che si muove: da dove si piega, e quanto (inclinazione, tremito) */
export interface Sway {
  root: THREE.Vector3;
  bend: { value: THREE.Vector2 };
}

/** Si piega dalla radice in su, e le punte tremano ognuna per conto suo */
const SWAY_GLSL = /* glsl */ `
        vec3 from = position - uRoot;
        float up = max(0.0, from.y);
        float tip = length(from.xz);
        transformed.x += uSway.x * up * (0.55 + 0.3 * up);
        transformed.z += 0.35 * uSway.x * up;
        transformed.y += uSway.y * tip * sin(from.x * 5.0 + from.z * 4.0 + from.y * 2.0);`;

/** L'ombra di una pianta: si piega come lei */
function swayShadow(sway: Sway) {
  const m = new THREE.MeshDepthMaterial();
  m.customProgramCacheKey = () => "watercolor-sway-shadow";
  m.onBeforeCompile = (s) => {
    s.uniforms.uSway = sway.bend;
    s.uniforms.uRoot = { value: sway.root };
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec2 uSway; uniform vec3 uRoot;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n${SWAY_GLSL}`,
      );
  };
  return m;
}

/** Mette un pezzo nel dipinto: forma, colore, posto, rotazione, scala */
export type Put = (
  g: THREE.BufferGeometry,
  color: Paint,
  at?: V3,
  rot?: V3,
  scale?: number | V3,
) => void;

/**
 * Il pennello di un pezzo (`aBrush`): quanto sono fitte le velature, più larghe sulle cose
 * grandi, e da dove partono, così due pezzi vicini non sono mai uguali.
 */
function brush(g: THREE.BufferGeometry, seed: number) {
  g.computeBoundingSphere();
  const r = g.boundingSphere?.radius ?? 1;
  const n = g.getAttribute("position").count;
  const data = new Float32Array(n * 2);
  const fit = THREE.MathUtils.clamp(1.15 / r, 0.3, 4);
  for (let i = 0; i < n; i++) {
    data[i * 2] = fit;
    data[i * 2 + 1] = (seed * 7.31) % 50;
  }
  g.setAttribute("aBrush", new THREE.BufferAttribute(data, 2));
  return g;
}

/**
 * @param map   disegno da dipingere (senza spazio colore), al posto del colore dei vertici
 * @param bleed quanto i bordi del disegno si sciolgono, in parti della texture
 */
function watercolor(
  map: THREE.Texture | null,
  bleed: number,
  sway: Sway | null,
  paper: number,
) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: !map, map });
  const uGrain = { value: 1 };
  m.customProgramCacheKey = () =>
    `watercolor-${map ? bleed : 0}-${sway ? 1 : 0}-${paper}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrain = uGrain;
    if (sway) {
      s.uniforms.uSway = sway.bend;
      s.uniforms.uRoot = { value: sway.root };
    }
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec2 aBrush;
        varying vec3 vP, vN;
        varying vec2 vBrush;
        ${sway ? "uniform vec2 uSway; uniform vec3 uRoot;" : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vP = position;
        vN = normal;
        vBrush = aBrush;
        // mano libera: i contorni non sono mai del tutto dritti (muri e pavimento sì)
        vec3 w = position * 2.7;
        float dent = sin(w.x + 1.7 * w.y) + sin(1.3 * w.y - w.z + 2.0) + sin(1.6 * w.z + 0.8 * w.x + 4.0);
        transformed += normal * dent * step(0.35, aBrush.x) * min(0.02, 0.014 / aBrush.x);
        ${sway ? SWAY_GLSL : ""}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uGrain;
        varying vec3 vP, vN;
        varying vec2 vBrush;
        ${BRUSH_GLSL}`,
      )
      .replace(
        "#include <shadowmap_pars_fragment>",
        "#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>",
      )
      .replace(
        "#include <map_fragment>",
        map
          ? /* glsl */ `
        vec2 mq = (vP.xz + vP.y * vec2(0.7, -0.9)) * vBrush.x;
        vec2 slip = vec2(noise(mq * 6.0), noise(mq * 6.0 + 9.0)) - 0.5;
        slip += 0.5 * (vec2(noise(mq * 15.0), noise(mq * 15.0 + 5.0)) - 0.5);
        vec2 at = vMapUv + slip * ${(bleed * 1.6).toFixed(4)};
        vec3 ink = texture2D(map, at).rgb * 2.0;
        for (int i = 0; i < 6; i++) {
          float a = float(i) * 1.0472;
          ink += texture2D(map, at + vec2(cos(a), sin(a)) * ${bleed.toFixed(4)}).rgb;
        }
        diffuseColor.rgb = ink / 8.0;`
          : "",
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        vec3 c = mix(diffuseColor.rgb, CREAM, ${(0.14 * paper).toFixed(3)});
        vec3 n = normalize(vN);
        vec2 q = (vP.xz + vP.y * vec2(0.7, -0.9)) * vBrush.x + vBrush.y;
        float pool = wash(q * 1.5 + 4.0);
        float fine = wash(q * 3.4 + 17.0);
        // pigmento: dove l'acqua si ritira resta carta, dove si raccoglie è più intenso
        vec3 deep = c * mix(vec3(1.0), c, 0.55);
        c = mix(c, deep, 0.5 * smoothstep(0.5, 0.24, pool));
        c = mix(c, CREAM, ${(0.5 * paper).toFixed(3)} * smoothstep(0.46, 0.8, pool));
        c = mix(c, mix(c, BLUSH, 0.6), ${(0.5 * paper).toFixed(3)} * smoothstep(0.55, 0.75, fine));
        // ombra propria e portata: velature lilla, coi bordi mossi
        float lit = 0.5 + 0.5 * dot(n, normalize(vec3(-0.35, 0.85, 0.4)));
        float own = smoothstep(0.78, 0.16, lit + 0.3 * (fine - 0.5));
        float fall = smoothstep(0.15, 0.85, 1.0 - getShadowMask() + 0.5 * (fine - 0.5));
        vec3 veil = mix(LILAC, c * LILAC, 0.68);
        c = mix(c, veil, 0.62 * own);
        c = mix(c, veil * mix(vec3(1.0), LILAC, 0.45), 0.62 * fall);
        // di taglio: prima l'orlo dove si ferma il colore, poi la carta
        float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        c = mix(c, c * mix(vec3(1.0), c, 0.6), 0.35 * smoothstep(0.45, 0.7, rim) * smoothstep(0.95, 0.75, rim));
        c = mix(c, CREAM, 0.5 * smoothstep(0.72, 1.0, rim + 0.2 * (fine - 0.5)));
        gl_FragColor = vec4(grain(c, uGrain), 1.0);`,
      )
      .replace("#include <tonemapping_fragment>", "")
      .replace("#include <colorspace_fragment>", "");
  };
  return { material: m, uGrain };
}

/** Una geometria già pronta (serve `aBrush`, e `color` o un disegno) dipinta */
export function painted(
  geometry: THREE.BufferGeometry,
  {
    map = null as THREE.Texture | null,
    bleed = 0.012,
    /** false: né fa né riceve ombre */
    shadows = true,
    sway = null as Sway | null,
    /** quanto si vede la carta sotto al colore: meno per i disegni scuri */
    paper = 1,
  } = {},
) {
  const { material, uGrain } = watercolor(map, bleed, sway, paper);
  const m = mesh(geometry, material);
  m.castShadow = m.receiveShadow = shadows;
  if (sway) m.customDepthMaterial = swayShadow(sway);
  m.onBeforeRender = (renderer) => {
    uGrain.value = Math.max(1, renderer.getPixelRatio() * 0.75);
  };
  return m;
}

/** Prepara una forma con un disegno sopra: tiene le sue uv */
export function canvasOf(source: THREE.BufferGeometry, seed = 1) {
  return brush(source.index ? source.toNonIndexed() : source, seed);
}

/** Un mucchio di pezzi dipinti, uniti in una geometria sola */
export function paintHeap() {
  const list: THREE.BufferGeometry[] = [];
  const matrix = (at: V3, rot: V3, scale: number | V3) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      typeof scale === "number"
        ? new THREE.Vector3().setScalar(scale)
        : new THREE.Vector3(...scale),
    );
  const putIn =
    (base: THREE.Matrix4): Put =>
    (source, color, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) => {
      const g = source.index ? source.toNonIndexed() : source.clone();
      const pos = g.getAttribute("position");
      const colors = new Float32Array(pos.count * 3);
      const c = new THREE.Color(); // nel dipinto i colori sono quelli dello schermo
      const v = new THREE.Vector3();
      if (typeof color === "string") c.set(color).convertLinearToSRGB();
      for (let i = 0; i < pos.count; i++) {
        // il colore a zone si sceglie sulla forma, prima di metterla al suo posto
        if (typeof color !== "string")
          c.set(color(v.fromBufferAttribute(pos, i))).convertLinearToSRGB();
        c.toArray(colors, i * 3);
      }
      for (const name of Object.keys(g.attributes))
        if (name !== "position" && name !== "normal") g.deleteAttribute(name);
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      g.applyMatrix4(base.clone().multiply(matrix(at, rot, scale)));
      list.push(brush(g, list.length));
    };
  return {
    put: putIn(new THREE.Matrix4()),
    /** Un oggetto composto: i suoi pezzi si mettono nelle sue coordinate */
    object: (at: V3, ry = 0, scale = 1): Put =>
      putIn(matrix(at, [0, ry, 0], scale)),
    geometry: () => merge(list),
  };
}
