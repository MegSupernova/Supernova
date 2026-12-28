import * as THREE from "three";
import type { Destination, PortalPlace } from "./config";
import { disposeTree } from "./kit";
import { STENCIL } from "./PortalSystem";
import type { StopPoint } from "./WorldPath";

/*
 * Base di una stanza: luci sue, materiali che si disegnano solo dentro la propria apertura,
 * dettagli secondari accesi avvicinandosi. Coordinate del portale: soglia a z = 0, la
 * stanza va verso z negativa, il pavimento è a y = 0 come il prato.
 *
 * Ogni stanza ha una THREE.Scene sua solo per avere luci sue (in three.js le luci valgono
 * per tutta la scena); sta nello stesso spazio, con la stessa camera e lo stesso pupo.
 * Le luci sono sempre quattro direzionali di cui una con ombre, come sul prato: così il
 * pupo passa da un ambiente all'altro senza ricompilare gli shader.
 */

export interface RoomView {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** schermo alto: proporzioni sotto cui il campo si allarga (0.5 se manca) */
  fit?: number;
}

/** Un posto a sedere (la sdraio, il divanetto), in coordinate del portale */
export interface Seat {
  at: [number, number];
  height: number;
  /** da che parte guarda da seduto (0 = verso la porta) */
  yaw: number;
  /** quanto si appoggia all'indietro */
  lean: number;
  /** altezza del salto per salirci */
  hop: number;
  /** da seduto mette gli occhiali da sole */
  shades?: boolean;
}

export interface RoomSpec {
  dest: Destination;
  /** dove si ferma il pupo */
  stop: StopPoint;
  /** dove si siede, con un salto dalla fermata */
  seat?: Seat;
  /** camera una volta dentro */
  view: RoomView;
}

export interface RoomLights {
  key: string;
  keyPower: number;
  keyFrom: [number, number, number];
  fill: string;
  fillPower: number;
  env: number;
  /** quanto è grande la stanza che si vede (angoli opposti): fin lì arrivano le ombre */
  reach?: [THREE.Vector3Tuple, THREE.Vector3Tuple];
}

export interface Room {
  dest: Destination;
  scene: THREE.Scene;
  /** segue l'origine mobile del mondo (vedi WorldDirector) */
  offset: THREE.Group;
  /** colore dietro alle pareti */
  back: string;
  update: (state: {
    time: number;
    dt: number;
    /** 0 lontano, 1 dentro */
    near: number;
    /** evidenziata: la luce interna sale appena */
    focus: number;
    /** il pupo è nella stanza: le ombre si aggiornano a ogni frame */
    live: boolean;
    still: boolean;
  }) => void;
  /** Prima di disegnare la stanza da dentro: il riflesso dello specchio */
  before:
    | ((renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) => void)
    | null;
  /** gli oggetti che rispondono al clic: sagome invisibili, per nome */
  things: Map<string, THREE.Mesh>;
  /** cosa fa la stanza quando si tocca un oggetto (le piante si muovono) */
  poke: (id: string) => void;
  dispose: () => void;
}

type Update = (time: number, near: number, still: boolean) => void;

/**
 * Il riquadro della mappa d'ombra visto dalla luce. Ciò che resta fuori non fa ombra, e chi sta a
 * metà la fa tagliata: per questo si misura sugli angoli della stanza.
 */
export function shadowFrame(
  from: THREE.Vector3Tuple,
  target: THREE.Vector3,
  reach?: RoomLights["reach"],
) {
  if (!reach)
    return new THREE.Box2(new THREE.Vector2(-8, -8), new THREE.Vector2(8, 8));
  const eye = new THREE.Vector3(...from);
  const toLight = new THREE.Matrix4()
    .lookAt(eye, target, new THREE.Vector3(0, 1, 0))
    .setPosition(eye)
    .invert();
  const box = new THREE.Box2();
  const p = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    p.set(
      reach[i & 1][0],
      reach[(i >> 1) & 1][1],
      reach[(i >> 2) & 1][2],
    ).applyMatrix4(toLight);
    box.expandByPoint(new THREE.Vector2(p.x, p.y));
  }
  return box;
}

export async function createRoom(
  spec: { dest: Destination; back: string; place: PortalPlace },
  lights: RoomLights,
  environment: THREE.Texture | null,
  lowPower: boolean,
  build: (api: {
    add: (...objects: THREE.Object3D[]) => void;
    /** elementi secondari: compaiono avvicinandosi, quando sono ancora piccoli a schermo */
    detail: (...objects: THREE.Object3D[]) => void;
    /** animazioni dell'ambiente */
    onUpdate: (fn: Update) => void;
    /** un disegno in più, prima di quello della stanza */
    onBefore: (
      fn: (
        renderer: THREE.WebGLRenderer,
        scene: THREE.Scene,
        camera: THREE.PerspectiveCamera,
      ) => void,
    ) => void;
    /** un oggetto da cliccare: la scatola che lo contiene, un po' abbondante */
    thing: (
      id: string,
      size: [number, number, number],
      at: [number, number, number],
      onPoke?: () => void,
    ) => void;
    onDispose: (fn: () => void) => void;
  }) => void | Promise<void>,
): Promise<Room> {
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = lights.env;
  const offset = new THREE.Group();
  const content = new THREE.Group();
  content.position.set(spec.place.x, 0, spec.place.z);
  content.rotation.y = spec.place.rot;
  offset.add(content);
  scene.add(offset);

  const details = new THREE.Group();
  content.add(details);
  const updates: Update[] = [];
  const ends: (() => void)[] = [];
  let before: Room["before"] = null;
  const things: Room["things"] = new Map();
  const pokes = new Map<string, () => void>();
  await build({
    add: (...o) => content.add(...o),
    detail: (...o) => details.add(...o),
    onUpdate: (fn) => updates.push(fn),
    onBefore: (fn) => {
      before = (renderer, camera) => fn(renderer, scene, camera);
    },
    thing(id, size, at, onPoke) {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(...size));
      hit.position.set(...at);
      hit.visible = false; // il raggio la trova lo stesso
      content.add(hit);
      things.set(id, hit);
      if (onPoke) pokes.set(id, onPoke);
    },
    onDispose: (fn) => ends.push(fn),
  });

  /* ---------- luci ---------- */
  const target = new THREE.Object3D();
  target.position.set(0, 0.6, -5.4);
  content.add(target);
  const light = (
    color: string,
    power: number,
    from: [number, number, number],
  ) => {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(...from);
    l.target = target;
    content.add(l);
    return l;
  };
  const key = light(lights.key, lights.keyPower, lights.keyFrom);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lowPower ? 1024 : 2048);
  const cam = key.shadow.camera;
  const frame = shadowFrame(lights.keyFrom, target.position, lights.reach);
  cam.left = frame.min.x;
  cam.right = frame.max.x;
  cam.bottom = frame.min.y;
  cam.top = frame.max.y;
  cam.near = 1;
  cam.far = 32;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  // le ombre della stanza sono ferme: si ridisegnano solo quando serve
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  const fill = light(lights.fill, lights.fillPower, [6, 3, 4]);
  light("#ffffff", 0.5, [0, 8, 2]);
  light(lights.fill, 0.35, [-6, 2, 3]);

  /* ---------- disegno solo dentro l'apertura ---------- */
  content.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of [o.material].flat() as THREE.Material[]) {
      m.stencilWrite = true;
      m.stencilRef = STENCIL[spec.dest];
      m.stencilFunc = THREE.EqualStencilFunc;
    }
  });

  let detailOn = -1;
  return {
    dest: spec.dest,
    scene,
    offset,
    back: spec.back,
    update({ time, near, focus, live, still }) {
      const on = near > 0.12 ? 1 : 0;
      if (on !== detailOn) {
        detailOn = on;
        details.visible = !!on;
        key.shadow.needsUpdate = true;
      }
      key.shadow.autoUpdate = live;
      // l'origine del mondo si muove col pupo: la matrice dell'ombra va tenuta al passo
      // anche quando la mappa non si ridisegna
      if (!live) {
        offset.updateMatrixWorld();
        key.shadow.updateMatrices(key);
      }
      key.intensity = lights.keyPower * (1 + 0.14 * focus);
      fill.intensity = lights.fillPower * (1 + 0.3 * focus);
      for (const fn of updates) fn(time, near, still);
    },
    before,
    things,
    poke: (id) => pokes.get(id)?.(),
    dispose() {
      for (const fn of ends) fn();
      disposeTree(content);
      key.dispose();
    },
  };
}
