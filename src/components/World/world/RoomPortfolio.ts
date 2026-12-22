import * as THREE from "three";
import { CLR, type PortalPlace } from "./config";
import { box, CAP_HEIGHT, clay, extrude, glaze, letters3d, mesh } from "./kit";
import { createRoom, type RoomSpec } from "./Room";

/*
 * Lavori — PORTFOLIO in lettere vere, in piedi su un gradino, come una scenografia.
 * La prima O è il pupino: stesso spessore, stesso smusso e stessa linea di base delle
 * altre lettere, solo che ti guarda.
 *
 * Dopo questa stanza verrà la sezione coi progetti: la camera ha già un punto d'arrivo
 * suo (view) da cui lo scroll potrà proseguire. Per ora si ferma qui.
 */

export const PORTFOLIO = (portrait: boolean): RoomSpec => ({
  dest: "lavori",
  stop: portrait ? [0, -4.6] : [0, -5],
  view: portrait
    ? { pos: [0, 4.7, 3.6], target: [0, 2.2, -8.6], fov: 50 }
    : { pos: [0, 3.7, 2.5], target: [0, 1.75, -8.6], fov: 40 },
});

export function createRoomPortfolio(
  place: PortalPlace,
  back: string,
  environment: THREE.Texture | null,
  lowPower: boolean,
  portrait: boolean,
) {
  return createRoom(
    { dest: "lavori", back, place },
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
    ({ add, detail, onUpdate }) => {
      /* ---------- limbo da studio: pavimento e fondo in un'unica curva ---------- */
      const profile: THREE.Vector2[] = [new THREE.Vector2(1, 0)];
      const r = 2.2;
      const zBack = -12;
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * (Math.PI / 2);
        profile.push(
          new THREE.Vector2(zBack + r - Math.sin(a) * r, r - Math.cos(a) * r),
        );
      }
      profile.push(new THREE.Vector2(zBack, 11));
      const width = 26;
      const verts: number[] = [];
      const index: number[] = [];
      profile.forEach((p, i) => {
        verts.push(-width / 2, p.y, p.x, width / 2, p.y, p.x);
        if (i) {
          const k = i * 2;
          index.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
      });
      const cyc = new THREE.BufferGeometry();
      cyc.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      cyc.setIndex(index);
      cyc.computeVertexNormals();
      const limbo = mesh(cyc, clay("#e9e1ff", 0.95));
      limbo.castShadow = false;
      add(limbo);

      /* ---------- la scritta ---------- */
      const size = 1.72;
      const depth = 0.62;
      const bevel = 0.045;
      const ink = clay(CLR.ink, 0.42);
      const accents: Record<number, THREE.Material> = {
        7: clay(CLR.lilac, 0.5), // I
        8: glaze(CLR.yellow, 0.42), // ultima O
      };
      const word = new THREE.Group();
      const buddy = createBuddy(CAP_HEIGHT * size, depth, bevel);
      const rows = portrait ? ["PORT", "FOLIO"] : ["PORTFOLIO"];
      let index0 = 0;
      rows.forEach((row, line) => {
        const y = (rows.length - 1 - line) * 1.5;
        const list = letters3d(row, size, depth, bevel, {
          tracking: 0.05,
          skip: line === 0 ? 1 : -1,
          curveSegments: 14,
        });
        for (const [i, l] of list.entries()) {
          if (l.geometry) {
            word.add(mesh(l.geometry, accents[index0 + i] ?? ink, [l.x, y, 0]));
          } else {
            buddy.group.position.set(
              l.x + l.width / 2,
              y + (CAP_HEIGHT * size) / 2,
              0,
            );
            word.add(buddy.group);
          }
        }
        index0 += row.length;
      });
      const base = portrait ? 1.6 : 1.5;
      word.position.set(0, base, -8.9);
      if (!portrait) word.scale.setScalar(0.88);
      add(word);

      // gradini: la parola sta su un palco, sopra la testa del pupo
      const wide = portrait ? 5.6 : 10.4;
      add(
        mesh(box(wide, base, 1.7, 0.05), clay(CLR.white, 0.7), [
          0,
          base / 2,
          -8.7,
        ]),
        mesh(box(wide + 1, base * 0.5, 2.7, 0.05), clay("#f6f1ff", 0.7), [
          0,
          base * 0.25,
          -8.4,
        ]),
      );
      if (portrait)
        // la seconda riga regge la prima
        add(
          mesh(box(4.9, 0.09, 0.62, 0.03), clay(CLR.violet, 0.5), [
            0,
            base + 1.36,
            -8.59,
          ]),
        );

      // forme semplici ai lati: gli elementi con cui si impagina
      const cone = new THREE.ConeGeometry(0.62, 1.5, 48);
      const s = portrait ? 0.62 : 1;
      const shapes = [
        mesh(cone, clay(CLR.sky, 0.55), [-5.1 * s, 0.75, -6.7]),
        mesh(new THREE.SphereGeometry(0.42, 40, 28), clay(CLR.blush, 0.5), [
          -4.1 * s,
          0.42,
          -6.2,
        ]),
        mesh(
          new THREE.TorusGeometry(0.52, 0.2, 24, 56),
          clay(CLR.violet, 0.45),
          [4.6 * s, 0.72, -6.5],
          [0, -0.5, 0],
        ),
        mesh(
          box(0.85, 0.85, 0.85, 0.07),
          clay(CLR.pink, 0.6),
          [5.6 * s, 0.43, -6.9],
          [0, 0.5, 0],
        ),
      ];
      detail(...shapes);

      onUpdate((time, near) => buddy.update(time, near));
    },
  );
}

/**
 * Il pupino-lettera: un disco estruso come le altre lettere, coi colori del pupo e i suoi
 * occhi. Un filo più alto delle maiuscole, come ogni O (l'overshoot delle tonde).
 */
function createBuddy(cap: number, depth: number, bevel: number) {
  const group = new THREE.Group();
  const R = (cap / 2) * 1.07;
  const circle = new THREE.Shape();
  circle.absarc(0, 0, R, 0, Math.PI * 2, false);
  const body = extrude(circle, depth, bevel * 2.4, 48);
  const p = body.getAttribute("position");
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const top = new THREE.Color(CLR.sky);
  const mid = new THREE.Color(CLR.lilac);
  const low = new THREE.Color(CLR.pink);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / R;
    c.copy(low)
      .lerp(mid, THREE.MathUtils.smoothstep(y, -0.6, 0.1))
      .lerp(top, THREE.MathUtils.smoothstep(y, 0.1, 0.8));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  body.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  group.add(
    mesh(
      body,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    ),
  );
  const white = glaze("#ffffff", 0.2);
  const black = glaze(CLR.ink, 0.12);
  const cheek = clay(CLR.blush, 0.7);
  const pupils: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(1, 36, 24), white, [
      side * R * 0.37,
      R * 0.14,
      depth,
    ]);
    eye.scale.set(R * 0.31, R * 0.35, R * 0.17);
    const pupil = mesh(new THREE.SphereGeometry(1, 28, 20), black, [
      side * R * 0.33,
      R * 0.15,
      depth + R * 0.12,
    ]);
    pupil.scale.set(R * 0.17, R * 0.19, R * 0.085);
    pupils.push(pupil);
    const glint = mesh(
      new THREE.SphereGeometry(R * 0.045, 12, 10),
      new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      [side * R * 0.33 - R * 0.05, R * 0.23, depth + R * 0.195],
    );
    const blush = mesh(new THREE.SphereGeometry(1, 24, 12), cheek, [
      side * R * 0.62,
      -R * 0.27,
      depth - 0.01,
    ]);
    blush.scale.set(R * 0.14, R * 0.09, R * 0.025);
    group.add(eye, pupil, glint, blush);
  }
  return {
    group,
    /** lo sguardo scende sul pupo vero quando entra */
    update(time: number, near: number) {
      const down = THREE.MathUtils.smoothstep(near, 0.55, 1);
      pupils.forEach((m, i) => {
        const side = i ? 1 : -1;
        m.position.x =
          side * R * 0.33 + R * (0.05 * down + 0.012 * Math.sin(time * 0.7));
        m.position.y = R * (0.15 - 0.06 * down);
      });
    },
  };
}
