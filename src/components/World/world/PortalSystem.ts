import * as THREE from "three";
import {
  CLR,
  clamp,
  DESTINATIONS,
  type Destination,
  type PortalPlace,
  smooth,
} from "./config";
import {
  box,
  CAP_HEIGHT,
  clay,
  cylinder,
  disposeTree,
  extrude,
  instances,
  mesh,
  roundedRect,
  text3d,
} from "./kit";

/*
 * I tre portali: facciate vere, con lo spessore, ognuna con la sua architettura.
 *   Ciao!     una casetta ad arco, intonaco rosa e tenda a smerlo: si entra in casa
 *   Lavori    tre cornici sfalsate, come fogli e passe-partout: si entra in un progetto
 *   Contatti  un fumetto: si entra in una conversazione
 *
 * L'apertura è una finestra vera su una stanza vera (Room*): due maschere sulla soglia
 * scrivono lo stencil e azzerano la profondità, poi la stanza si disegna solo lì dentro.
 * Per questo l'interno può essere più grande della facciata.
 */

/** Numero scritto nello stencil per ogni apertura */
export const STENCIL: Record<Destination, number> = {
  ciao: 1,
  lavori: 2,
  contatti: 3,
};

const LABEL: Record<Destination, string> = {
  ciao: "Ciao!",
  lavori: "Lavori",
  contatti: "Contatti",
};

interface Architecture {
  opening: THREE.Shape;
  build: (group: THREE.Group) => void;
  sign: { y: number; z: number; plate: string };
  /** colore di fondo della stanza, dietro a tutto */
  back: string;
}

/*
 * Le facciate scendono sotto il prato, i fori un po' meno: così il foro sta tutto dentro
 * il contorno (se toccasse il bordo la triangolazione lo chiuderebbe) e l'architrave in
 * basso resta interrato.
 */
const HOLE = -0.25;
const BASE = -0.6;
const hole = (shape: THREE.Shape) => new THREE.Path(shape.getPoints(24));

function arch(w: number, h: number, y0 = 0) {
  const s = new THREE.Shape();
  const r = w / 2;
  s.moveTo(-r, y0);
  s.lineTo(r, y0);
  s.lineTo(r, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.lineTo(-r, y0);
  return s;
}

/** Cerchio tagliato dal pavimento: l'apertura del fumetto */
function bubbleOpening(r: number, cy: number, y0 = 0) {
  const a = Math.asin(Math.min(1, (cy - y0) / r));
  const s = new THREE.Shape();
  s.absarc(0, cy, r, -a, Math.PI + a, false);
  s.closePath();
  return s;
}

const ARCHITECTURE: Record<Destination, (tall: number) => Architecture> = {
  // up: in verticale si guarda più dall'alto, l'arco si alza per mostrare la scrivania
  ciao: (tall) => {
    const up = tall ? 1 : 0;
    const opening = arch(3.3, 3.7 + up);
    return {
      opening,
      back: "#ffdfe6",
      sign: { y: 5.35 + up, z: 0.75, plate: CLR.white },
      build(group) {
        const wall = arch(4.7, 4.65 + up, BASE);
        wall.holes.push(hole(arch(3.3, 3.7 + up, HOLE)));
        group.add(mesh(extrude(wall, 1.05, 0.12, 28), clay("#ff9fc6", 0.85)));
        // cornice chiara intorno all'apertura
        const trim = arch(3.62, 3.86 + up, BASE);
        trim.holes.push(hole(arch(3.3, 3.7 + up, HOLE)));
        group.add(
          mesh(extrude(trim, 0.16, 0.05, 28), clay(CLR.cream, 0.6), [0, 0, 1]),
        );
        // tenda a smerlo: spicchi alternati lungo la metà alta dell'arco
        const n = 9;
        const petals: Parameters<typeof instances>[2] = [];
        for (let i = 0; i < n; i++) {
          const a = Math.PI * (0.1 + (0.8 * (i + 0.5)) / n);
          petals.push({
            p: [Math.cos(a) * 1.98, 2.05 + up + Math.sin(a) * 1.98, 1.24],
            r: [0.35, 0, a - Math.PI / 2],
            s: [0.34, 0.5, 0.16],
            c: i % 2 ? CLR.cream : CLR.blush,
          });
        }
        group.add(
          instances(
            new THREE.SphereGeometry(1, 24, 16),
            clay("#ffffff", 0.7),
            petals,
          ),
        );
        // gradino e due vasi
        group.add(
          mesh(box(3.9, 0.12, 0.7, 0.05), clay(CLR.cream), [0, 0, 1.3]),
        );
        for (const x of [-2.1, 2.1]) {
          group.add(
            mesh(cylinder(0.27, 0.2, 0.42), clay("#f08f6c", 0.8), [
              x,
              0.21,
              1.5,
            ]),
            mesh(
              new THREE.IcosahedronGeometry(0.36, 3),
              clay("#7fbf8b", 0.95),
              [x, 0.68, 1.5],
            ),
          );
        }
      },
    };
  },
  // tall: sui telefoni è più alto e spunta sopra gli altri due, che gli stanno davanti
  lavori: (tall) => {
    // sugli schermi larghi è più largo: PORTFOLIO si deve leggere intero già dal prato
    const wide = tall ? 0 : 1.6;
    const opening = roundedRect(5.6 + wide, 3.9 + tall, 0.12, 0);
    return {
      opening,
      back: "#efe9ff",
      sign: { y: 5.75 + tall, z: 0.7, plate: CLR.white },
      build(group) {
        // tre cornici sfalsate: ogni strato è una revisione del precedente
        const frames: [number, number, number, number, number, string][] = [
          [7.2 + wide, 4.95 + tall, 0, 0, 0.5, CLR.violet],
          [6.9 + wide, 4.6 + tall, 0.16, 0.5, 0.42, CLR.sky],
          [6.36 + wide, 4.32 + tall, -0.08, 0.92, 0.36, CLR.white],
        ];
        for (const [w, h, x, z, d, color] of frames) {
          const outer = roundedRect(w, h - BASE, 0.14, BASE);
          // il foro resta allineato all'apertura anche se la cornice è spostata
          const inner = roundedRect(
            5.6 + wide,
            3.9 + tall - HOLE,
            0.12,
            HOLE,
          ).getPoints(12);
          outer.holes.push(
            new THREE.Path(inner.map((p) => new THREE.Vector2(p.x - x, p.y))),
          );
          group.add(mesh(extrude(outer, d, 0.04), clay(color, 0.6), [x, 0, z]));
        }
        // squadra e cerchio: i ferri del mestiere, grandi come sculture
        const tri = new THREE.Shape();
        tri.moveTo(0, 0);
        tri.lineTo(1.5, 0);
        tri.lineTo(0, 2.1);
        tri.closePath();
        const cut = new THREE.Path();
        cut.moveTo(0.3, 0.3);
        cut.lineTo(0.92, 0.3);
        cut.lineTo(0.3, 1.17);
        cut.closePath();
        tri.holes.push(cut);
        group.add(
          mesh(
            extrude(tri, 0.2, 0.04),
            clay(CLR.yellow, 0.55),
            [3.5 + wide / 2, 0, 1.25],
            [-0.06, -0.35, 0],
          ),
          mesh(new THREE.SphereGeometry(0.46, 40, 28), clay(CLR.blush, 0.5), [
            -3.75 - wide / 2,
            0.46,
            1.35,
          ]),
        );
      },
    };
  },
  contatti: () => {
    const opening = bubbleOpening(1.95, 1.62);
    return {
      opening,
      back: "#fff0c9",
      sign: { y: 5.0, z: 0.75, plate: CLR.white },
      build(group) {
        const outer = new THREE.Shape();
        // corpo tondo, con la codina del fumetto a terra
        const r = 2.55;
        const cy = 1.9;
        const a = Math.asin(cy / r);
        outer.moveTo(Math.cos(a) * r, BASE);
        outer.lineTo(Math.cos(a) * r, 0);
        outer.absarc(0, cy, r, -a, Math.PI + a - 0.5, false);
        outer.quadraticCurveTo(-2.55, 0.35, -3.05, 0);
        outer.lineTo(-3.05, BASE);
        outer.closePath();
        outer.holes.push(hole(bubbleOpening(1.95, 1.62, HOLE)));
        group.add(mesh(extrude(outer, 1.05, 0.14, 40), clay(CLR.yellow, 0.7)));
        const lip = bubbleOpening(2.12, 1.62, BASE * 0.7);
        lip.holes.push(hole(bubbleOpening(1.95, 1.62, HOLE)));
        group.add(
          mesh(extrude(lip, 0.14, 0.05, 40), clay(CLR.white, 0.5), [0, 0, 1]),
        );
        // tre puntini: qualcuno sta scrivendo
        for (let i = 0; i < 3; i++) {
          const dot = mesh(
            new THREE.SphereGeometry(0.2, 28, 20),
            clay([CLR.blush, CLR.lilac, CLR.sky][i], 0.45),
            [2.45 + i * 0.52, 0.2, 1.5 - i * 0.12],
          );
          dot.userData.bounce = i;
          group.add(dot);
        }
      },
    };
  },
};

export interface Portal {
  dest: Destination;
  /** al suo posto nel mondo (sale dalla terra all'apparizione) */
  group: THREE.Group;
  /** insegna: serve per appoggiarci il bottone HTML */
  sign: THREE.Object3D;
  /** mezza larghezza e mezza altezza dell'insegna */
  signHalf: [number, number];
  /** superfici cliccabili (facciata e apertura) */
  hit: THREE.Mesh[];
  back: string;
  /** 0..1: quanto è evidenziato */
  focus: number;
}

export function createPortalSystem(
  places: Record<Destination, PortalPlace>,
  portrait: boolean,
) {
  const group = new THREE.Group();
  const portals = {} as Record<Destination, Portal>;
  const signMats = {} as Record<
    Destination,
    { plate: THREE.MeshStandardMaterial; text: THREE.MeshStandardMaterial }
  >;
  const dots: THREE.Object3D[] = [];

  for (const dest of DESTINATIONS) {
    const place = places[dest];
    const arc = ARCHITECTURE[dest](portrait ? 1.7 : 0);
    const g = new THREE.Group();
    g.position.set(place.x, 0, place.z);
    g.rotation.y = place.rot;
    arc.build(g);
    g.traverse((o) => {
      if (o.userData.bounce !== undefined) dots.push(o);
    });
    const hit = [...g.children] as THREE.Mesh[];

    /* ---------- soglia: stencil, poi fondo e profondità azzerata ---------- */
    const openGeo = new THREE.ShapeGeometry(arc.opening, 32);
    const write = new THREE.Mesh(
      openGeo,
      new THREE.MeshBasicMaterial({
        transparent: true, // dopo il terreno (anche lui trasparente)
        colorWrite: false,
        depthWrite: false,
        stencilWrite: true,
        stencilRef: STENCIL[dest],
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilZPass: THREE.ReplaceStencilOp,
      }),
    );
    write.renderOrder = 100;
    const clearMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(arc.back) } },
      vertexShader:
        "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
          gl_FragDepth = 1.0;
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthFunc: THREE.AlwaysDepth,
      stencilWrite: true,
      stencilRef: STENCIL[dest],
      stencilFunc: THREE.EqualStencilFunc,
    });
    const reset = new THREE.Mesh(openGeo, clearMat);
    reset.renderOrder = 101;
    for (const m of [write, reset]) {
      m.position.z = 0.02;
      g.add(m);
    }
    hit.push(write);

    /* ---------- insegna ---------- */
    const size = 0.74;
    const text = text3d(LABEL[dest], size, 0.2, 0.025);
    text.computeBoundingBox();
    const tw = (text.boundingBox?.max.x ?? 1) - (text.boundingBox?.min.x ?? 0);
    const h = 1;
    const w = tw + 0.85;
    const plateMat = clay(arc.sign.plate, 0.45);
    const textMat = clay(CLR.ink, 0.5);
    signMats[dest] = { plate: plateMat, text: textMat };
    const sign = new THREE.Group();
    sign.position.set(0, arc.sign.y, arc.sign.z);
    sign.userData.y = arc.sign.y;
    sign.add(
      mesh(
        extrude(roundedRect(w, h, h / 2), 0.26, 0.08),
        plateMat,
        [0, 0, -0.26],
      ),
      mesh(text, textMat, [
        -(
          ((text.boundingBox?.max.x ?? 0) + (text.boundingBox?.min.x ?? 0)) /
          2
        ),
        (-CAP_HEIGHT * size) / 2,
        -0.06,
      ]),
    );
    // due perni: l'insegna è avvitata alla facciata, non sospesa
    for (const x of [-w * 0.26, w * 0.26])
      g.add(
        mesh(cylinder(0.055, 0.055, 1.1, 14), clay(CLR.ink, 0.5), [
          x,
          arc.sign.y - 0.75,
          arc.sign.z - 0.16,
        ]),
      );
    g.add(sign);
    group.add(g);
    portals[dest] = {
      dest,
      group: g,
      sign,
      signHalf: [w / 2, h / 2],
      hit,
      back: arc.back,
      focus: 0,
    };
  }

  const plateOn = new THREE.Color(CLR.violet);
  const textOn = new THREE.Color(CLR.white);
  const base = new THREE.Color();
  return {
    group,
    portals,
    /** rise: 0..1 per la salita dalla terra, sfalsata tra i tre */
    update(state: {
      dt: number;
      time: number;
      rise: number;
      selected: Destination | null;
      still: boolean;
    }) {
      const order: Destination[] = ["lavori", "ciao", "contatti"];
      order.forEach((dest, i) => {
        const p = portals[dest];
        const t = clamp((state.rise - i * 0.16) / 0.68, 0, 1);
        // sale e si posa: un filo oltre, poi giù
        const e = 1 - (1 - t) ** 4 * Math.cos(t * 2.4);
        p.group.position.y = -7.2 * (1 - e);
        p.group.visible = t > 0;
        const on = state.selected === dest ? 1 : 0;
        p.focus = THREE.MathUtils.damp(p.focus, on, 9, state.dt);
        p.sign.position.y =
          (p.sign.userData.y as number) + (state.still ? 0 : 0.12 * p.focus);
        p.sign.scale.setScalar(
          (1 + (state.still ? 0 : 0.07) * p.focus) * smooth(0.6, 1, t) || 1e-3,
        );
        const m = signMats[dest];
        m.plate.color.copy(base.set(CLR.white)).lerp(plateOn, p.focus);
        m.text.color.copy(base.set(CLR.ink)).lerp(textOn, p.focus);
      });
      for (const d of dots) {
        const k = d.userData.bounce as number;
        const wave = Math.sin(state.time * 3.2 - k * 0.7);
        d.position.y = 0.2 + (state.still ? 0 : Math.max(0, wave) ** 3 * 0.2);
      }
    },
    dispose: () => disposeTree(group),
  };
}

export type PortalSystem = ReturnType<typeof createPortalSystem>;
