import type * as THREE from "three";
import type { PortalPlace } from "./config";
import { createSunbed, LOUNGE } from "./contact/lounge";
import { createPaintedSea } from "./contact/PaintedSea";
import { createRoom, type RoomSpec } from "./Room";

/*
 * Contatti — non una stanza ma un altro mondo: oltre la porta gialla il mare diventa un
 * dipinto (contact/PaintedSea.ts). Il pupo resta com'è, con una luce più morbida.
 * Il pannello coi contatti è HTML (World.astro), lo apre contact/panel.ts.
 */

export const CONTACTS = (portrait: boolean): RoomSpec => ({
  dest: "contatti",
  // da desktop il pupo sta a sinistra: da destra entra il pannello coi contatti. Su telefono il
  // pannello sale dal basso, quindi il pupo resta nella metà alta.
  seat: {
    at: portrait ? [0, -4.3 + LOUNGE.away] : [0.2, -3.4 + LOUNGE.away],
    height: LOUNGE.seat,
    yaw: LOUNGE.yaw - LOUNGE.glance,
    lean: LOUNGE.lean,
    hop: 1,
    shades: true,
  },
  // La camera inquadra la sdraio, un salto più in là della fermata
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
    ({ add, onUpdate }) => {
      const [x, z] = CONTACTS(portrait).stop;
      const spot = { x, z: z + LOUNGE.away, yaw: LOUNGE.yaw };
      const sea = createPaintedSea(place, portrait, spot);
      add(sea.mesh);
      const bed = createSunbed();
      bed.position.set(spot.x, 0, spot.z);
      bed.rotation.y = spot.yaw;
      add(bed); // sempre: si vede già dalla porta, insieme alla sua ombra
      onUpdate(sea.update);
    },
  );
}
