import * as THREE from "three";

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
 * Palette: sfumatura verticale pastello (azzurro in alto → lavanda → rosa in basso),
 * con una boccuccia tonda arancione tra gli occhi.
 *
 * Scelte per renderlo più tenero (schema "baby"):
 *  - occhi un po' più grandi e più bassi rispetto al disegno, pupille grandi
 *  - guance rosate nel pelo sotto gli occhi
 *  - pelo più lungo e un ciuffetto sulla sommità
 */

const PX = 1 / 160;
const svgToFront = (x: number, y: number) => new THREE.Vector2((x - 160) * PX, -(y - 160) * PX);

/** Occhi: centri (px SVG, spostati un po' più in basso del disegno) e raggi */
const EYES = [svgToFront(104, 138), svgToFront(216, 138)];
const EYE_RX = 47 * PX;
const EYE_RY = 52 * PX;
/** La metà bassa dell'occhio è più corta: le guance spingono in su, lo sguardo sorride */
const EYE_SQUASH = 0.95;
/** Quanto la perlina dell'occhio sporge dalla pelle: emerge dal pelo che le sta intorno */
const EYE_H = 0.19;
/** Pupilla nera, tonda e piena, dentro il bianco dell'occhio */
// un filo più alta che larga: sulla testa curva, a schermo risulta tonda
// rapporto pupilla/bianco ~0,48 (come Pip); un filo più alta che larga per la curvatura
const IRIS_RX = 22.5 * PX;
const IRIS_RY = 24 * PX;

/** Bocca gialla tonda e sorridente: tra gli occhi, appena sotto (centro e semi-assi) */
const MOUTH = new THREE.Vector2(0, -0.15);
const MOUTH_R = 0.13;
// tonda: appena più larga che alta, schiacciata in profondità
const BEAK_SIZE = new THREE.Vector3(0.125, 0.115, 0.09);

/** Sfumatura del manto, dall'alto verso il basso (sRGB) */
export const PALETTE = { top: "#86C5FF", middle: "#C2A6F7", bottom: "#FFAFD8" };

/** Colore della sfumatura all'altezza y (-1 in basso, 1 in alto): stessa formula dello shader */
function gradientAt(y: number, out: THREE.Color) {
  const ss = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  out.set(PALETTE.bottom).lerp(new THREE.Color(PALETTE.middle), ss(-0.45, 0.2, y));
  return out.lerp(new THREE.Color(PALETTE.top), ss(0.15, 0.75, y));
}

/** Guance: centro nel piano frontale e raggio */
const CHEEKS = [new THREE.Vector2(-0.55, -0.22), new THREE.Vector2(0.55, -0.22)];
const CHEEK_R = 0.24;

export interface Quality {
  body: [number, number];
  eye: [number, number];
  /** Pelo: numero di gusci e risoluzione della sfera di ogni guscio */
  fur: { shells: number; seg: [number, number] };
}

export const QUALITY_HIGH: Quality = {
  body: [128, 96],
  eye: [36, 112],
  fur: { shells: 56, seg: [96, 64] },
};
export const QUALITY_LOW: Quality = {
  body: [80, 56],
  eye: [22, 72],
  fur: { shells: 28, seg: [64, 44] },
};

/** Lunghezza massima del pelo (unità del raggio) */
export const FUR_LENGTH = 0.12;

export interface EyeRig {
  /** Gruppo posizionato sul centro dell'occhio, z = normale uscente: scalato in y fa il battito */
  rig: THREE.Group;
  /** Iride con pupilla: ruota sulla curvatura dell'occhio per guardare (i riflessi restano fermi) */
  pupil: THREE.Object3D;
}

export interface FurUniforms {
  /** Spostamento delle punte (spazio della testa): gravità + inerzia dei movimenti */
  uFlow: { value: THREE.Vector3 };
  uTime: { value: number };
}

export interface PupoModel {
  root: THREE.Group;
  head: THREE.Group;
  fur: FurUniforms;
  eyes: EyeRig[];
  /** Raggio di curvatura della sommità dell'occhio: perno per lo sguardo */
  eyeCurvature: number;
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
) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const d = new THREE.Vector3();

  for (let i = 0; i <= rings; i++) {
    // più anelli vicino al bordo, dove la cupola curva di più
    const rho = 1 - (1 - i / rings) ** 1.6;
    const h = height * profile(rho);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const sy = Math.sin(a) < 0 ? ry * squashBottom : ry;
      frontToDir(center.x + Math.cos(a) * rx * rho, center.y + Math.sin(a) * sy * rho, d);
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

/**
 * Bocca tonda sorridente: una pallina gialla con una fessura che sale ai lati (il sorriso).
 * La fessura è un solco vero scavato nella geometria: le luci ci disegnano dentro ombra
 * e bordo. Il fondo è anche un po' scurito (occlusione).
 */
function buildBeak() {
  // risoluzione alta: il solco è stretto e deve essere vera geometria, non solo colore
  const geo = new THREE.SphereGeometry(1, 160, 128);
  const pos = geo.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const yellow = new THREE.Color("#FFCF33");
  const seamColor = new THREE.Color("#B97A0A");
  const c = new THREE.Color();
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // il sorriso: curva della fessura che sale verso gli angoli
    const seam = -0.12 + 0.38 * x * x;
    const d = y - seam;
    // solo sul davanti e non fino ai bordi: gli angoli della bocca finiscono prima dei
    // fianchi (altrimenti la fessura gira intorno come la cucitura di una pallina da tennis)
    const front = smooth(z, 0.25, 0.6) * (1 - smooth(Math.abs(x), 0.55, 0.8));
    // un solo solco morbido (come la fessura della bocca di Pip): profondo al centro,
    // con i fianchi che risalgono dolcemente alla superficie
    const groove = Math.exp(-((d / 0.06) ** 2)) * front;
    const r = 1 - 0.2 * groove;
    pos.setXYZ(i, x * r * BEAK_SIZE.x, y * r * BEAK_SIZE.y, z * r * BEAK_SIZE.z);
    // il fondo del solco è più scuro (occlusione): l'ombra vera la fanno le luci
    c.copy(yellow).lerp(seamColor, groove ** 2 * 0.7);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Superficie della perlina dell'occhio, per appoggiarci sopra pupilla e riflessi */
function eyeSurface(center: THREE.Vector2) {
  return (d: THREE.Vector3) => {
    const ry = d.y < center.y ? EYE_RY * EYE_SQUASH : EYE_RY;
    const rho = Math.min(1, Math.hypot((d.x - center.x) / EYE_RX, (d.y - center.y) / ry));
    return 0.99 + EYE_H * beadProfile(rho) - 0.003;
  };
}

/* ------------------------------------------------------------------ */
/* Assemblaggio                                                        */
/* ------------------------------------------------------------------ */

export function buildPupoRosa(quality: Quality): PupoModel {
  // Sotto il pelo: la "pelle", si intravede tra i ciuffi e dà profondità
  const bodyMat = new THREE.MeshStandardMaterial({
    name: "pelle",
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  });
  // Bianco dell'occhio: smalto lucido; il grigio sfumato verso il bordo è nei colori dei vertici
  const eyeMat = new THREE.MeshPhysicalMaterial({
    name: "sclera",
    vertexColors: true,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    // spinto un filo indietro nel depth buffer: la pupilla resta sempre davanti
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  // Pupilla: nera e piena, con il riflesso a mezzaluna dipinto nella texture.
  // La stessa texture fa da emissiva: il riflesso resta leggibile anche in ombra.
  const pupilMap = pupilTexture();
  const pupilMat = new THREE.MeshPhysicalMaterial({
    name: "pupilla-nera",
    map: pupilMap,
    emissiveMap: pupilMap,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0.35,
    // poco riflesso d'ambiente: il nero resta pieno, la luce la fa la mezzaluna
    roughness: 0.55,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.15,
  });
  // Bocca: giallo caldo, plastica morbida satinata; la fessura del sorriso è nei colori dei vertici
  const mouthMat = new THREE.MeshPhysicalMaterial({
    name: "bocca-gialla",
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
  });
  const root = new THREE.Group();
  const head = new THREE.Group();
  root.add(head);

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
  const fur = createFur(quality);
  head.add(body, fur.mesh);
  const meshes: THREE.Mesh[] = [body];

  const skin = () => 0.99;

  const eyes: EyeRig[] = EYES.map((eye) => {
    const eyeGeo = buildDome(eye, EYE_RX, EYE_RY, EYE_H, beadProfile, skin, quality.eye, EYE_SQUASH);
    // bianco come una pallina: pieno in alto, un'ombra grigia morbida verso il basso
    // e sul bordo (dove l'occhio affonda nel pelo)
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
      const below = Math.max(0, -dy) * THREE.MathUtils.smoothstep(rho, 0.35, 1);
      tmp.copy(white).lerp(edge, Math.min(1, rim * 0.55 + below * 0.45));
      shade.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    eyeGeo.setAttribute("color", new THREE.BufferAttribute(shade, 3));

    // pupille appena sopra il centro: sguardo dolce (la direzione verso l'utente la dà la scena)
    const irisCenter = eye.clone().add(new THREE.Vector2(0, 3.5 * PX));
    const irisSegs: [number, number] = [Math.ceil(quality.eye[0] * 0.7), Math.ceil(quality.eye[1] * 0.7)];
    const onEye = eyeSurface(eye);
    // la pupilla sta appena sopra il bianco: quando ruota per guardare non ci sprofonda dentro
    // cupoletta un po' bombata, come la pupilla di plastica di un pupazzo
    const irisGeo = buildDome(irisCenter, IRIS_RX, IRIS_RY, 0.022, (r) => (1 - r ** 4) ** 0.6, onEye, irisSegs);

    // Sistema locale sul centro dell'occhio: le animazioni (battito, sguardo) lavorano lì
    const n = frontToDir(eye.x, eye.y);
    const origin = n.clone().multiplyScalar(0.99 + EYE_H);
    const xAxis = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const yAxis = n.clone().cross(xAxis);
    const frame = new THREE.Matrix4().makeBasis(xAxis, yAxis, n).setPosition(origin);
    const inverse = frame.clone().invert();
    for (const g of [eyeGeo, irisGeo]) g.applyMatrix4(inverse);

    const rig = new THREE.Group();
    frame.decompose(rig.position, rig.quaternion, rig.scale);
    const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
    const pupil = new THREE.Group();
    const irisMesh = new THREE.Mesh(irisGeo, pupilMat);
    pupil.add(irisMesh);
    rig.add(eyeMesh, pupil);
    head.add(rig);
    meshes.push(eyeMesh, irisMesh);
    return { rig, pupil };
  });

  // la bocca affonda per metà nel pelo, orientato come la superficie della testa
  const mouthDir = frontToDir(MOUTH.x, MOUTH.y);
  const mouth = new THREE.Mesh(buildBeak(), mouthMat);
  mouth.position.copy(mouthDir).multiplyScalar(1.0 + BEAK_SIZE.z * 0.45);
  mouth.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mouthDir);
  head.add(mouth);
  meshes.push(mouth);

  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;
  }

  const dispose = () => {
    for (const m of meshes) m.geometry.dispose();
    for (const mat of [bodyMat, eyeMat, pupilMat, mouthMat]) mat.dispose();
    pupilMap?.dispose();
    fur.mesh.geometry.dispose();
    fur.mesh.material.dispose();
  };

  // raggio della sfera che passa per bordo e sommità della perlina
  const eyeCurvature = (EYE_RX * EYE_RX + EYE_H * EYE_H) / (2 * EYE_H);

  return { root, head, fur: fur.uniforms, eyes, eyeCurvature, meshes: [...meshes, fur.mesh], dispose };
}

/* ------------------------------------------------------------------ */
/* Pelo                                                                */
/* ------------------------------------------------------------------ */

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
function createFur(quality: Quality) {
  const { shells, seg } = quality.fur;
  const geometry = new THREE.SphereGeometry(1, seg[0], seg[1]);

  const uniforms: FurUniforms & Record<string, { value: unknown }> = {
    uFlow: { value: new THREE.Vector3(0, -0.4, 0) },
    uTime: { value: 0 },
    uShells: { value: shells },
    uLength: { value: FUR_LENGTH },
    uDensity: { value: 105 },
    uEyes: { value: EYES.map((e) => new THREE.Vector2(e.x, e.y)) },
    uEyeR: { value: new THREE.Vector2(EYE_RX, EYE_RY) },
    uEyeSquash: { value: EYE_SQUASH },
    uCheeks: { value: CHEEKS },
    uCheekR: { value: CHEEK_R },
    uBlush: { value: new THREE.Color("#ff7fbf") },
    uMouth: { value: MOUTH },
    uMouthR: { value: MOUTH_R },
    uTop: { value: new THREE.Color(PALETTE.top) },
    uMiddle: { value: new THREE.Color(PALETTE.middle) },
    uBottom: { value: new THREE.Color(PALETTE.bottom) },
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
        uniform float uTime;
        varying float vFurH;
        varying vec3 vFurDir;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // altezza del guscio: 0 alla radice, 1 in punta
        vFurH = (float(gl_InstanceID) + 1.0) / uShells;
        vFurDir = normalize(position);
        // ciuffetto: sulla sommità il pelo è più lungo
        float tuft = 1.0 + 0.8 * smoothstep(0.78, 0.99, position.y);
        // ondeggiare lento e morbido, diverso per zona
        vec3 sway = vec3(
          sin(uTime * 1.3 + position.y * 4.0),
          sin(uTime * 1.1 + position.x * 5.0) * 0.5,
          cos(uTime * 1.2 + position.z * 4.0)
        ) * 0.16;
        // le punte si piegano (curva quadratica): radice ferma, punta libera
        float bend = vFurH * vFurH;
        transformed += (normal * vFurH + (uFlow + sway) * bend) * uLength * tuft;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uDensity;
        uniform vec2 uEyes[2];
        uniform vec2 uEyeR;
        uniform float uEyeSquash;
        uniform vec2 uCheeks[2];
        uniform float uCheekR;
        uniform vec3 uBlush;
        uniform vec2 uMouth;
        uniform float uMouthR;
        uniform vec3 uTop;
        uniform vec3 uMiddle;
        uniform vec3 uBottom;
        varying float vFurH;
        varying vec3 vFurDir;

        vec3 furHash(vec3 p) {
          p = fract(p * vec3(0.1031, 0.1030, 0.0973));
          p += dot(p, p.yxz + 33.33);
          return fract((p.xxy + p.yxx) * p.zyx);
        }`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        // --- un pelo per cella 3D ---
        vec3 cellP = vFurDir * uDensity;
        vec3 cell = floor(cellP);
        vec3 rnd = furHash(cell);
        vec3 center = 0.2 + 0.6 * rnd;
        float dist = length(fract(cellP) - center);
        // lunghezze diverse e assottigliamento verso la punta
        float strandLen = 0.55 + 0.45 * rnd.x;
        float radius = 0.64 * (1.0 - vFurH / strandLen) * (0.7 + 0.3 * rnd.z);

        // --- intorno agli occhi il pelo è corto: gli occhi restano scoperti ---
        float eyeMask = 1.0;
        if (vFurDir.z > 0.0) {
          for (int i = 0; i < 2; i++) {
            // maschera spostata in alto: sotto, il pelo delle guance sale sul bordo
            // dell'occhio e lo "schiaccia" un po', come quando si sorride
            vec2 q = vFurDir.xy - uEyes[i] - vec2(0.0, 0.035);
            q /= vec2(uEyeR.x, q.y < 0.0 ? uEyeR.y * uEyeSquash : uEyeR.y);
            float e = length(q);
            eyeMask = min(eyeMask, smoothstep(0.98, 1.3, e));
          }
          // pelo corto anche intorno alla bocca
          eyeMask = min(eyeMask, 0.25 + 0.75 * smoothstep(uMouthR * 0.9, uMouthR * 1.9, length(vFurDir.xy - uMouth)));
        }

        if (vFurH > strandLen * eyeMask || dist > radius) discard;`,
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
            blush = max(blush, 1.0 - smoothstep(0.0, uCheekR, length(vFurDir.xy - uCheeks[i])));
          }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, uBlush, blush * 0.7);
        // occlusione: radici appena più scure, punte chiare; piccola variazione per pelo
        float furAO = mix(0.68, 1.04, pow(vFurH / strandLen, 0.7));
        diffuseColor.rgb *= furAO * (0.94 + 0.12 * rnd.y);`,
      );
  };
  material.customProgramCacheKey = () => "pupo-fur-v6";

  const mesh = new THREE.InstancedMesh(geometry, material, shells);
  // tutti i gusci hanno matrice identità: lo spostamento lo fa lo shader
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  // l'ombra la proietta già il corpo: i gusci la renderebbero decine di volte più costosa
  mesh.castShadow = false;
  mesh.name = "pelo";

  return { mesh, uniforms: uniforms as FurUniforms };
}
