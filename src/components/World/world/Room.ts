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
}

export interface RoomSpec {
  dest: Destination;
  /** dove si ferma il pupo */
  stop: StopPoint;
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
  dispose: () => void;
}

export function createRoom(
  spec: { dest: Destination; back: string; place: PortalPlace },
  lights: RoomLights,
  environment: THREE.Texture | null,
  lowPower: boolean,
  build: (api: {
    add: (...objects: THREE.Object3D[]) => void;
    /** elementi secondari: compaiono avvicinandosi, quando sono ancora piccoli a schermo */
    detail: (...objects: THREE.Object3D[]) => void;
    /** animazioni dell'ambiente */
    onUpdate: (fn: (time: number, near: number) => void) => void;
  }) => void,
): Room {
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
  const updates: ((time: number, near: number) => void)[] = [];
  build({
    add: (...o) => content.add(...o),
    detail: (...o) => details.add(...o),
    onUpdate: (fn) => updates.push(fn),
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
  cam.left = cam.bottom = -8;
  cam.right = cam.top = 8;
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
    update({ time, near, focus, live }) {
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
      for (const fn of updates) fn(time, near);
    },
    dispose() {
      disposeTree(content);
      key.dispose();
    },
  };
}
