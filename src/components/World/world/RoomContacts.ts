import * as THREE from "three";
import { CLR, type PortalPlace } from "./config";
import {
  box,
  clay,
  cylinder,
  extrude,
  glaze,
  lathe,
  mesh,
  roundedRect,
  tube,
} from "./kit";
import { createRoom, type RoomSpec } from "./Room";

/*
 * Contatti — stanza predisposta: architettura, luce, punto d'arrivo e camera ci sono; la
 * scenografia definitiva no, va scelta. Dentro ci sono i plastici delle proposte, in scala
 * su piedistalli, per valutarle nel loro ambiente (vedi docs/mondo.md):
 *   A  la busta   B  la cabina   C  la cassetta   D  il filo
 * Scelta la direzione, si toglie `maquettes` e si costruisce quella a grandezza vera.
 */

export const CONTACTS = (portrait: boolean): RoomSpec => ({
  dest: "contatti",
  stop: portrait ? [0, -4.3] : [0, -4.6],
  view: portrait
    ? { pos: [0, 4.9, 3.4], target: [0, 1.9, -8], fov: 52 }
    : { pos: [0, 3.9, 3], target: [0, 1.75, -8], fov: 41 },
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
      key: "#fff0d2",
      keyPower: 2.5,
      keyFrom: [5, 9, 6],
      fill: "#ffe1c4",
      fillPower: 0.7,
      env: 0.45,
    },
    environment,
    lowPower,
    ({ add, onUpdate }) => {
      /* ---------- una stanza tonda: si sta in cerchio, come quando si parla ---------- */
      const wall = new THREE.CylinderGeometry(8.6, 8.6, 10, 72, 1, true);
      add(
        mesh(
          wall,
          clay("#ffe3a3", 0.95, { side: THREE.BackSide }),
          [0, 5, -4.6],
        ),
        mesh(
          cylinder(8.6, 8.6, 0.1, 72),
          clay("#fff3d4", 0.8),
          [0, -0.05, -4.6],
        ),
        mesh(
          cylinder(4.9, 4.9, 0.05, 72),
          clay("#ffd9e8", 0.95),
          [0, 0.02, -5.4],
        ),
      );
      add(
        mesh(
          new THREE.TorusGeometry(8.5, 0.12, 12, 96),
          clay(CLR.white, 0.6),
          [0, 0.1, -4.6],
          [Math.PI / 2, 0, 0],
        ),
      );

      const spots: [number, number][] = portrait
        ? [
            [-1.55, -7],
            [1.55, -7],
            [-1.5, -9.4],
            [1.5, -9.4],
          ]
        : [
            [-4.2, -7.2],
            [-1.5, -8.6],
            [1.5, -8.6],
            [4.2, -7.2],
          ];
      const heights = portrait ? [1.2, 1.2, 2.7, 2.7] : [1.35, 1.7, 1.7, 1.35];
      const maquettes = [envelope(), booth(), mailbox(), stringPhone()];
      maquettes.forEach((m, i) => {
        const [x, z] = spots[i];
        const h = heights[i];
        add(
          mesh(cylinder(0.95, 1.02, h, 56), clay(CLR.white, 0.7), [
            x,
            h / 2,
            z,
          ]),
          mesh(
            cylinder(0.97, 0.97, 0.07, 56),
            clay([CLR.blush, CLR.sky, CLR.violet, CLR.yellow][i], 0.5),
            [x, h + 0.03, z],
          ),
        );
        m.position.set(x, h + 0.07, z);
        m.scale.setScalar(portrait ? 0.92 : 1.12);
        m.userData.face = Math.atan2(-x, 6);
        m.rotation.y = m.userData.face as number;
        add(m);
      });
      onUpdate((time, near) => {
        maquettes.forEach((m, i) => {
          m.rotation.y =
            (m.userData.face as number) +
            Math.sin(time * 0.5 + i * 1.4) * 0.22 * near;
        });
      });
    },
  );
}

/** A — la busta: aperta, col messaggio che esce */
function envelope() {
  const g = new THREE.Group();
  const paper = clay(CLR.pink, 0.75);
  const front = new THREE.Shape();
  front.moveTo(-0.75, 0);
  front.lineTo(0.75, 0);
  front.lineTo(0.75, 0.95);
  front.lineTo(0, 0.42);
  front.lineTo(-0.75, 0.95);
  front.closePath();
  const flap = new THREE.Shape();
  flap.moveTo(-0.75, 0);
  flap.lineTo(0.75, 0);
  flap.lineTo(0, 0.68);
  flap.closePath();
  g.add(
    mesh(
      extrude(roundedRect(1.5, 0.95, 0.04, 0), 0.05, 0.015),
      clay("#ff8fc4", 0.8),
      [0, 0, -0.16],
    ),
    mesh(extrude(front, 0.06, 0.018), paper, [0, 0, 0.1]),
    mesh(
      extrude(flap, 0.05, 0.015),
      clay("#ff9ccb", 0.8),
      [0, 0.95, -0.16],
      [-0.3, 0, 0],
    ),
    mesh(
      extrude(roundedRect(1.2, 1.1, 0.05, 0), 0.04, 0.012),
      clay(CLR.white, 0.8),
      [0, 0.45, -0.03],
      [0, 0, 0.05],
    ),
  );
  for (const [i, w] of [0.8, 0.62, 0.7].entries())
    g.add(
      mesh(
        box(w, 0.06, 0.03, 0.02),
        clay(i ? CLR.lilac : CLR.violet),
        [-0.06 + (w - 0.8) / 2, 1.35 - i * 0.17, 0.02],
        [0, 0, 0.05],
      ),
    );
  return g;
}

/** B — la cabina: una stanza nella stanza, con la cornetta protagonista */
function booth() {
  const g = new THREE.Group();
  const frame = clay(CLR.sky, 0.45);
  for (const x of [-0.48, 0.48])
    for (const z of [-0.4, 0.4])
      g.add(mesh(cylinder(0.055, 0.055, 1.62, 18), frame, [x, 0.86, z]));
  g.add(
    mesh(box(1.14, 0.1, 0.98, 0.04), frame, [0, 0.05, 0]),
    mesh(box(1.2, 0.2, 1.04, 0.09), frame, [0, 1.74, 0]),
    mesh(box(0.92, 1.5, 0.04, 0.02), clay("#dff0ff", 0.4), [0, 0.86, -0.4]),
  );
  const phone = new THREE.Group();
  phone.position.set(0, 0.92, 0);
  phone.rotation.z = 0.5;
  const red = glaze(CLR.blush, 0.3);
  phone.add(
    mesh(
      tube(
        [
          [-0.36, -0.06, 0],
          [-0.24, 0.14, 0],
          [0, 0.2, 0],
          [0.24, 0.14, 0],
          [0.36, -0.06, 0],
        ],
        0.075,
        40,
        16,
      ),
      red,
    ),
    mesh(cylinder(0.15, 0.12, 0.13, 28), red, [-0.37, -0.1, 0]),
    mesh(cylinder(0.15, 0.12, 0.13, 28), red, [0.37, -0.1, 0]),
  );
  const coil: [number, number, number][] = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const a = t * Math.PI * 2 * 9;
    coil.push([
      -0.3 + Math.cos(a) * 0.05 + t * 0.1,
      0.62 - t * 0.5,
      Math.sin(a) * 0.05 + 0.02,
    ]);
  }
  g.add(phone, mesh(tube(coil, 0.014, 260, 6), clay(CLR.ink, 0.6)));
  return g;
}

/** C — la cassetta: bocca grande e bandierina su, c'è posta */
function mailbox() {
  const g = new THREE.Group();
  const body = new THREE.Shape();
  body.moveTo(-0.42, 0);
  body.lineTo(0.42, 0);
  body.lineTo(0.42, 0.42);
  body.absarc(0, 0.42, 0.42, 0, Math.PI, false);
  body.closePath();
  const violet = clay(CLR.violet, 0.45);
  g.add(
    mesh(cylinder(0.09, 0.12, 0.8, 24), clay(CLR.cream, 0.7), [0, 0.4, 0]),
    mesh(extrude(body, 1.2, 0.05, 24), violet, [0, 0.76, -0.62]),
    mesh(
      extrude(body, 0.03, 0.01, 24).scale(0.84, 0.84, 1),
      clay("#3c2a80", 0.9),
      [0, 0.8, 0.57],
    ),
    mesh(box(0.05, 0.5, 0.05, 0.02), clay(CLR.yellow, 0.5), [0.48, 1.32, 0.05]),
    mesh(box(0.05, 0.2, 0.32, 0.03), clay(CLR.yellow, 0.5), [0.48, 1.52, 0.18]),
  );
  for (const [i, c] of [CLR.white, CLR.pink, CLR.sky].entries())
    g.add(
      mesh(
        box(0.62, 0.05, 0.42, 0.015),
        clay(c, 0.8),
        [0.03 * i, 0.9 + i * 0.09, 0.68 + i * 0.05],
        [0.12, 0.14 * (i - 1), 0],
      ),
    );
  return g;
}

/** D — il filo: due barattoli e uno spago, il modo più semplice di parlarsi */
function stringPhone() {
  const g = new THREE.Group();
  const can = (color: string) => {
    const c = new THREE.Group();
    c.add(
      mesh(
        lathe([
          [0, 0],
          [0.27, 0],
          [0.29, 0.03],
          [0.27, 0.07],
          [0.27, 0.2],
          [0.285, 0.23],
          [0.27, 0.26],
          [0.27, 0.4],
          [0.285, 0.43],
          [0.27, 0.46],
          [0.27, 0.6],
          [0.29, 0.63],
          [0.25, 0.63],
          [0.25, 0.06],
          [0, 0.06],
        ]),
        glaze(color, 0.35, { side: THREE.DoubleSide }),
      ),
    );
    return c;
  };
  const a = can(CLR.blush);
  a.position.set(-0.42, 0.3, 0.25);
  a.rotation.set(1.25, 0, 0.45);
  const b = can(CLR.sky);
  b.position.set(0.38, 0.82, -0.1);
  b.rotation.set(1.2, 0, -0.5);
  g.add(
    a,
    b,
    mesh(
      cylinder(0.05, 0.05, 0.75, 14),
      clay(CLR.cream, 0.7),
      [0.38, 0.36, -0.14],
    ),
    mesh(
      tube(
        [
          [-0.42, 0.3, 0.2],
          [-0.6, 0.35, -0.2],
          [-0.2, 0.1, -0.45],
          [0.2, 0.7, -0.45],
          [-0.1, 1.15, -0.25],
          [0.1, 1.0, -0.2],
          [0.38, 0.82, -0.12],
        ],
        0.018,
        120,
        8,
      ),
      clay(CLR.ink, 0.8),
    ),
  );
  return g;
}
