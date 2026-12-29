import * as THREE from "three";
import { GROOM_GLSL } from "./Pupo.groom";

const PX = 1 / 160;
const svgToFront = (x: number, y: number) =>
  new THREE.Vector2((x - 160) * PX, -(y - 160) * PX);

const EYES = [svgToFront(104, 138), svgToFront(216, 138)];
const EYE_RX = 47 * PX;
const EYE_RY = 52 * PX;
const EYE_SQUASH = 0.95;
const squashAt = (sinA: number, squash: number) =>
  1 - (1 - squash) * Math.max(0, -sinA) ** 2;
const EYE_LID = { low: 0.86, bulge: 0.24 };
const LID_ROUND = 0.5;
const lidAt = (x: number) => -EYE_LID.low + EYE_LID.bulge * (1 - x * x);
const EYE_UP = { top: 0.88 };
const upAt = (x: number) => EYE_UP.top * Math.sqrt(Math.max(0, 1 - x * x));
function lidReach(cosA: number, sinA: number) {
  const open = (x: number, y: number) => y > lidAt(x) && y < upAt(x);
  if (open(cosA, sinA)) return 1;
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const m = (lo + hi) / 2;
    if (open(m * cosA, m * sinA)) lo = m;
    else hi = m;
  }
  return lo;
}
const EYE_H = 0.19;
const IRIS_RX = 22.5 * PX;
const IRIS_RY = 24 * PX;
const PUPIL_SCALE = 1.18;

const PALETTE = { top: "#86C5FF", middle: "#C2A6F7", bottom: "#FFAFD8" };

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

const CHEEKS = [
  new THREE.Vector2(-0.55, -0.22),
  new THREE.Vector2(0.55, -0.22),
];
const CHEEK_R = 0.24;

const CHEEK_LIFT_GLSL = /* glsl */ `
  uniform vec2 uSmile;
  uniform vec2 uCheeks[2];
  vec3 cheekLift(vec3 p) {
    vec3 d = normalize(p);
    vec3 off = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec2 c = uCheeks[i] + vec2(-sign(uCheeks[i].x) * 0.06, 0.08);
      float w = 1.0 - smoothstep(0.0, 0.36, length(d.xy - c));
      w = w * w * (3.0 - 2.0 * w);
      vec3 up = vec3(0.0, 1.0, 0.0) - d * d.y;
      off += (d * 0.028 + up * 0.03) * w * uSmile[i];
    }
    return p + off * smoothstep(0.0, 0.35, d.z);
  }
`;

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
  fur: { shells: number; seg: [number, number]; strandMap: number };
}

export const QUALITY_HIGH: Quality = {
  body: [128, 96],
  eye: [36, 112],
  fur: { shells: 56, seg: [96, 64], strandMap: 512 },
};
export const QUALITY_LOW: Quality = {
  body: [80, 56],
  eye: [22, 72],
  fur: { shells: 28, seg: [64, 44], strandMap: 384 },
};

const FUR_LENGTH = 0.12;

export interface EyeRig {
  rig: THREE.Group;
  setGaze: (rotation: THREE.Quaternion) => void;
}

export interface FurUniforms {
  uGroom: { value: THREE.Texture | null };
  uFlow: { value: THREE.Vector3 };
  uTime: { value: number };
  uStatic: { value: number };
  uFurSpec: { value: THREE.Vector2 };
  uSmile: { value: THREE.Vector2 };
}

export interface PupoModel {
  root: THREE.Group;
  head: THREE.Group;
  fur: FurUniforms;
  eyes: EyeRig[];
  eyeCurvature: number;
  setSmile: (left: number, right: number) => void;
  setFloor: (worldY: number) => void;
  meshes: THREE.Mesh[];
  /** ridisegna le texture nate sulla scheda grafica */
  bake: () => void;
  dispose: () => void;
}

const frontToDir = (x: number, y: number, out = new THREE.Vector3()) =>
  out.set(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))).normalize();

const beadProfile = (rho: number) => Math.max(0, 1 - rho ** 2) ** 0.5;

function buildDome(
  center: THREE.Vector2,
  rx: number,
  ry: number,
  height: number,
  profile: (rho: number) => number,
  base: (d: THREE.Vector3) => number,
  [rings, seg]: [number, number],
  squashBottom = 1,
  lid = false,
) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const d = new THREE.Vector3();

  for (let i = 0; i <= rings; i++) {
    const rho = 1 - (1 - i / rings) ** 1.6;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const reach = lid ? lidReach(Math.cos(a), Math.sin(a)) : 1;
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

function pupilTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const c = size / 2;

  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, "#26262b");
  base.addColorStop(0.55, "#1a1a1e");
  base.addColorStop(1, "#0c0c0f");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";

  ctx.filter = "blur(14px)";
  ctx.strokeStyle = "rgba(150,152,160,0.35)";
  ctx.lineWidth = c * 0.16;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.8, -Math.PI * 0.12, Math.PI * 0.22);
  ctx.stroke();

  ctx.filter = "blur(18px)";
  ctx.strokeStyle = "rgba(205,208,216,0.7)";
  ctx.lineWidth = c * 0.3;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.66, Math.PI * 1.02, Math.PI * 1.45);
  ctx.stroke();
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

export function buildPupo(
  quality: Quality,
  renderer: THREE.WebGLRenderer,
): PupoModel {
  const bodyMat = new THREE.MeshStandardMaterial({
    name: "pelle",
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  });
  const pupilMap = pupilTexture();
  const eyeCurvature = (EYE_RX * EYE_RX + EYE_H * EYE_H) / (2 * EYE_H);
  const createEyeMaterial = () => {
    const uniforms = {
      uPupilMap: { value: pupilMap },
      uPupilRot: { value: new THREE.Matrix3() },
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
          vec3 pupilDir = transpose(uPupilRot) * normalize(vEyeLocal + vec3(0.0, 0.0, uCurvature));
          vec2 pupilQ = pupilDir.xy / uPupilSize;
          float pupilR = length(pupilQ);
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

  const smileUniforms = {
    uSmile: { value: new THREE.Vector2() },
    uCheeks: { value: CHEEKS },
  };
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
    const smileGeo = dome(true);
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
    bake: fur.bake,
    dispose,
  };
}

const STRAND_DENSITY = 105;

function bakeStrandMap(
  renderer: THREE.WebGLRenderer,
  target: THREE.WebGLCubeRenderTarget,
) {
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
}

function createFur(
  quality: Quality,
  renderer: THREE.WebGLRenderer,
  smile: { value: THREE.Vector2 },
  floor: { uFloorY: { value: number }; uHeadInv: { value: THREE.Matrix4 } },
) {
  const { shells, seg, strandMap: mapSize } = quality.fur;
  const strandMap = new THREE.WebGLCubeRenderTarget(mapSize, {
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const bake = () => bakeStrandMap(renderer, strandMap);
  bake();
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
    uFurSpec: { value: new THREE.Vector2(0.6, 1.2) },
  };

  const material = new THREE.MeshStandardMaterial({
    name: "pelo",
    color: "#ffffff",
    roughness: 0.92,
    metalness: 0,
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
        vFurH = (float(gl_InstanceID) + 1.0) / uShells;
        vFurDir = normalize(position);
        transformed = cheekLift(transformed);
        float tuft = 1.0 + 0.8 * smoothstep(0.78, 0.99, vFurDir.y);
        vec3 sway = vec3(
          sin(uTime * 1.3 + position.y * 4.0),
          sin(uTime * 1.1 + position.x * 5.0) * 0.5,
          cos(uTime * 1.2 + position.z * 4.0)
        ) * 0.16;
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
        float bend = vFurH * vFurH;
        vec4 groom = textureLod(uGroom, octEncode(vFurDir), 0.0);
        vec3 comb = groom.rgb - normal * dot(groom.rgb, normal);
        float combLen = length(comb);
        float lay = min(0.95, combLen + 0.3 * groom.a);
        comb = combLen > 1e-4 ? comb * (lay / combLen) : vec3(0.0);
        vec3 lie = normal * sqrt(1.0 - lay * lay);
        float layBend = mix(bend, vFurH, lay);
        vec3 flow = uFlow * standUp + frizz * 0.9 * max(stat, 0.0);
        transformed += (lie * vFurH + (flow + sway) * bend + comb * layBend) * uLength * tuft * fluff;
        transformed = floorPress(transformed);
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
        float gFurTip = 1.0;
`,
      )
      .replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>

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
        vec4 strand = texture(uStrandMap, vFurDir);
        float dist = strand.r * 1.5;
        vec3 rnd = strand.gab;
        float groomAmt = length(vGroom);
        if (groomAmt > 0.02) {
          vec3 alt = normalize(vFurDir - vGroom * (rnd.y - 0.5) * 0.04 * vFurH * vFurH);
          strand = texture(uStrandMap, alt);
          dist = strand.r * 1.5;
          rnd = strand.gab;
        }
        float strandLen = 0.55 + 0.45 * rnd.x;

        float eyeMask = 1.0;
        float contact = 0.0;
        if (vFurDir.z > 0.0) {
          for (int i = 0; i < 2; i++) {
            vec2 q = vFurDir.xy - uEyes[i] - vec2(0.0, 0.035);
            vec2 qs = q / vec2(uEyeR.x, q.y < 0.0 ? uEyeR.y * uEyeSquash : uEyeR.y);
            q /= uEyeR;
            float sm = uSmile[i];
            float lid = -mix(1.4, uEyeLid.x, sm) + uEyeLid.y * sm * (1.0 - q.x * q.x);
            float e = max(length(qs), 1.0 + (lid + 0.14 * sm - q.y) * 1.2);
            vec2 qu = (vFurDir.xy - uEyes[i]) / uEyeR;
            float up = mix(1.4, uEyeUp * sqrt(max(0.0, 1.0 - qu.x * qu.x)), sm);
            e = max(e, 1.0 + (qu.y - up + 0.1 * sm) * 1.2);
            eyeMask = min(eyeMask, smoothstep(0.98, 1.3, e));
            contact = max(contact, 1.0 - smoothstep(1.0, 1.45, e));
          }
        }

        strandLen *= eyeMask;
        float radius = 0.64 * (1.0 - vFurH / max(strandLen, 1e-3)) * (0.7 + 0.3 * rnd.z);
        if (vFurH > strandLen || dist > radius) discard;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 coat = mix(uBottom, uMiddle, smoothstep(-0.45, 0.2, vFurDir.y));
        coat = mix(coat, uTop, smoothstep(0.15, 0.75, vFurDir.y));
        diffuseColor.rgb *= coat;
        float blush = 0.0;
        if (vFurDir.z > 0.0) {
          for (int i = 0; i < 2; i++) {
            blush = max(blush, (1.0 - smoothstep(0.0, uCheekR, length(vFurDir.xy - uCheeks[i])))
              * (1.0 + 0.25 * uSmile[i]));
          }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, uBlush, min(blush * 0.7, 0.88));
        float furAO = mix(0.68, 1.04, pow(vFurH / max(strandLen, 1e-3), 0.7));
        gFurTip = smoothstep(0.15, 1.0, vFurH / max(strandLen, 1e-3)) * (1.0 - 0.8 * contact);
        diffuseColor.rgb *= furAO * (0.94 + 0.12 * rnd.y);
        diffuseColor.rgb *= 1.0 - 0.35 * contact * (1.0 - vFurH / max(strandLen, 1e-3));`,
      );
  };
  material.customProgramCacheKey = () => "pupo-fur-v15";

  const mesh = new THREE.InstancedMesh(geometry, material, shells);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = "pelo";

  return { mesh, uniforms: uniforms as FurUniforms, strandMap, bake };
}
