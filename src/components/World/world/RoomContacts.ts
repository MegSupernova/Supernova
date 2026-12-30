import type * as THREE from "three";
import type { PortalPlace } from "./config";
import { createSunbed, LOUNGE } from "./contact/lounge";
import { createPaintedSea } from "./contact/PaintedSea";
import { pace } from "./kit";
import { createRoom, type RoomSpec } from "./Room";

export const CONTACTS = (portrait: boolean): RoomSpec => ({
  dest: "contatti",
  seat: {
    at: portrait ? [0, -4.3 + LOUNGE.away] : [0.2, -3.4 + LOUNGE.away],
    height: LOUNGE.seat,
    yaw: LOUNGE.yaw - LOUNGE.glance,
    lean: LOUNGE.lean,
    hop: 1,
    shades: true,
  },
  stop: portrait ? [0, -4.3] : [0.2, -3.4],
  view: portrait
    ? {
        pos: [0, 3, 5.2 + LOUNGE.away],
        target: [0, -0.3, -8 + LOUNGE.away],
        fov: 58,
      }
    : {
        pos: [2.5, 2.7, 6 + LOUNGE.away],
        target: [2.5, 2.1, -7 + LOUNGE.away],
        fov: 38,
      },
});

export function createRoomContacts(
  place: PortalPlace,
  back: string,
  environment: THREE.Texture | null,
  lowPower: boolean,
  portrait: boolean,
) {
  return createRoom(
    { dest: "contatti", back, place },
    {
      key: "#ffe6d2",
      keyPower: 1.9,
      keyFrom: [5, 8, 5],
      fill: "#d9d4ff",
      fillPower: 0.9,
      env: 0.55,
    },
    environment,
    lowPower,
    async ({ add, onUpdate }) => {
      const [x, z] = CONTACTS(portrait).stop;
      const spot = { x, z: z + LOUNGE.away, yaw: LOUNGE.yaw };
      const sea = createPaintedSea(place, portrait, spot);
      add(sea.mesh);
      await pace();
      const bed = createSunbed();
      bed.position.set(spot.x, 0, spot.z);
      bed.rotation.y = spot.yaw;
      add(bed);
      onUpdate(sea.update);
    },
  );
}
