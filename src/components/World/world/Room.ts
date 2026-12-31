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
  /** sguardo orizzontale e inquadratura spostata: porte, finestre e mobili restano a piombo */
  upright?: boolean;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  fit?: number;
}

export interface Seat {
  at: [number, number];
  height: number;
  yaw: number;
  lean: number;
  hop: number;
  shades?: boolean;
}

export interface RoomSpec {
  dest: Destination;
  stop: StopPoint;
  seat?: Seat;
  view: RoomView;
}

export interface RoomLights {
  key: string;
  keyPower: number;
  keyFrom: [number, number, number];
  fill: string;
  fillPower: number;
  env: number;
  reach?: [THREE.Vector3Tuple, THREE.Vector3Tuple];
}

export interface Room {
  dest: Destination;
  scene: THREE.Scene;
  offset: THREE.Group;
  back: string;
  update: (state: {
    time: number;
    dt: number;
    near: number;
    focus: number;
    live: boolean;
    still: boolean;
    /** quanto ha girato la sedia col pupo sopra */
    spun: number;
  }) => void;
  before:
    | ((renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) => void)
    | null;
  things: Map<string, THREE.Mesh>;
  poke: (id: string) => void;
  leave: (id: string) => void;
  relight: (environment: THREE.Texture | null) => void;
  dispose: () => void;
}

type Update = (
  time: number,
  near: number,
  still: boolean,
  spun: number,
) => void;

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
    detail: (...objects: THREE.Object3D[]) => void;
    onUpdate: (fn: Update) => void;
    onBefore: (
      fn: (
        renderer: THREE.WebGLRenderer,
        scene: THREE.Scene,
        camera: THREE.PerspectiveCamera,
      ) => void,
    ) => void;
    thing: (
      id: string,
      size: [number, number, number],
      at: [number, number, number],
      onPoke?: () => void,
      onLeave?: () => void,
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
  const leaves = new Map<string, () => void>();
  await build({
    add: (...o) => content.add(...o),
    detail: (...o) => details.add(...o),
    onUpdate: (fn) => updates.push(fn),
    onBefore: (fn) => {
      before = (renderer, camera) => fn(renderer, scene, camera);
    },
    thing(id, size, at, onPoke, onLeave) {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(...size));
      hit.position.set(...at);
      hit.visible = false;
      content.add(hit);
      things.set(id, hit);
      if (onPoke) pokes.set(id, onPoke);
      if (onLeave) leaves.set(id, onLeave);
    },
    onDispose: (fn) => ends.push(fn),
  });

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
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  const fill = light(lights.fill, lights.fillPower, [6, 3, 4]);
  light("#ffffff", 0.5, [0, 8, 2]);
  light(lights.fill, 0.35, [-6, 2, 3]);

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
    relight(environment) {
      scene.environment = environment;
      key.shadow.needsUpdate = true;
    },
    dest: spec.dest,
    scene,
    offset,
    back: spec.back,
    update({ time, near, focus, live, still, spun }) {
      const on = near > 0.12 ? 1 : 0;
      if (on !== detailOn) {
        detailOn = on;
        details.visible = !!on;
        key.shadow.needsUpdate = true;
      }
      key.shadow.autoUpdate = live;
      if (!live) {
        offset.updateMatrixWorld();
        key.shadow.updateMatrices(key);
      }
      key.intensity = lights.keyPower * (1 + 0.14 * focus);
      fill.intensity = lights.fillPower * (1 + 0.3 * focus);
      for (const fn of updates) fn(time, near, still, spun);
    },
    before,
    things,
    poke: (id) => pokes.get(id)?.(),
    leave: (id) => leaves.get(id)?.(),
    dispose() {
      for (const fn of ends) fn();
      disposeTree(content);
      key.dispose();
    },
  };
}
