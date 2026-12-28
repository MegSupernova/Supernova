import * as THREE from "three";
import { painted } from "./ciao/watercolor";
import { random } from "./config";
import { BRUSH_GLSL } from "./contact/PaintedSea";
import type { Breeze } from "./flora";
import { MEADOW_GLSL } from "./PaintedBackdrop";

/*
 * Il prato ad acquerello: porte, piante, fiori, sassi ed erba ad acquerello. Stanno in
 * primo piano, quindi niente sfocatura: le foglie e i petali sono quelli veri, uno per uno, e
 * a farli sembrare dipinti è il colore (macchie larghe che attraversano più foglie, pigmento
 * che si raccoglie sull'orlo dei petali, ombre che vanno al blu invece che allo scuro).
 */

type Kind =
  "leaf" | "bloom" | "bark" | "stone" | "tulip" | "daisy" | "herb" | "pebble";

/** Steli e foglie dei fiori: salvia in basso, verde acqua o giallo verso la punta */
const STALK = /* glsl */ `
    vec3 stalk = mix(diffuseColor.rgb, vec3(0.46, 0.78, 0.6), 0.7);
    stalk = mix(stalk, vec3(0.8, 0.88, 0.56), 0.5 * smoothstep(0.1, 0.6, vP.y) * step(0.5, one));`;

/** Il colore dipinto: `vP` è il punto della foglia, `vAt` il suo posto nella pianta,
 *  `vTint` 1 sui petali, 0 sul verde, `one` un numero diverso per ogni pianta */
const PIGMENT: Record<Kind, string> = {
  leaf: /* glsl */ `
    float patch_ = wash(vAt.xy * 0.75 + vAt.z * 0.6);
    float drop_ = wash(vAt.xy * 1.9 + vAt.z + 13.0);
    vec3 ink = diffuseColor.rgb;
    ink = mix(ink, vec3(0.2, 0.5, 0.56), 0.55 * smoothstep(0.46, 0.66, patch_));
    ink = mix(ink, vec3(0.86, 0.9, 0.55), 0.55 * smoothstep(0.46, 0.28, patch_));
    ink = mix(ink, BLUE, 0.3 * smoothstep(0.58, 0.78, drop_));
    // ogni foglia sfuma dal picciolo alla punta
    ink = mix(ink * ink * vec3(0.8, 0.95, 1.05), mix(ink, CREAM, 0.16), smoothstep(-0.35, 0.5, vP.y));
    diffuseColor.rgb = ink;`,
  bloom: /* glsl */ `
    float patch_ = wash(vAt.xy * 0.9 + vAt.z + 7.0);
    float out_ = length(vP.xz);
    vec3 ink = diffuseColor.rgb;
    ink = mix(ink, mix(ink, CORAL, 0.55), smoothstep(0.5, 0.7, patch_) * step(0.12, ink.r - ink.g));
    ink = mix(ink, mix(ink, LILAC, 0.6), smoothstep(0.45, 0.28, patch_));
    // acqua al centro del petalo, pigmento fermo sull'orlo
    ink = mix(mix(ink, CREAM, 0.42), ink * mix(vec3(1.0), ink, 0.45), smoothstep(0.2, 0.52, out_));
    diffuseColor.rgb = ink;`,
  bark: /* glsl */ `
    float patch_ = wash(vP.xy * 0.9 + vP.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.52, 0.68), 0.4 * smoothstep(0.42, 0.66, patch_));
    diffuseColor.rgb = mix(diffuseColor.rgb, CORAL, 0.35 * smoothstep(0.46, 0.28, patch_));`,
  // le pietre restano una per una: ognuna ha già il suo tono, qui si carica; sopra passano
  // macchie larghe pesca, rosa e lilla, e il pigmento si ferma sugli spigoli smussati
  stone: /* glsl */ `
    vec3 face = abs(normalize(vN));
    float flat_ = max(face.x, max(face.y, face.z));
    float broad = wash(vP.xy * 0.42 + vP.z * 0.3 + 5.0);
    float cool = wash(vP.xy * 0.55 + vP.z * 0.4 + 31.0);
    float fine_ = wash(vP.xy * 2.6 + vP.z * 2.0);
    vec3 ink = diffuseColor.rgb;
    float tone = dot(ink, vec3(0.3, 0.6, 0.1));
    ink = clamp(mix(vec3(tone), ink, 1.15) + 0.06 + (tone - 0.84) * 0.6, 0.0, 1.0);
    ink = mix(ink, mix(ink, PEACH, 0.6), 0.85 * smoothstep(0.44, 0.64, broad));
    ink = mix(ink, mix(ink, vec3(0.98, 0.8, 0.79), 0.6), 0.85 * smoothstep(0.46, 0.3, broad));
    ink = mix(ink, mix(ink, LILAC, 0.55), 0.8 * smoothstep(0.5, 0.68, cool));
    // acqua: carta in mezzo alla pietra, un orlo più carico dove si asciuga
    ink = mix(ink, CREAM, 0.5 * smoothstep(0.52, 0.72, fine_));
    ink = mix(ink, ink * vec3(0.95, 0.87, 0.88), 0.45 * smoothstep(0.03, 0.0, abs(fine_ - 0.5)));
    ink = mix(ink, ink * vec3(0.86, 0.7, 0.74), 0.75 * smoothstep(0.985, 0.8, flat_));
    // verso terra l'ombra sale, azzurra
    ink = mix(ink, mix(ink, LILAC, 0.75), 0.6 * smoothstep(1.3, 0.1, vP.y + 0.8 * (cool - 0.5)));
    diffuseColor.rgb = ink;`,
  // tulipano: dal calice chiaro alla punta carica, e ogni fiore vira verso un altro colore
  tulip: /* glsl */ `
    float u = clamp((vP.y - 0.7) / 0.32, 0.0, 1.0);
    float turn_ = atan(vP.z, vP.x);
    float wet = wash(vec2(turn_ * 1.3, vP.y * 5.0) + one * 30.0);
    vec3 ink = diffuseColor.rgb;
    vec3 other = one < 0.4 ? CORAL : one < 0.7 ? HONEY : LILAC;
    ink = mix(ink, other, 0.5 * smoothstep(0.42, 0.66, wet));
    // un po' d'acqua in più: le ombre del dipinto scuriscono già da sole
    ink = mix(ink, vec3(1.0, 0.62, 0.6), 0.22) + 0.03;
    ink = mix(mix(CREAM, PEACH, 0.45), ink, smoothstep(-0.05, 0.6, u + 0.5 * (wet - 0.5)));
    // striature del pennello, dal basso alla punta
    float streak = noise(vec2(turn_ * 9.0 + one * 20.0, u * 1.6));
    ink = mix(ink, ink * mix(vec3(1.0), ink, 0.35), 0.6 * smoothstep(0.5, 0.8, streak));
    ink = mix(ink, CREAM, 0.35 * smoothstep(0.42, 0.18, streak));
    ${STALK}
    diffuseColor.rgb = mix(stalk, ink, step(0.5, vTint));`,
  // margherita: petali di carta, velati di rosa o d'azzurro verso il cuore
  daisy: /* glsl */ `
    float out_ = length(vP.xz);
    float heart = step(diffuseColor.b, diffuseColor.r * 0.8);
    vec3 veil_ = one < 0.35 ? BLUSH : one < 0.7 ? LILAC : PEACH;
    vec3 ink = mix(veil_, vec3(1.0, 0.985, 0.96), smoothstep(0.02, 0.2, out_));
    ink = mix(ink, veil_, 0.45 * smoothstep(0.5, 0.75, noise(vP.xz * 14.0 + one * 9.0)));
    vec3 core = mix(HONEY, CORAL, 0.55 * smoothstep(0.4, 0.7, noise(vP.xz * 30.0 + one * 9.0)));
    ${STALK}
    diffuseColor.rgb = mix(mix(stalk, core, heart * step(0.6, vP.y)), ink, step(0.5, vTint));`,
  herb: /* glsl */ `
    float wet = wash(vP.xy * 2.4 + vP.z + one * 20.0);
    vec3 ink = diffuseColor.rgb;
    ink = mix(ink, vec3(0.36, 0.62, 0.66), 0.5 * smoothstep(0.44, 0.64, wet));
    ink = mix(ink, vec3(0.8, 0.86, 0.6), 0.5 * smoothstep(0.46, 0.3, wet));
    diffuseColor.rgb = mix(ink, CREAM, 0.12);`,
  // sassi e lastre: una goccia di colore per uno, più chiara dove c'era più acqua
  pebble: /* glsl */ `
    float wet = wash(vP.xz * 1.6 + one * 40.0);
    vec3 ink = diffuseColor.rgb;
    ink = mix(ink, ink * mix(vec3(1.0), ink, 0.45), 0.7 * smoothstep(0.46, 0.68, wet));
    ink = mix(ink, CREAM, 0.6 * smoothstep(0.46, 0.28, wet));
    ink = mix(ink, LILAC, 0.35 * smoothstep(0.7, 0.95, one));
    diffuseColor.rgb = mix(ink, vec3(1.0), uGlow);`,
};

/** @param bend si piega dalla radice (fiori ed erbe) invece di spostarsi tutta intera (foglie) */
function repaint(
  m: THREE.Mesh,
  kind: Kind,
  breeze: Breeze,
  sway = 0,
  bend = false,
) {
  const old = m.material as THREE.MeshStandardMaterial;
  const g = m.geometry;
  const n = g.getAttribute("position").count;
  const tinted = g.hasAttribute("aTint");
  if (!g.hasAttribute("color"))
    g.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3),
    );
  const brush = new Float32Array(n * 2);
  // sotto 0.35 il pennello non muove i contorni: le foglie sottili si bucherebbero
  for (let i = 0; i < n; i++) brush[i * 2] = kind === "bark" ? 0.9 : 0.34;
  g.setAttribute("aBrush", new THREE.BufferAttribute(brush, 2));
  const model = painted(g, { paper: 0.3 });
  const material = model.material as THREE.MeshLambertMaterial;
  material.side = old.side;
  const paint = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () =>
    `${key}-pianta-${kind}-${tinted}-${bend}`;
  material.onBeforeCompile = (s, renderer) => {
    paint.call(material, s, renderer);
    Object.assign(s.uniforms, breeze, {
      uSwing: { value: sway },
      // la strada scelta si accende: lo decide ancora il materiale di prima
      uGlow: {
        get value() {
          return old.emissiveIntensity * old.emissive.r;
        },
      },
    });
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt;
        varying float vTint;
        uniform float uTime, uWind, uSwing;
        ${tinted ? "attribute float aTint;" : ""}`,
      )
      // i colori del mondo sono lineari, quelli del dipinto sono già dello schermo
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        ${tinted ? "vColor.rgb = mix(color.rgb, vColor.rgb, aTint);" : ""}
        vTint = ${tinted ? "aTint" : "0.0"};
        vColor.rgb = pow(vColor.rgb, vec3(0.4545));`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vAt = instanceMatrix[3].xyz;
        #else
          vAt = position;
        #endif
        // lo stesso vento delle piante vere (plantMaterial)
        transformed += ${bend ? "vec3(0.8, 0.0, 0.35) * position.y * position.y" : "vec3(0.6, 0.5, 0.3)"} * uSwing * uWind * (
          sin(uTime * 1.1 + vAt.x * 0.45 + vAt.z * 0.3)
          + 0.5 * sin(uTime * 2.1 + vAt.x * 1.3 - vAt.z * 0.9 + vAt.y * 1.7));`,
      )
      // la luce vede ogni foglia girata com'è: senza, la chioma resta piatta
      .replace(
        "vN = normal;",
        `vN = normal;
        #ifdef USE_INSTANCING
          vN = normalize(mat3(instanceMatrix) * normal);
        #endif`,
      )
      .replace(
        "vBrush = aBrush;",
        "vBrush = aBrush + vec2(0.0, fract(dot(vAt, vec3(3.1, 5.7, 2.3))) * 40.0);",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vAt;\nvarying float vTint;\nuniform float uGlow;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\nfloat one = fract(dot(vAt, vec3(5.13, 9.7, 7.31)));\n${PIGMENT[kind]}`,
      );
  };
  // si disegna dopo il terreno, che verso la riva è trasparente: sotto terra non si vede nulla
  material.transparent = true;
  material.forceSinglePass = true;
  m.material = material;
  m.onBeforeRender = model.onBeforeRender;
  old.dispose();
}

/** Chiome più fitte: a ogni foglia se ne aggiungono altre vicine, girate e un po' più piccole */
function thicken(m: THREE.InstancedMesh, extra: number) {
  const rnd = random(77);
  const more = Math.round(m.count * extra);
  const out = new THREE.InstancedMesh(m.geometry, m.material, m.count + more);
  const at = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < out.count; i++) {
    const from = i < m.count ? i : Math.floor(rnd() * m.count);
    m.getMatrixAt(from, at);
    m.getColorAt(from, c);
    if (i >= m.count) {
      const s = 0.7 + rnd() * 0.35;
      turn
        .makeRotationZ((rnd() - 0.5) * 2.4)
        .scale(new THREE.Vector3(s, s, s))
        .setPosition((rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, 0.05);
      at.multiply(turn);
      c.multiplyScalar(0.86 + rnd() * 0.3);
    }
    out.setMatrixAt(i, at);
    out.setColorAt(i, c);
  }
  out.castShadow = m.castShadow;
  out.receiveShadow = m.receiveShadow;
  out.frustumCulled = false;
  m.parent?.add(out);
  m.removeFromParent();
  m.dispose();
  return out;
}

const vertices = (m: THREE.Mesh) => m.geometry.getAttribute("position").count;
const meshesOf = (root: THREE.Object3D) => {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (
      o instanceof THREE.Mesh &&
      o.material instanceof THREE.MeshStandardMaterial
    )
      list.push(o);
  });
  return list;
};

/**
 * Le tre porte: pietra, legno (staccionate e rami), edera e fiori. Si riconoscono dai vertici:
 * foglia 18, fiore 96 (climbers.ts), pietre unite a decine di migliaia, legno molto meno.
 */
export function paintGates(gates: THREE.Object3D, breeze: Breeze) {
  for (const m of meshesOf(gates)) {
    const n = vertices(m);
    if (!(m instanceof THREE.InstancedMesh))
      repaint(m, n > 10000 ? "stone" : "bark", breeze);
    else if (n === 18) repaint(m, "leaf", breeze, 0.018);
    else if (n === 96) repaint(m, "bloom", breeze, 0.018);
  }
}

/** Alberi e cespugli: tronchi e chiome sono unioni che portano `aTint`, le foglie istanze */
export function paintTrees(garden: THREE.Object3D, breeze: Breeze) {
  for (const m of meshesOf(garden)) {
    m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox;
    if (!box || !m.geometry.hasAttribute("aTint") || box.max.y > 12) continue;
    if (m instanceof THREE.InstancedMesh) {
      if (vertices(m) === 12) repaint(thicken(m, 0.7), "leaf", breeze, 0.07);
    } else repaint(m, box.min.y > 0 ? "leaf" : "bark", breeze);
  }
}

/** I fiori del prato, le erbe e i sassi: si riconoscono dal nome che dà loro il giardino */
export function paintMeadow(garden: THREE.Object3D, breeze: Breeze) {
  for (const m of meshesOf(garden)) {
    if (m.name === "tulipani") repaint(m, "tulip", breeze, 0.055, true);
    else if (m.name === "margherite") repaint(m, "daisy", breeze, 0.055, true);
    else if (m.name === "rosmarino") repaint(m, "herb", breeze, 0.03, true);
    else if (m.name === "canne") repaint(m, "herb", breeze, 0.045, true);
    else if (m.name === "sassi") repaint(m, "pebble", breeze);
  }
  garden.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material;
    if (m instanceof THREE.ShaderMaterial && m.name === "erba") paintGrass(m);
  });
}

const swap = (text: string, from: string, to: string) => {
  if (!text.includes(from)) throw new Error(`erba dipinta: manca ${from}`);
  return text.replace(from, () => to);
};

/**
 * L'erba tiene i suoi fili, il vento e il pupo che li piega: cambia il colore. La macchia si
 * calcola una volta per filo, nel vertex shader: i fili sono tanti e si coprono fra loro.
 */
function paintGrass(m: THREE.ShaderMaterial) {
  const [tools] = BRUSH_GLSL.split("// grana");
  m.vertexShader = swap(
    swap(
      m.vertexShader,
      "void main() {",
      `varying vec3 vInk;\n${tools}\n${MEADOW_GLSL}\nvoid main() {`,
    ),
    "gl_Position =",
    /* glsl */ `
        vInk = meadow(aPlace.xz + (aSeed.zw - 0.5) * 0.5);
        // qualche filo è di un altro colore: acqua, miele, lilla
        vec3 odd = aSeed.w < 0.4 ? vec3(0.36, 0.7, 0.68) : aSeed.w < 0.75 ? vec3(0.95, 0.9, 0.6) : LILAC;
        vInk = mix(vInk, odd, 0.6 * step(0.8, aSeed.z) * (1.0 - vTone.z));
        gl_Position =`,
  );
  m.fragmentShader = /* glsl */ `
      varying float vT;
      varying vec3 vTone, vInk;
      ${BRUSH_GLSL}
      void main() {
        // carico al piede, acquoso in punta: lontano il filo si scioglie nella macchia
        vec3 foot = vInk * vec3(0.6, 0.84, 0.86);
        vec3 c = mix(foot, vInk, smoothstep(0.0, 0.6, vT));
        c = mix(c, CREAM, 0.42 * smoothstep(0.45, 1.0, vT) * (0.3 + 0.7 * vTone.x));
        c = mix(c, vInk, 0.8 * vTone.z);
        c = mix(c * mix(vec3(1.0), LILAC, 0.9) * 0.9, c, smoothstep(0.55, 1.0, vTone.y));
        gl_FragColor = vec4(grain(c, 1.5), 1.0);
      }`;
}
