import * as THREE from "three";
import { GROOM_GLSL } from "./Pupo.groom";

/*
 * PUPO ROSA — modellazione procedurale (versione "coccolosa")
 * ==========================================================
 * Riferimento: src/assets/pupi/pupo-rosa.svg (viewBox 320×320, centro 160,160).
 * Unità: 1 = raggio del corpo = 160px dell'SVG. x a destra, y in alto, z verso la camera.
 *
 * Dall'illustrazione:
 *  - cerchio rosa #FF94F2           → corpo sferico coperto di pelo soffice
 *  - due occhi ovali (x 94.5/232.5) → bulbi bianchi lucidi incastonati nel pelo, con
 *                                     una grande pupilla nera e riflessi morbidi: stile
 *                                     pupazzetto, non realistico
 *  - la banda nera è stata tolta: rendeva il personaggio severo
 *
 * Palette: sfumatura verticale pastello (azzurro in alto → lavanda → rosa in basso).
 * Niente bocca: il viso sono solo gli occhi.
 *
 * Scelte per renderlo più tenero (schema "baby"):
 *  - occhi un po' più grandi e più bassi rispetto al disegno, pupille grandi
 *  - guance rosate nel pelo sotto gli occhi
 *  - pelo più lungo e un ciuffetto sulla sommità
 */

const PX = 1 / 160;
const svgToFront = (x: number, y: number) =>
  new THREE.Vector2((x - 160) * PX, -(y - 160) * PX);

/** Occhi: centri (px SVG, spostati un po' più in basso del disegno) e raggi */
const EYES = [svgToFront(104, 138), svgToFront(216, 138)];
const EYE_RX = 47 * PX;
const EYE_RY = 52 * PX;
/** La metà bassa dell'occhio è più corta: le guance spingono un po' in su */
const EYE_SQUASH = 0.95;
/**
 * Fattore del semi-asse verticale in funzione di sin(angolo): 1 sopra, EYE_SQUASH in basso.
 * Quadratico: continuo con la sua derivata a metà occhio. Con un taglio netto (sopra/sotto)
 * la superficie aveva una piega orizzontale, visibile come una riga nel riflesso.
 */
const squashAt = (sinA: number, squash: number) =>
  1 - (1 - squash) * Math.max(0, -sinA) ** 2;
/**
 * Occhi sorridenti (carezza e click, vedi setSmile): le guance salgono e coprono la parte
 * bassa dell'occhio con un arco che sale verso il centro, come una palpebra quando si sorride.
 * Coordinate normalizzate dell'occhio (ellisse unitaria): il bordo basso è
 * y = -low + bulge·(1 - x²), cioè -low ai lati e -(low - bulge) al centro.
 */
const EYE_LID = { low: 0.86, bulge: 0.24 };
/** Quanto l'occhio resta pieno fino alla palpebra (esponente: più basso, bordo più ripido) */
const LID_ROUND = 0.5;
const lidAt = (x: number) => -EYE_LID.low + EYE_LID.bulge * (1 - x * x);
/**
 * Palpebra superiore nel sorriso: scende appena e resta tonda (piatta sembrerebbe
 * imbronciata), l'occhio si socchiude. Bordo alto: y = top·√(1 - x²) (ellisse unitaria).
 */
const EYE_UP = { top: 0.88 };
const upAt = (x: number) => EYE_UP.top * Math.sqrt(Math.max(0, 1 - x * x));
/**
 * Quanto del raggio (0..1) resta scoperto in direzione (cos a, sin a) dell'ellisse unitaria:
 * 1 dove la palpebra non arriva, meno dove la taglia.
 */
function lidReach(cosA: number, sinA: number) {
  const open = (x: number, y: number) => y > lidAt(x) && y < upAt(x);
  if (open(cosA, sinA)) return 1;
  // il centro è tra le due palpebre: bisezione sul primo punto che esce
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const m = (lo + hi) / 2;
    if (open(m * cosA, m * sinA)) lo = m;
    else hi = m;
  }
  return lo;
}
/** Quanto la perlina dell'occhio sporge dalla pelle: emerge dal pelo che le sta intorno */
const EYE_H = 0.19;
/** Pupilla nera, tonda e piena, dentro il bianco dell'occhio */
// un filo più alta che larga: sulla testa curva, a schermo risulta tonda
// rapporto pupilla/bianco ~0,48 (come Pip); un filo più alta che larga per la curvatura
const IRIS_RX = 22.5 * PX;
const IRIS_RY = 24 * PX;
const PUPIL_SCALE = 1.18;

/** Sfumatura del manto, dall'alto verso il basso (sRGB) */
export const PALETTE = { top: "#86C5FF", middle: "#C2A6F7", bottom: "#FFAFD8" };

/** Colore della sfumatura all'altezza y (-1 in basso, 1 in alto): stessa formula dello shader */
function gradientAt(y: number, out: THREE.Color) {
  const ss = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  out
    .set(PALETTE.bottom)
    .lerp(new THREE.Color(PALETTE.middle), ss(-0.45, 0.2, y));
  return out.lerp(new THREE.Color(PALETTE.top), ss(0.15, 0.75, y));
}

/** Guance: centro nel piano frontale e raggio */
const CHEEKS = [
  new THREE.Vector2(-0.55, -0.22),
  new THREE.Vector2(0.55, -0.22),
];
const CHEEK_R = 0.24;

/**
 * Guance che si sollevano nel sorriso (uSmile, una per lato): sotto gli occhi la testa
 * si gonfia appena e sale verso l'occhio. Stessa funzione per la pelle e per i gusci
 * del pelo, così il pelo segue la deformazione. Spostamenti di pochi centesimi del raggio.
 */
const CHEEK_LIFT_GLSL = /* glsl */ `
  uniform vec2 uSmile;
  uniform vec2 uCheeks[2];
  vec3 cheekLift(vec3 p) {
    vec3 d = normalize(p);
    vec3 off = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      // centro un po' più alto e verso il naso della guancia colorata: il volume sale
      // sotto l'occhio, dove spinge la palpebra
      vec2 c = uCheeks[i] + vec2(-sign(uCheeks[i].x) * 0.06, 0.08);
      float w = 1.0 - smoothstep(0.0, 0.36, length(d.xy - c));
      w = w * w * (3.0 - 2.0 * w);
      vec3 up = vec3(0.0, 1.0, 0.0) - d * d.y;
      off += (d * 0.028 + up * 0.03) * w * uSmile[i];
    }
    return p + off * smoothstep(0.0, 0.35, d.z);
  }
`;

/**
 * Pavimento (caduta, Pupo.fall.ts): sotto il piano y = uFloorY (mondo) la forma si
 * appiattisce e si allarga di lato, con un raccordo morbido (niente spigolo). Vale per la
 * pelle e per i gusci del pelo: all'impatto il pelo di sotto si schiaccia e si apre.
 * Il corpo sta sull'asse verticale (la radice trasla solo in y): l'allargamento è radiale.
 */
const FLOOR_GLSL = /* glsl */ `
  uniform float uFloorY;
  uniform mat4 uHeadInv;
  vec3 floorPress(vec3 p) {
    vec4 w = modelMatrix * vec4(p, 1.0);
    const float k = 0.08;
    float h = clamp(0.5 + 0.5 * (w.y - uFloorY) / k, 0.0, 1.0);
    float y = mix(uFloorY, w.y, h) + k * h * (1.0 - h);
    float push = y - w.y;
    if (push <= 1e-5) return p;
    w.y = y;
    float r = length(w.xz);
    if (r > 1e-4) w.xz += w.xz / r * push * 0.7;
    return (uHeadInv * w).xyz;
  }
`;

export interface Quality {
  body: [number, number];
  eye: [number, number];
  /** Pelo: numero di gusci e risoluzione della sfera di ogni guscio */
  fur: { shells: number; seg: [number, number]; strandMap: number };
}

export const QUALITY_HIGH: Quality = {
  body: [128, 96],
  eye: [36, 112],
  // mappa dei peli 512: ~3 texel tra un pelo e l'altro, sotto il pixel alla misura della hero
  fur: { shells: 56, seg: [96, 64], strandMap: 512 },
};
export const QUALITY_LOW: Quality = {
  body: [80, 56],
  eye: [22, 72],
  fur: { shells: 28, seg: [64, 44], strandMap: 384 },
};

/** Lunghezza massima del pelo (unità del raggio) */
export const FUR_LENGTH = 0.12;

export interface EyeRig {
  /** Gruppo posizionato sul centro dell'occhio, z = normale uscente */
  rig: THREE.Group;
  /** Direzione dello sguardo: rotazione della pupilla (nel sistema dell'occhio) rispetto al riposo */
  setGaze: (rotation: THREE.Quaternion) => void;
}

export interface FurUniforms {
  /** Carezza: campo di pettinatura simulato sulla GPU (vedi Pupo.groom.ts) */
  uGroom: { value: THREE.Texture | null };
  /** Spostamento delle punte (spazio della testa): gravità + inerzia dei movimenti */
  uFlow: { value: THREE.Vector3 };
  uTime: { value: number };
  /** Elettricità statica (0..1): il pelo si gonfia e si rizza, ogni ciuffo per conto suo */
  uStatic: { value: number };
  /** Intensità dei due lobi del riflesso del pelo: primario (bianco), secondario (colorato) */
  uFurSpec: { value: THREE.Vector2 };
  /** Sorriso per lato (0..1): palpebre (EYE_LID, EYE_UP) e guance (CHEEK_LIFT_GLSL) */
  uSmile: { value: THREE.Vector2 };
}

export interface PupoModel {
  root: THREE.Group;
  head: THREE.Group;
  fur: FurUniforms;
  eyes: EyeRig[];
  /** Raggio di curvatura della sommità dell'occhio: perno per lo sguardo */
  eyeCurvature: number;
  /**
   * Sorriso (0..1) per lato, dal punto di vista del pupo a sinistra dello schermo e a destra:
   * gli occhi si socchiudono e le guance salgono e si gonfiano appena
   */
  setSmile: (left: number, right: number) => void;
  /** Pavimento (y nel mondo; lontano = nessun effetto): corpo e pelo ci si schiacciano */
  setFloor: (worldY: number) => void;
  meshes: THREE.Mesh[];
  dispose: () => void;
}

/* ------------------------------------------------------------------ */
/* Geometrie                                                           */
/* ------------------------------------------------------------------ */

/** Proiezione ortografica frontale → direzione sulla sfera (di fronte coincide col disegno) */
const frontToDir = (x: number, y: number, out = new THREE.Vector3()) =>
  out.set(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))).normalize();

/** Profilo dell'occhio: calotta sferica, come una pallina mezza affondata nel pelo */
const beadProfile = (rho: number) => Math.max(0, 1 - rho ** 2) ** 0.5;

/**
 * Cupola ovale adagiata su una superficie curva.
 * center/rx/ry nel piano frontale; base(d) = raggio della superficie sotto, in direzione d.
 */
function buildDome(
  center: THREE.Vector2,
  rx: number,
  ry: number,
  height: number,
  profile: (rho: number) => number,
  base: (d: THREE.Vector3) => number,
  [rings, seg]: [number, number],
  /** Fattore per il semi-asse verticale della metà bassa (1 = ellisse normale) */
  squashBottom = 1,
  /** Taglia la parte bassa con la palpebra sorridente (EYE_LID): stessa topologia, per il morph */
  lid = false,
) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const d = new THREE.Vector3();

  for (let i = 0; i <= rings; i++) {
    // più anelli vicino al bordo, dove la cupola curva di più
    const rho = 1 - (1 - i / rings) ** 1.6;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const reach = lid ? lidReach(Math.cos(a), Math.sin(a)) : 1;
      // altezza della pallina intera; vicino alla palpebra si arrotonda e scende sotto
      // il pelo in una fascia stretta (la pallina non si schiaccia: viene coperta)
      const h = lid
        ? height * Math.min(profile(rho * reach), profile(rho) ** LID_ROUND)
        : height * profile(rho);
      const sy = ry * squashAt(Math.sin(a), squashBottom);
      frontToDir(
        center.x + Math.cos(a) * rx * rho * reach,
        center.y + Math.sin(a) * sy * rho * reach,
        d,
      );
      const r = base(d) + h;
      positions.push(d.x * r, d.y * r, d.z * r);
      uvs.push(0.5 + Math.cos(a) * rho * 0.5, 0.5 + Math.sin(a) * rho * 0.5);
    }
  }
  const row = seg + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ */
/* Texture dell'occhio (canvas, generate una volta sola)               */
/* ------------------------------------------------------------------ */

/**
 * Pupilla come quella di Pip: grafite scura (non nero assoluto), un po' più scura in basso,
 * con il riflesso di una luce grande e morbida — una fascia grigio-chiara larga e sfumata
 * in alto a sinistra — e un secondo riflesso più debole sul bordo destro.
 * È dipinto sulla pupilla, quindi si muove con lo sguardo come su una cupoletta lucida.
 */
function pupilTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const c = size / 2;

  // base: grafite, più scura verso il basso
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, "#26262b");
  base.addColorStop(0.55, "#1a1a1e");
  base.addColorStop(1, "#0c0c0f");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";

  // riflesso secondario: bordo destro, tenue
  ctx.filter = "blur(14px)";
  ctx.strokeStyle = "rgba(150,152,160,0.35)";
  ctx.lineWidth = c * 0.16;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.8, -Math.PI * 0.12, Math.PI * 0.22);
  ctx.stroke();

  // riflesso principale: fascia larga e sfumata in alto a sinistra
  ctx.filter = "blur(18px)";
  ctx.strokeStyle = "rgba(205,208,216,0.7)";
  ctx.lineWidth = c * 0.3;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.66, Math.PI * 1.02, Math.PI * 1.45);
  ctx.stroke();
  // il nucleo della fascia, un po' più chiaro e più stretto
  ctx.filter = "blur(10px)";
  ctx.strokeStyle = "rgba(225,228,235,0.55)";
  ctx.lineWidth = c * 0.12;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.7, Math.PI * 1.08, Math.PI * 1.38);
  ctx.stroke();
  ctx.filter = "none";

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Assemblaggio                                                        */
/* ------------------------------------------------------------------ */

export function buildPupo(
  quality: Quality,
  renderer: THREE.WebGLRenderer,
): PupoModel {
  // Sotto il pelo: la "pelle", si intravede tra i ciuffi e dà profondità
  const bodyMat = new THREE.MeshStandardMaterial({
    name: "pelle",
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  });
  // Occhio come quello di un pupazzo: pupilla stampata sotto un'unica calotta lucida.
  // La pupilla non è una mesh appoggiata sopra (aveva uno spessore visibile di tre quarti
  // e chiedeva un polygonOffset): è disegnata nello shader del bianco, proiettata dal
  // centro di curvatura dell'occhio nella direzione dello sguardo. Così aderisce sempre
  // alla superficie, e lacca e riflessi d'ambiente la coprono come nella realtà.
  const pupilMap = pupilTexture();
  // raggio della sfera che passa per bordo e sommità della perlina: perno dello sguardo
  const eyeCurvature = (EYE_RX * EYE_RX + EYE_H * EYE_H) / (2 * EYE_H);
  const createEyeMaterial = () => {
    const uniforms = {
      uPupilMap: { value: pupilMap },
      uPupilRot: { value: new THREE.Matrix3() },
      // proiettata dal centro di curvatura la pupilla risulta più piccola che sulla
      // vecchia cupoletta rialzata: 1.18 riporta le proporzioni approvate (~0,54 del bianco)
      uPupilSize: {
        value: new THREE.Vector2(
          IRIS_RX / eyeCurvature,
          IRIS_RY / eyeCurvature,
        ).multiplyScalar(PUPIL_SCALE),
      },
      uCurvature: { value: eyeCurvature },
    };
    const mat = new THREE.MeshPhysicalMaterial({
      name: "occhio",
      vertexColors: true,
      roughness: 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vEyeLocal;",
        )
        .replace(
          "#include <morphtarget_vertex>",
          "#include <morphtarget_vertex>\nvEyeLocal = transformed;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vEyeLocal;
          uniform sampler2D uPupilMap;
          uniform mat3 uPupilRot;
          uniform vec2 uPupilSize;
          uniform float uCurvature;`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          // direzione dal centro di curvatura, nel sistema della pupilla (+z = centro pupilla)
          vec3 pupilDir = transpose(uPupilRot) * normalize(vEyeLocal + vec3(0.0, 0.0, uCurvature));
          vec2 pupilQ = pupilDir.xy / uPupilSize;
          float pupilR = length(pupilQ);
          // bordo antialiasato: largo un pixel a qualsiasi distanza
          float pupilAA = max(fwidth(pupilR), 1e-4);
          float pupilMask = (1.0 - smoothstep(1.0 - pupilAA, 1.0 + pupilAA, pupilR)) * step(0.0, pupilDir.z);
          vec3 pupilTex = texture2D(uPupilMap, pupilQ * 0.5 + 0.5).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, pupilTex, pupilMask);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          // il nero sotto la lacca è un filo meno lucido del bianco smaltato
          roughnessFactor = mix(roughnessFactor, 0.55, pupilMask);`,
        )
        .replace(
          "#include <lights_fragment_maps>",
          `#include <lights_fragment_maps>
          // sul nero la lacca è più sottile e satinata: il riflesso d'ambiente non deve
          // diventare un puntino netto che copre la mezzaluna morbida (come nella pupilla di Pip)
          radiance *= mix(1.0, 0.15, pupilMask);
          #ifdef USE_CLEARCOAT
            clearcoatRadiance *= mix(1.0, 0.12, pupilMask);
          #endif`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // il riflesso a mezzaluna resta leggibile anche quando l'occhio è in ombra
          totalEmissiveRadiance += pupilTex * pupilMask * 0.35;`,
        );
    };
    mat.customProgramCacheKey = () => "pupo-occhio-v2";
    return { mat, uniforms };
  };
  const root = new THREE.Group();
  const head = new THREE.Group();
  root.add(head);

  // uniformi del sorriso condivise da pelle e pelo (le imposta setSmile)
  const smileUniforms = {
    uSmile: { value: new THREE.Vector2() },
    uCheeks: { value: CHEEKS },
  };
  // pavimento della caduta (setFloor): lontanissimo finché il pupo è nella hero
  const floorUniforms = {
    uFloorY: { value: -100 },
    uHeadInv: { value: new THREE.Matrix4() },
  };
  bodyMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, smileUniforms, floorUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${CHEEK_LIFT_GLSL}\n${FLOOR_GLSL}`,
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed = floorPress(cheekLift(transformed));",
      );
  };
  bodyMat.customProgramCacheKey = () => "pupo-pelle-v2";
  const bodyGeo = new THREE.SphereGeometry(1, quality.body[0], quality.body[1]);
  // la pelle segue la stessa sfumatura del pelo, un po' più scura
  const pos = bodyGeo.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    gradientAt(pos.getY(i), c).multiplyScalar(0.72);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  bodyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  const fur = createFur(quality, renderer, smileUniforms.uSmile, floorUniforms);
  head.add(body, fur.mesh);
  const meshes: THREE.Mesh[] = [body];

  const skin = () => 0.99;
  const eyeMaterials: THREE.MeshPhysicalMaterial[] = [];
  const eyeMeshes: THREE.Mesh[] = [];

  const eyes: EyeRig[] = EYES.map((eye) => {
    const dome = (lid: boolean) =>
      buildDome(
        eye,
        EYE_RX,
        EYE_RY,
        EYE_H,
        beadProfile,
        skin,
        quality.eye,
        EYE_SQUASH,
        lid,
      );
    const eyeGeo = dome(false);
    // forma sorridente come morph target: il sorriso va e viene senza ricostruire nulla
    const smileGeo = dome(true);
    // bianco come una pallina: pieno in alto, un'ombra grigia morbida verso il basso
    // e sul bordo (dove l'occhio affonda nel pelo). Funzioni continue: niente pieghe nel colore.
    const uv = eyeGeo.getAttribute("uv");
    const shade = new Float32Array(uv.count * 3);
    const white = new THREE.Color("#fcfcfd");
    const edge = new THREE.Color("#c9ccd5");
    const tmp = new THREE.Color();
    for (let i = 0; i < uv.count; i++) {
      const dx = (uv.getX(i) - 0.5) * 2;
      const dy = (uv.getY(i) - 0.5) * 2;
      const rho = Math.hypot(dx, dy);
      const rim = THREE.MathUtils.smoothstep(rho, 0.72, 1);
      const below =
        Math.max(0, -dy) ** 2 * THREE.MathUtils.smoothstep(rho, 0.35, 1);
      tmp.copy(white).lerp(edge, Math.min(1, rim * 0.55 + below * 0.45));
      shade.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    eyeGeo.setAttribute("color", new THREE.BufferAttribute(shade, 3));

    // Sistema locale sul centro dell'occhio: lo sguardo lavora lì
    const n = frontToDir(eye.x, eye.y);
    const origin = n.clone().multiplyScalar(0.99 + EYE_H);
    const xAxis = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const yAxis = n.clone().cross(xAxis);
    const frame = new THREE.Matrix4()
      .makeBasis(xAxis, yAxis, n)
      .setPosition(origin);
    const inverse = frame.clone().invert();
    eyeGeo.applyMatrix4(inverse);
    smileGeo.applyMatrix4(inverse);
    eyeGeo.morphAttributes.position = [smileGeo.getAttribute("position")];
    eyeGeo.morphAttributes.normal = [smileGeo.getAttribute("normal")];

    // pupilla a riposo: appena sopra il centro (sguardo dolce); la direzione verso
    // l'utente la aggiunge la scena con setGaze
    const restCenter = frontToDir(eye.x, eye.y + 3.5 * PX)
      .multiplyScalar(0.99 + EYE_H)
      .applyMatrix4(inverse)
      .add(new THREE.Vector3(0, 0, eyeCurvature))
      .normalize();
    const rest = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      restCenter,
    );
    const { mat: eyeMat, uniforms } = createEyeMaterial();
    eyeMaterials.push(eyeMat);
    const gaze = new THREE.Quaternion();
    const rot = new THREE.Matrix4();
    const setGaze = (rotation: THREE.Quaternion) => {
      gaze.copy(rotation).multiply(rest);
      uniforms.uPupilRot.value.setFromMatrix4(
        rot.makeRotationFromQuaternion(gaze),
      );
    };
    setGaze(new THREE.Quaternion());

    const rig = new THREE.Group();
    frame.decompose(rig.position, rig.quaternion, rig.scale);
    const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
    eyeMeshes.push(eyeMesh);
    rig.add(eyeMesh);
    head.add(rig);
    meshes.push(eyeMesh);
    return { rig, setGaze };
  });

  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;
  }

  const dispose = () => {
    for (const m of meshes) m.geometry.dispose();
    for (const mat of [bodyMat, ...eyeMaterials]) mat.dispose();
    pupilMap?.dispose();
    fur.mesh.geometry.dispose();
    fur.mesh.material.dispose();
    fur.strandMap.dispose();
  };

  const setSmile = (left: number, right: number) => {
    for (const [i, m] of eyeMeshes.entries()) {
      if (m.morphTargetInfluences)
        m.morphTargetInfluences[0] = i ? right : left;
    }
    smileUniforms.uSmile.value.set(left, right);
  };

  const setFloor = (worldY: number) => {
    floorUniforms.uFloorY.value = worldY;
    head.updateWorldMatrix(true, false);
    floorUniforms.uHeadInv.value.copy(head.matrixWorld).invert();
  };

  return {
    root,
    head,
    fur: fur.uniforms,
    eyes,
    eyeCurvature,
    setSmile,
    setFloor,
    meshes: [...meshes, fur.mesh],
    dispose,
  };
}

/* ------------------------------------------------------------------ */
/* Pelo                                                                */
/* ------------------------------------------------------------------ */

/*
 * Mappa dei peli: per ogni direzione sulla sfera, distanza dal pelo più vicino e i suoi
 * numeri casuali (lunghezza, spessore, tono). Prima il pelo era il centro di una cella di una
 * griglia cubica: dove la sfera è parallela ai piani della griglia (dietro, sotto, ai lati)
 * i confini delle celle disegnavano anelli concentrici. Qui ogni cella ha un punto casuale,
 * valgono solo i punti nel guscio spesso una cella intorno alla sfera (densità uniforme per
 * area) e la distanza è misurata sulla superficie: i confini li decidono i punti, non la
 * griglia. Cercare il punto più vicino costa 8 celle: si fa una volta sola, sulla GPU,
 * in una cubemap che il pelo poi legge con un solo accesso per frammento.
 *  R = distanza / 1.5 (in celle), G = lunghezza, B = spessore, A = tono
 */
const STRAND_DENSITY = 105;

function bakeStrandMap(renderer: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLCubeRenderTarget(size, {
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uDensity: { value: STRAND_DENSITY } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uDensity;
      varying vec3 vDir;
      vec3 furHash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }
      void main() {
        vec3 dir = normalize(vDir);
        vec3 corner = floor(dir * uDensity + 0.5);
        float dist = 1.5;
        vec3 rnd = vec3(0.5);
        for (int k = 0; k < 8; k++) {
          vec3 cell = corner - 1.0 + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
          vec3 h = furHash(cell);
          vec3 feature = cell + 0.1 + 0.8 * h;
          float fr = length(feature);
          if (abs(fr - uDensity) > 0.5) continue;
          float d = length(dir - feature / fr) * uDensity;
          if (d < dist) {
            dist = d;
            rnd = h;
          }
        }
        gl_FragColor = vec4(dist / 1.5, rnd.x, rnd.z, rnd.y);
      }`,
  });
  const scene = new THREE.Scene();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  scene.add(sphere);
  const camera = new THREE.CubeCamera(0.1, 10, target);
  // niente tone mapping né conversioni: i valori devono restare dati
  const toneMapping = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  camera.update(renderer, scene);
  renderer.toneMapping = toneMapping;
  sphere.geometry.dispose();
  material.dispose();
  return target;
}

/*
 * Shell texturing (la tecnica del pelo real-time nei videogiochi):
 * la sfera viene ripetuta N volte, ogni guscio un po' più esterno. Un solo draw call
 * (InstancedMesh: il guscio è gl_InstanceID). Nel fragment shader ogni guscio tiene
 * solo i punti dove passa un pelo: i peli sono celle 3D con centro casuale, che si
 * assottigliano verso la punta e hanno lunghezze diverse. Il materiale resta PBR
 * (MeshStandardMaterial esteso), quindi riceve luci, ambiente e ombre come il resto.
 *
 * Intorno agli occhi il pelo si accorcia (gli occhi sembrano incastonati nel manto),
 * sotto gli occhi diventa più rosato (guance), sulla sommità è più lungo (ciuffetto).
 */
function createFur(
  quality: Quality,
  renderer: THREE.WebGLRenderer,
  smile: { value: THREE.Vector2 },
  floor: { uFloorY: { value: number }; uHeadInv: { value: THREE.Matrix4 } },
) {
  const { shells, seg, strandMap: mapSize } = quality.fur;
  const strandMap = bakeStrandMap(renderer, mapSize);
  const geometry = new THREE.SphereGeometry(1, seg[0], seg[1]);

  const uniforms: FurUniforms & Record<string, { value: unknown }> = {
    uFlow: { value: new THREE.Vector3(0, -0.4, 0) },
    uGroom: { value: null },
    uTime: { value: 0 },
    uStatic: { value: 0 },
    uShells: { value: shells },
    uLength: { value: FUR_LENGTH },
    uStrandMap: { value: strandMap.texture },
    uEyes: { value: EYES.map((e) => new THREE.Vector2(e.x, e.y)) },
    uEyeR: { value: new THREE.Vector2(EYE_RX, EYE_RY) },
    uEyeSquash: { value: EYE_SQUASH },
    uEyeLid: { value: new THREE.Vector2(EYE_LID.low, EYE_LID.bulge) },
    uEyeUp: { value: EYE_UP.top },
    uSmile: smile,
    ...floor,
    uCheeks: { value: CHEEKS },
    uCheekR: { value: CHEEK_R },
    uBlush: { value: new THREE.Color("#ff7fbf") },
    uTop: { value: new THREE.Color(PALETTE.top) },
    uMiddle: { value: new THREE.Color(PALETTE.middle) },
    uBottom: { value: new THREE.Color(PALETTE.bottom) },
    // intensità dei due lobi del riflesso del pelo (vedi RE_Direct_Fur)
    uFurSpec: { value: new THREE.Vector2(0.6, 1.2) },
  };

  const material = new THREE.MeshStandardMaterial({
    name: "pelo",
    // il colore vero arriva dalla sfumatura nello shader
    color: "#ffffff",
    // il pelo diffonde la luce: niente riflessi speculari netti
    roughness: 0.92,
    metalness: 0,
    // il pelo raccoglie più luce ambiente: la parte in ombra resta rosa
    envMapIntensity: 2.8,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uShells;
        uniform float uLength;
        uniform vec3 uFlow;
        uniform sampler2D uGroom;
        varying vec3 vGroom;
        ${GROOM_GLSL}
        uniform float uTime;
        uniform float uStatic;
        ${CHEEK_LIFT_GLSL}
        ${FLOOR_GLSL}
        varying float vFurH;
        varying vec3 vFurDir;
        varying vec3 vStrandT;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // altezza del guscio: 0 alla radice, 1 in punta
        vFurH = (float(gl_InstanceID) + 1.0) / uShells;
        vFurDir = normalize(position);
        // sorriso: le guance salgono e il pelo le segue (radici spostate con la pelle)
        transformed = cheekLift(transformed);
        // ciuffetto: sulla sommità il pelo è più lungo
        float tuft = 1.0 + 0.8 * smoothstep(0.78, 0.99, vFurDir.y);
        // ondeggiare lento e morbido, diverso per zona
        vec3 sway = vec3(
          sin(uTime * 1.3 + position.y * 4.0),
          sin(uTime * 1.1 + position.x * 5.0) * 0.5,
          cos(uTime * 1.2 + position.z * 4.0)
        ) * 0.16;
        // elettricità statica: i peli si respingono, si alzano dritti e si allungano un po';
        // ogni zona va per conto suo (crespo), con un fremito appena percettibile
        float stat = uStatic;
        float standUp = 1.0 - 0.8 * clamp(stat, 0.0, 1.0);
        sway *= standUp;
        vec3 frizz = fract(sin(vec3(
          dot(vFurDir, vec3(12.99, 78.23, 37.71)),
          dot(vFurDir, vec3(39.35, 11.13, 83.17)),
          dot(vFurDir, vec3(73.16, 52.87, 19.42))
        )) * 43758.55) - 0.5;
        frizz += 0.15 * sin(uTime * 23.0 + frizz * 40.0);
        frizz -= normal * dot(frizz, normal);
        float fluff = 1.0 + 0.4 * stat;
        // le punte si piegano (curva quadratica): radice ferma, punta libera
        float bend = vFurH * vFurH;
        // carezza: piega e pressione dal campo simulato (Pupo.groom.ts)
        vec4 groom = textureLod(uGroom, octEncode(vFurDir), 0.0);
        vec3 comb = groom.rgb - normal * dot(groom.rgb, normal);
        float combLen = length(comb);
        // la pressione sdraia il pelo ancora di più (non lo accorcia)
        float lay = min(0.95, combLen + 0.3 * groom.a);
        comb = combLen > 1e-4 ? comb * (lay / combLen) : vec3(0.0);
        // lunghezza costante: più il pelo è sdraiato, meno sale (niente peli allungati)
        vec3 lie = normal * sqrt(1.0 - lay * lay);
        // un pelo appena spinto si piega in punta; uno sdraiato si piega dalla radice
        float layBend = mix(bend, vFurH, lay);
        vec3 flow = uFlow * standUp + frizz * 0.9 * max(stat, 0.0);
        transformed += (lie * vFurH + (flow + sway) * bend + comb * layBend) * uLength * tuft * fluff;
        // pavimento: il pelo di sotto si schiaccia e si apre di lato
        transformed = floorPress(transformed);
        // direzione del pelo in questo punto: derivata dello spostamento rispetto all'altezza
        vStrandT = normalMatrix * (lie + 2.0 * vFurH * (flow + sway) + comb * mix(2.0 * vFurH, 1.0, lay));
        vGroom = comb;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform samplerCube uStrandMap;
        uniform vec2 uEyes[2];
        uniform vec2 uEyeR;
        uniform float uEyeSquash;
        uniform vec2 uEyeLid;
        uniform float uEyeUp;
        uniform vec2 uSmile;
        uniform vec2 uCheeks[2];
        uniform float uCheekR;
        uniform vec3 uBlush;
        uniform vec3 uTop;
        uniform vec3 uMiddle;
        uniform vec3 uBottom;
        uniform vec2 uFurSpec;
        varying vec3 vGroom;
        varying float vFurH;
        varying vec3 vFurDir;
        varying vec3 vStrandT;
        // quanto il punto è verso la punta del pelo: le radici stanno in ombra fra gli altri peli
        float gFurTip = 1.0;
`,
      )
      .replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>
        /*
         * Riflesso del pelo (Kajiya-Kay a due lobi, Scheuermann 2004): un pelo è un
         * cilindretto, quindi riflette la luce in una fascia perpendicolare alla sua
         * direzione, non in un punto come una superficie liscia.
         *  - primo lobo: riflesso sulla superficie del pelo, stretto e chiaro
         *  - secondo lobo: luce che attraversa il pelo e torna indietro, più largo e
         *    colorato del colore del pelo
         * I due lobi sono spostati lungo il pelo (le scaglie sono inclinate).
         */
        float furKK(vec3 T, vec3 H, float exponent) {
          float th = dot(T, H);
          return pow(sqrt(max(0.0, 1.0 - th * th)), exponent);
        }
        void RE_Direct_Fur(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          vec3 T = normalize(vStrandT);
          vec3 H = normalize(directLight.direction + geometryViewDir);
          vec3 T1 = normalize(T + 0.1 * geometryNormal);
          vec3 T2 = normalize(T - 0.15 * geometryNormal);
          // niente riflesso dal lato in ombra della sfera
          float lit = smoothstep(-0.1, 0.4, dot(geometryNormal, directLight.direction));
          vec3 spec = uFurSpec.x * furKK(T1, H, 120.0) * vec3(1.0)
                    + uFurSpec.y * furKK(T2, H, 24.0) * material.diffuseColor;
          reflectedLight.directSpecular += spec * directLight.color * lit * gFurTip;
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Fur`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        // --- il pelo più vicino, dalla mappa dei peli (vedi bakeStrandMap) ---
        vec4 strand = texture(uStrandMap, vFurDir);
        float dist = strand.r * 1.5;
        vec3 rnd = strand.gab;
        // separazione delle fibre: dove il pelo è pettinato ogni pelo si piega un po' più o
        // un po' meno degli altri (ognuno ha la sua rigidità), quindi le punte si aprono in
        // ciocche invece di muoversi come un blocco
        float groomAmt = length(vGroom);
        if (groomAmt > 0.02) {
          vec3 alt = normalize(vFurDir - vGroom * (rnd.y - 0.5) * 0.04 * vFurH * vFurH);
          strand = texture(uStrandMap, alt);
          dist = strand.r * 1.5;
          rnd = strand.gab;
        }
        // lunghezze diverse
        float strandLen = 0.55 + 0.45 * rnd.x;

        // --- intorno agli occhi il pelo è corto: gli occhi restano scoperti ---
        float eyeMask = 1.0;
        float contact = 0.0; // vicinanza al bordo degli occhi (per l'occlusione)
        if (vFurDir.z > 0.0) {
          for (int i = 0; i < 2; i++) {
            // maschera spostata in alto: sotto, il pelo delle guance sale sul bordo
            // dell'occhio e lo "schiaccia" un po', come quando si sorride
            vec2 q = vFurDir.xy - uEyes[i] - vec2(0.0, 0.035);
            vec2 qs = q / vec2(uEyeR.x, q.y < 0.0 ? uEyeR.y * uEyeSquash : uEyeR.y);
            q /= uEyeR;
            float sm = uSmile[i];
            // sorriso: arco della palpebra bassa (EYE_LID); a riposo sta sotto l'occhio.
            // Il pelo della guancia sale un po' sopra l'arco e copre il bordo della pallina
            float lid = -mix(1.4, uEyeLid.x, sm) + uEyeLid.y * sm * (1.0 - q.x * q.x);
            float e = max(length(qs), 1.0 + (lid + 0.14 * sm - q.y) * 1.2);
            // palpebra alta (EYE_UP), misurata sull'occhio vero (senza lo spostamento in alto)
            vec2 qu = (vFurDir.xy - uEyes[i]) / uEyeR;
            float up = mix(1.4, uEyeUp * sqrt(max(0.0, 1.0 - qu.x * qu.x)), sm);
            e = max(e, 1.0 + (qu.y - up + 0.1 * sm) * 1.2);
            eyeMask = min(eyeMask, smoothstep(0.98, 1.3, e));
            contact = max(contact, 1.0 - smoothstep(1.0, 1.45, e));
          }
        }

        // il pelo corto (intorno agli occhi) si assottiglia sulla sua lunghezza vera:
        // tagliato e basta finiva con la punta piatta, e di tre quarti intorno agli occhi
        // si vedeva una corona di "granelli"
        strandLen *= eyeMask;
        float radius = 0.64 * (1.0 - vFurH / max(strandLen, 1e-3)) * (0.7 + 0.3 * rnd.z);
        if (vFurH > strandLen || dist > radius) discard;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // sfumatura del manto: rosa in basso → lavanda → azzurro in alto
        vec3 coat = mix(uBottom, uMiddle, smoothstep(-0.45, 0.2, vFurDir.y));
        coat = mix(coat, uTop, smoothstep(0.15, 0.75, vFurDir.y));
        diffuseColor.rgb *= coat;
        // guance: il pelo diventa più rosato, sfumato
        float blush = 0.0;
        if (vFurDir.z > 0.0) {
          for (int i = 0; i < 2; i++) {
            // nel sorriso la guancia si colora appena di più
            blush = max(blush, (1.0 - smoothstep(0.0, uCheekR, length(vFurDir.xy - uCheeks[i])))
              * (1.0 + 0.25 * uSmile[i]));
          }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, uBlush, min(blush * 0.7, 0.88));
        // occlusione: radici appena più scure, punte chiare; piccola variazione per pelo
        float furAO = mix(0.68, 1.04, pow(vFurH / max(strandLen, 1e-3), 0.7));
        gFurTip = smoothstep(0.15, 1.0, vFurH / max(strandLen, 1e-3)) * (1.0 - 0.8 * contact);
        diffuseColor.rgb *= furAO * (0.94 + 0.12 * rnd.y);
        // occlusione di contatto: gli occhi sporgono e tolgono luce d'ambiente alle
        // radici del pelo che li circonda (più alla base, quasi niente in punta)
        diffuseColor.rgb *= 1.0 - 0.35 * contact * (1.0 - vFurH / max(strandLen, 1e-3));`,
      );
  };
  material.customProgramCacheKey = () => "pupo-fur-v15";

  const mesh = new THREE.InstancedMesh(geometry, material, shells);
  // tutti i gusci hanno matrice identità: lo spostamento lo fa lo shader
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  // l'ombra la proietta già il corpo: i gusci la renderebbero decine di volte più costosa
  mesh.castShadow = false;
  mesh.name = "pelo";

  return { mesh, uniforms: uniforms as FurUniforms, strandMap };
}
