import * as THREE from "three";
import { CLR, type PortalPlace } from "./config";
import { mesh } from "./kit";
import { createRoom, type RoomSpec } from "./Room";
import type { Wordmark } from "./wordmark";

/*
 * Lavori: una stanza dello stesso bianco della pagina, con in fondo la scritta Portfolio, che si
 * legge già dal prato: alla prima O manca il pupo. Lui ci rotola davanti; poi arriva l'HTML
 * (componente Works), con la stessa scritta che parte da qui e si fa grande, e lui va al suo posto.
 */

/** Dove sta la scritta: centro e larghezza. Sui telefoni in alto, sopra agli archi davanti */
const TITLE = (portrait: boolean) =>
  portrait ? { y: 3.15, z: -6.8, wide: 4.9 } : { y: 1.35, z: -6.8, wide: 5.5 };

export const PORTFOLIO = (portrait: boolean): RoomSpec => ({
  dest: "lavori",
  stop: portrait ? [-1.6, -4.6] : [-1.8, -5],
  view: portrait
    ? { pos: [0, 4.7, 3.6], target: [0, 2.2, -8.6], fov: 50 }
    : { pos: [0, 3.7, 2.5], target: [0, 1.75, -8.6], fov: 40 },
});

export function createRoomPortfolio(
  place: PortalPlace,
  environment: THREE.Texture | null,
  lowPower: boolean,
  portrait: boolean,
  wordmark: Wordmark | null,
) {
  /** la riga di testo, senza il margine della texture: gli angoli servono a chi la insegue */
  const line = new THREE.Object3D();
  let drawn: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null =
    null;
  const room = createRoom(
    { dest: "lavori", back: CLR.bg, place },
    {
      key: "#fff6ec",
      keyPower: 2.7,
      keyFrom: [-5.5, 8.5, 6],
      fill: "#dcd2ff",
      fillPower: 0.7,
      env: 0.5,
    },
    environment,
    lowPower,
    ({ add }) => {
      // il pavimento si vede solo dove c'è l'ombra del pupo
      const floor = mesh(
        new THREE.PlaneGeometry(26, 16),
        new THREE.ShadowMaterial({ color: CLR.ink, opacity: 0.16 }),
        [0, 0, -5],
        [-Math.PI / 2, 0, 0],
      );
      floor.castShadow = false;
      add(floor);
      if (!wordmark) return;
      const { y, z, wide } = TITLE(portrait);
      const em = wide / wordmark.wide;
      drawn = new THREE.Mesh(
        new THREE.PlaneGeometry(
          wide + 2 * wordmark.pad * em,
          em * (1 + 2 * wordmark.pad),
        ),
        new THREE.MeshBasicMaterial({
          map: wordmark.texture,
          transparent: true,
          depthWrite: false,
          toneMapped: false, // lo stesso inchiostro della pagina
        }),
      );
      drawn.position.set(0, y, z);
      line.position.copy(drawn.position);
      line.scale.set(wide / 2, em / 2, 1);
      add(drawn, line);
    },
  );
  return Object.assign(room, {
    line: wordmark ? line : null,
    /** la scritta disegnata sparisce quando c'è quella vera: 0 niente, 1 piena */
    showTitle(k: number) {
      if (!drawn) return;
      drawn.visible = k > 0;
      drawn.material.opacity = k;
    },
  });
}
