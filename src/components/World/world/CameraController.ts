import * as THREE from "three";
import {
  clamp,
  type Destination,
  mix,
  smooth,
  type WorldLayout,
} from "./config";
import type { RoomView } from "./Room";
import { portalToWorld, type WorldPath } from "./WorldPath";

/*
 * Camera: accompagna il pupo, non la guida l'utente. La posa dipende solo da dove si è:
 *   insieme   tre portali, il pupo davanti; si sposta appena verso quello scelto
 *   seguito   dietro al pupo, sulla stessa strada (così passa dalla porta anche lei)
 *   stanza    l'inquadratura della stanza
 * L'andata e il ritorno passano dalle stesse pose. Coordinate del mondo.
 */

export interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  /** apertura verticale in gradi */
  fov: number;
}

const newPose = (): CameraPose => ({
  pos: new THREE.Vector3(),
  target: new THREE.Vector3(),
  fov: 45,
});

/** Quanto sta indietro rispetto al pupo: lontana sul prato, vicina passando la porta */
const trailAt = (s: number, path: WorldPath) =>
  mix(6.4, 3.7, smooth(path.door * 0.45, path.length, s));

export function createCameraController(layout: () => WorldLayout) {
  const pose = newPose();
  const wide = newPose();
  const chase = newPose();
  const room = newPose();
  const pan = new THREE.Vector2();
  let inRoom = 0;

  const blend = (a: CameraPose, b: CameraPose, t: number) => {
    a.pos.lerp(b.pos, t);
    a.target.lerp(b.target, t);
    a.fov = mix(a.fov, b.fov, t);
  };

  return {
    pose,
    /** 0..1: quanto l'inquadratura è quella della stanza */
    get inRoom() {
      return inRoom;
    },
    /** la camera ha passato la soglia: da qui si vede solo la stanza */
    isInside: (s: number, path: WorldPath | null) =>
      !!path && (s - trailAt(s, path) > path.door - 0.22 || inRoom > 0.02),
    snap(value: number) {
      inRoom = value;
    },
    update(state: {
      dt: number;
      s: number;
      path: WorldPath | null;
      view: RoomView | null;
      /** arrivato: la camera si sistema sull'inquadratura della stanza */
      arrived: boolean;
      selected: Destination | null;
      aspect: number;
      still: boolean;
    }) {
      const { dt, s, path, view } = state;
      const l = layout();
      const pick = state.selected ? l.portals[state.selected] : null;
      pan.x = THREE.MathUtils.damp(
        pan.x,
        pick && !state.still ? pick.x : 0,
        3,
        dt,
      );
      pan.y = THREE.MathUtils.damp(pan.y, pick && !state.still ? 1 : 0, 3, dt);
      // schermi meno larghi del previsto: la camera arretra finché ci stanno i tre portali
      const back = l.portrait
        ? clamp((0.52 / state.aspect - 1) * 17, -6, 9)
        : Math.max(0, 1.5 / state.aspect - 1) * 13;
      wide.pos.set(...l.camera.pos);
      wide.pos.z += back;
      wide.pos.y += back * 0.22;
      wide.target.set(...l.camera.target);
      wide.pos.x += pan.x * 0.06;
      wide.pos.z -= pan.y * 0.5;
      wide.target.x += pan.x * 0.08;
      wide.fov = l.camera.fov;

      pose.pos.copy(wide.pos);
      pose.target.copy(wide.target);
      pose.fov = wide.fov;

      if (path) {
        const at = path.at(s - trailAt(s, path));
        const ahead = path.at(s + 2.6);
        const near = smooth(path.door * 0.3, path.door, s);
        chase.pos.set(at.x, mix(3.7, 2.45, near), at.z);
        chase.target.set(ahead.x, mix(1.2, 1.55, near), ahead.z);
        chase.fov = l.portrait ? 56 : 48;
        blend(pose, chase, smooth(0.2, path.door * 0.62, s));

        if (view) {
          const p = portalToWorld(path.place, view.pos[0], view.pos[2]);
          const t = portalToWorld(path.place, view.target[0], view.target[2]);
          room.pos.set(p.x, view.pos[1], p.z);
          room.target.set(t.x, view.target[1], t.z);
          // stanza su schermi stretti: più campo, non più distanza
          room.fov = clamp(
            view.fov * (l.portrait ? Math.max(1, 0.5 / state.aspect) : 1),
            30,
            72,
          );
          if (!l.portrait && state.aspect < 1.55) {
            const wideHalf = Math.tan((view.fov * Math.PI) / 360) * 1.55;
            room.fov = clamp(
              (Math.atan(wideHalf / state.aspect) * 360) / Math.PI,
              30,
              74,
            );
          }
        }
        const goal = state.arrived ? 1 : 0;
        inRoom += (goal - inRoom) * (1 - Math.exp(-(goal ? 2.1 : 5) * dt));
        if (Math.abs(goal - inRoom) < 0.002) inRoom = goal;
        blend(pose, room, inRoom * inRoom * (3 - 2 * inRoom));
      } else inRoom = 0;
    },
  };
}
