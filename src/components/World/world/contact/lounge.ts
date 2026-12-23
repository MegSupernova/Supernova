import * as THREE from "three";
import type { EyeRig } from "../../../Pupo/Pupo.model";
import { box, extrude, glaze, merge, mesh, tube } from "../kit";
import { BRUSH_GLSL } from "./PaintedSea";

/*
 * Il pupo al sole, in Contatti: la sdraio di legno col materassino a righe e gli occhiali
 * neri. Chi si siede e quando lo decide CharacterController; qui ci sono misure e forme.
 * Misure in raggi del pupo.
 */

export const LOUNGE = {
  /** dalla fermata al posto sulla sdraio: più in là, verso il mare (coordinate del portale) */
  away: -2.3,
  /** altezza della seduta */
  seat: 0.46,
  /** da che parte guarda (0 = verso chi guarda, π = le spalle): verso il sole, ma di tre
   *  quarti, così un po' di viso si vede */
  yaw: 1.12,
  /** il viso è girato un filo di più verso chi guarda rispetto alla sdraio */
  glance: 0.2,
  /** quanto si appoggia all'indietro */
  lean: 0.2,
};

const BACK = 0.86; // inclinazione dello schienale (rad)
const WIDTH = 2.3;
const FOOT = 1.95; // dalla seduta ai piedi
const BACK_L = 1.95;
const PAD = 0.17; // spessore del materassino
/** piega tra seduta e schienale: il pupo (raggio 1) tocca tutti e due */
const HINGE = -1.02 * Math.tan(BACK / 2);

/**
 * La sdraio è dipinta come il mare: stessi colori e stessa grana, niente luci della stanza.
 * Le facce rivolte al cielo prendono la carta, quelle in ombra il lilla; le righe hanno
 * l'orlo che si scioglie e il colore non è mai steso uguale.
 */
function paint(kind: "cloth" | "wood", bed: THREE.Object3D) {
  const uniforms = {
    /** dal mondo alla sdraio */
    uInv: { value: new THREE.Matrix4() },
    uPupo: { value: new THREE.Vector3() },
    uEye: { value: new THREE.Vector3() },
    uGrain: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 uInv;
      varying vec3 vPos, vNor;
      void main() {
        mat4 m = uInv * modelMatrix;
        vPos = (m * vec4(position, 1.0)).xyz;
        vNor = mat3(m) * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPupo, uEye;
      uniform float uGrain;
      varying vec3 vPos, vNor;
      ${BRUSH_GLSL}
      void main() {
        vec3 n = normalize(vNor);
        // velature nello spazio della sdraio: il colore si raccoglie e si dirada
        vec2 q = vPos.xz + vPos.y * vec2(0.7, -0.9);
        float pool = wash(q * 1.5 + 4.0);
        float lit = 0.5 + 0.5 * dot(n, normalize(vec3(-0.35, 0.85, 0.4)));
        vec3 c;
        ${
          kind === "cloth"
            ? /* glsl */ `
        c = mix(CREAM, BLUSH, 0.5 * smoothstep(0.45, 0.75, pool));
        float u = (vPos.x / ${WIDTH.toFixed(2)} + 0.5) * 13.0 + 0.32 * (noise(q * 3.1) - 0.5);
        float band = abs(mod(u - 0.5, 2.0) - 1.0);
        vec3 ink = mix(BLUE, DEEP, smoothstep(0.35, 0.65, wash(q * 2.3 + 17.0)));
        ink = mix(ink, LILAC, 0.45 * smoothstep(0.5, 0.78, wash(q * 1.9 + 31.0)));
        c = mix(c, ink, 0.92 * smoothstep(0.66, 0.36, band) * smoothstep(0.9, 0.5, abs(n.x)));
        c = mix(c, mix(LILAC, c * LILAC, 0.55), 0.75 * smoothstep(0.75, 0.2, lit));`
            : /* glsl */ `
        c = mix(PEACH, CORAL, 0.25 + 0.5 * smoothstep(0.35, 0.7, pool));
        c = mix(c, HONEY, 0.35 * smoothstep(0.5, 0.75, wash(q * 2.7 + 9.0)));
        c = mix(c, mix(LILAC, c * LILAC, 0.6), 0.7 * smoothstep(0.8, 0.25, lit));`
        }
        // sotto al pupo un'ombra di lilla e blu, morbida
        vec2 d = vPos.xz - uPupo.xz;
        float shade = exp(-dot(d, d) / 0.8) * step(0.2, n.y);
        c = mix(c, mix(LILAC, BLUE, 0.35), 0.55 * shade);
        // di taglio il colore si scioglie nella carta
        float rim = 1.0 - abs(dot(n, normalize(uEye - vPos)));
        c = mix(c, CREAM, 0.4 * smoothstep(0.55, 1.0, rim));
        gl_FragColor = vec4(grain(c, uGrain), 1.0);
      }`,
  });
  const sync: THREE.Mesh["onBeforeRender"] = (renderer, _scene, camera) => {
    uniforms.uInv.value.copy(bed.matrixWorld).invert();
    uniforms.uPupo.value.set(0, 0, 0).applyMatrix4(uniforms.uInv.value);
    uniforms.uEye.value
      .setFromMatrixPosition(camera.matrixWorld)
      .applyMatrix4(uniforms.uInv.value);
    uniforms.uGrain.value = Math.max(1, renderer.getPixelRatio() * 0.75);
    material.uniformsNeedUpdate = true;
  };
  return (g: THREE.BufferGeometry, at?: [number, number, number]) => {
    const m = mesh(g, material, at);
    m.onBeforeRender = sync;
    return m;
  };
}

const pad = (length: number) => box(WIDTH, PAD, length, 0.08, 4);

/** Sdraio: guarda verso z+, il pupo siede sopra l'origine */
export function createSunbed() {
  const bed = new THREE.Group();
  const wood = paint("wood", bed);
  const cloth = paint("cloth", bed);
  const top = LOUNGE.seat - PAD; // piano di legno
  const side = WIDTH / 2 - 0.02;

  /* telaio basso: due longheroni che proseguono dietro, gambe corte, doghe */
  const frame: THREE.BufferGeometry[] = [];
  const add = (
    g: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => frame.push(g.rotateX(rx).translate(x, y, z));
  const rear = -1.9;
  for (const s of [-1, 1]) {
    add(
      box(0.12, 0.15, FOOT - rear, 0.03),
      s * side,
      top - 0.075,
      (FOOT + rear) / 2,
    );
    for (const z of [FOOT - 0.22, rear + 0.2])
      add(box(0.13, top, 0.15, 0.03), s * (side - 0.01), top / 2, z);
  }
  for (const z of [FOOT - 0.06, 1.2, 0.5, -0.2, rear + 0.06])
    add(box(WIDTH - 0.1, 0.07, 0.14, 0.02), 0, top - 0.05, z);
  bed.add(wood(merge(frame)));
  const seatL = FOOT - HINGE;
  bed.add(cloth(pad(seatL), [0, LOUNGE.seat - PAD / 2, HINGE + seatL / 2]));

  /* schienale: ruota sulla piega */
  const back = new THREE.Group();
  back.position.set(0, LOUNGE.seat, HINGE);
  back.rotation.x = BACK;
  back.add(cloth(pad(BACK_L), [0, -PAD / 2, -BACK_L / 2]));
  const slats: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1])
    slats.push(
      box(0.1, 0.12, BACK_L + 0.06, 0.03).translate(
        s * (side - 0.03),
        -PAD - 0.06,
        -BACK_L / 2,
      ),
    );
  for (let i = 0; i < 5; i++)
    slats.push(
      box(WIDTH - 0.16, 0.06, 0.15, 0.02).translate(
        0,
        -PAD - 0.04,
        -0.2 - i * 0.4,
      ),
    );
  back.add(wood(merge(slats)));
  bed.add(back);

  /* puntelli: dallo schienale al telaio */
  const at = 1.25;
  const py = LOUNGE.seat + Math.sin(BACK) * at - 0.2;
  const pz = HINGE - Math.cos(BACK) * at - 0.1;
  const len = Math.hypot(py - top, pz - rear - 0.25);
  const props = [-1, 1].map((s) =>
    box(0.08, len, 0.08, 0.02)
      .rotateX(-Math.atan2(pz - rear - 0.25, -(py - top)) + Math.PI)
      .translate(s * (side - 0.14), (py + top) / 2, (pz + rear + 0.25) / 2),
  );
  bed.add(wood(merge(props)));
  return bed;
}

/** Contorno di una lente: tonda sotto, più larga e piena in alto */
function lens(w: number, h: number) {
  const s = new THREE.Shape();
  const x = w / 2;
  const y = h / 2;
  s.moveTo(0, y);
  s.bezierCurveTo(x * 0.75, y, x, y * 0.95, x, y * 0.45);
  s.bezierCurveTo(x, -y * 0.55, x * 0.62, -y, 0, -y);
  s.bezierCurveTo(-x * 0.62, -y, -x, -y * 0.55, -x, y * 0.45);
  s.bezierCurveTo(-x, y * 0.95, -x * 0.75, y, 0, y);
  return s;
}

/** Occhiali da sole neri, nello spazio della testa: una lente davanti a ogni occhio */
export function createSunglasses(eyes: EyeRig[]) {
  const group = new THREE.Group();
  const black = glaze("#0f0c14", 0.24);
  const glass = glaze("#08070b", 0.06);
  const W = 0.76;
  const H = 0.76;
  const frames: THREE.BufferGeometry[] = [];
  const glasses: THREE.BufferGeometry[] = [];
  const at = (rig: THREE.Object3D, x: number, y: number, z: number) => {
    const p = new THREE.Vector3(x, y, z)
      .applyQuaternion(rig.quaternion)
      .add(rig.position);
    return [p.x, p.y, p.z] as [number, number, number];
  };
  const around = (angle: number, y: number, r: number) =>
    [Math.sin(angle) * r, y, Math.cos(angle) * r] as [number, number, number];
  for (const { rig } of eyes) {
    rig.updateMatrix();
    const s = Math.sign(rig.position.x); // lato
    const place = (g: THREE.BufferGeometry, z: number) =>
      g
        .translate(0, -0.03, z)
        .applyMatrix4(
          new THREE.Matrix4().compose(
            rig.position,
            rig.quaternion,
            new THREE.Vector3(1, 1, 1),
          ),
        );
    frames.push(place(extrude(lens(W, H), 0.09, 0.03, 20), 0));
    glasses.push(
      place(extrude(lens(W - 0.13, H - 0.13), 0.04, 0.015, 20), 0.065),
    );
    // stanghetta: dal bordo della lente gira intorno alla testa, dentro al pelo
    frames.push(
      tube(
        [
          at(rig, s * (W / 2 - 0.03), 0.14, 0.05),
          around(s * 0.92, 0.3, 1.2),
          around(s * 1.35, 0.3, 1.16),
          around(s * 1.8, 0.22, 1.1),
          around(s * 2.05, 0.1, 1),
        ],
        0.04,
        40,
        10,
      ),
    );
  }
  const [a, b] = eyes.map(({ rig }) =>
    at(rig, -Math.sign(rig.position.x) * (W / 2 - 0.05), 0.12, 0.07),
  );
  frames.push(tube([a, [0, a[1] + 0.05, a[2] + 0.05], b], 0.045, 16, 10));
  group.add(mesh(merge(frames), black), mesh(merge(glasses), glass));
  group.visible = false;
  return {
    group,
    materials: [black, glass] as THREE.Material[],
    /** 0 tolti, 1 sugli occhi: scendono dall'alto e si posano con un piccolo rimbalzo */
    wear(k: number) {
      group.visible = k > 0;
      if (!k) return;
      const c = 1.4;
      const t = k - 1;
      const e = 1 + (c + 1) * t * t * t + c * t * t;
      group.position.set(0, (1 - e) * 1.1, (1 - e) * 0.35);
      group.rotation.x = (1 - e) * -0.35;
      group.scale.setScalar(Math.min(1, 0.35 + k * 1.6));
    },
  };
}
