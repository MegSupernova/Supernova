import * as THREE from "three";
import { createSprays, type SprayItems, sprayMesh } from "./climbers";
import { CLR, type Destination, random } from "./config";
import {
  type Breeze,
  blend,
  bougainvillea,
  ivyLeaf,
  join,
  plantMaterial,
  solid,
} from "./flora";
import { box, cylinder, lathe, tube } from "./kit";
import { clip, createMasonry, type Dice, outsideCircle } from "./masonry";

/*
 * Le tre porte, viste da chi arriva (z+): l'apertura è a z = 0, la porta le sta davanti.
 * Sono tutte la stessa architettura (`arcade`): due colonne, un giro di conci grandi e uno
 * sottile che lo borda, nella stessa pietra chiara, con l'edera.
 *   ciao!     l'arco, coi fiori bianchi
 *   lavori    lo stesso arco, più largo, dentro a un ponte con due staccionate
 *   contatti  l'arco, con la buganvillea
 */

interface Gate {
  opening: THREE.Shape;
  /** sagoma intera, per il clic */
  outline: THREE.Shape;
  parts: THREE.Object3D[];
  /** colore di fondo della stanza, dietro a tutto */
  back: string;
}
interface GateOptions {
  portrait: boolean;
  lowPower: boolean;
  breeze: Breeze;
}
type V3 = [number, number, number];

/** Quanto le porte scendono sotto il prato */
const BASE = -0.6;
/** Spessore dei conci, e del giro sottile che li borda */
const THICK = 0.52;
const RIM = 0.17;
const STONE = {
  stones: ["#f0dcb8", "#e6cda2", "#f6e8cd", "#dcc096", "#eed3ae"],
  damp: "#a98d74",
};
const MORTAR = "#d8bd97";
const IVY: [string, string, string] = ["#3f8560", "#76b06f", "#d3df8c"];
const LEAF = 0.23;

/** Arco a tutto sesto: larghezza e altezza in chiave */
function arch(w: number, h: number, y0 = 0) {
  const s = new THREE.Shape();
  const r = w / 2;
  s.moveTo(-r, y0);
  s.lineTo(r, y0);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.closePath();
  return s;
}

const tint = (a: string, b: string, t: number) =>
  new THREE.Color(...blend(a, b, t));

/* ---------- rampicanti sulla pietra ---------- */

/** Un tralcio: linea che sale sulla pietra, foglie fitte attorno, qualche fiore */
interface Vine {
  points: V3[];
  /** larghezza del fogliame, all'inizio e in punta */
  wide: [number, number];
  leaves: number;
  blooms: number;
}

function vines(
  list: Vine[],
  rnd: Dice,
  { lowPower, breeze }: GateOptions,
  flowers: string[],
) {
  const { around, pick, leaf, bloom } = createSprays(rnd);
  const leaves: SprayItems = [];
  const blooms: SprayItems = [];
  const stems: THREE.BufferGeometry[] = [];
  const at = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const v of list) {
    const line = new THREE.CatmullRomCurve3(
      v.points.map((p) => new THREE.Vector3(...p)),
    );
    stems.push(
      solid(tube(v.points, 0.035, 30, 5), () =>
        blend("#8a6a58", "#a98a6c", 0.4),
      ),
    );
    const spot = (t: number, lift: number) => {
      const w = v.wide[0] + (v.wide[1] - v.wide[0]) * t;
      // a cuscino: più spesso in mezzo
      const a = rnd() * 6.283;
      const r = Math.sqrt(rnd());
      line.getPoint(t, at);
      const bulge = Math.sqrt(1 - r * r) * w * 0.55;
      n.set(Math.cos(a) * r, Math.sin(a) * r, 0.65).normalize();
      at.x += Math.cos(a) * r * w;
      at.y += Math.sin(a) * r * w;
      at.z += bulge + lift;
      return 1 - r;
    };
    const count = Math.round(v.leaves / (lowPower ? 1.8 : 1));
    for (let i = 0; i < count; i++) {
      const inner = spot(rnd(), rnd() * 0.06);
      const lit = 0.3 + 0.4 * inner + 0.25 * n.y + around(0.25);
      const [dark, half, light] = IVY;
      leaf(
        leaves,
        at,
        n,
        LEAF * (lowPower ? 1.25 : 1) * (0.7 + rnd() * 0.6),
        lit < 0.5 ? tint(dark, half, lit * 2) : tint(half, light, lit * 2 - 1),
      );
    }
    // i fiori stanno a grappoli
    for (let i = 0; i < v.blooms; ) {
      spot(rnd(), 0.07);
      const [cx, cy, cz] = at.toArray();
      for (let k = 0; k < 6 && i < v.blooms; k++, i++) {
        at.set(cx + around(0.2), cy + around(0.17), cz + rnd() * 0.12);
        bloom(
          blooms,
          at,
          n,
          0.17 + rnd() * 0.07,
          new THREE.Color(pick(flowers)),
        );
      }
    }
  }
  const stem = new THREE.Mesh(
    join(stems),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
  );
  stem.castShadow = true;
  const out: THREE.Object3D[] = [
    stem,
    sprayMesh(
      ivyLeaf(),
      plantMaterial(breeze, 0.018, { rigid: true, roughness: 0.8 }),
      leaves,
      !lowPower,
    ),
  ];
  if (blooms.length)
    out.push(
      sprayMesh(
        bougainvillea(),
        plantMaterial(breeze, 0.018, { rigid: true, roughness: 0.7 }),
        blooms,
        false,
      ),
    );
  return out;
}

/* ---------- l'arco, uguale per tutte ---------- */

type Masonry = ReturnType<typeof createMasonry>;

/** Colonne, conci e soglia: raggio dell'apertura e altezza da cui parte la curva */
function arcade(masonry: Masonry, r: number, cy: number) {
  const outer = r + THICK;
  // il corpo di malta arriva fin sotto al giro sottile: tra una pietra e l'altra si vede lui,
  // mai quello che c'è dietro
  const top = outer + RIM - 0.06;
  const body = new THREE.Shape();
  body.moveTo(-outer + 0.06, BASE);
  body.lineTo(-outer + 0.06, cy - 0.1);
  body.lineTo(-top, cy - 0.1);
  body.lineTo(-top, cy);
  body.absarc(0, cy, top, Math.PI, 0, true);
  body.lineTo(top, cy - 0.1);
  body.lineTo(outer - 0.06, cy - 0.1);
  body.lineTo(outer - 0.06, BASE);
  body.lineTo(r + 0.05, BASE);
  body.lineTo(r + 0.05, cy);
  body.absarc(0, cy, r + 0.05, 0, Math.PI, false);
  body.lineTo(-r - 0.05, BASE);
  body.closePath();
  masonry.piece(
    new THREE.ExtrudeGeometry(body, {
      depth: 0.88,
      bevelEnabled: false,
      curveSegments: 32,
    }),
    MORTAR,
  );
  for (const side of [-1, 1])
    masonry.courses({
      x: side < 0 ? [-outer, -r] : [r, outer],
      y: [-0.2, cy - 0.16],
      row: 0.46,
      long: [0.6, 0.6],
      z: [0, 0.92],
    });
  // conci sempre della stessa misura, in numero dispari: uno sta in chiave
  const odd = (size: number, radius: number) =>
    2 * Math.round((Math.PI * radius) / size / 2) + 1;
  masonry.ring({
    cy,
    r,
    thick: THICK,
    n: odd(0.42, r),
    z: [0, 0.98],
    key: 0.16,
  });
  // il giro sottile entra un po' nei conci grandi: nessuna fessura in mezzo
  masonry.ring({
    cy,
    r: outer - 0.07,
    thick: RIM + 0.07,
    n: odd(0.33, outer),
    z: [0.02, 1.08],
  });

  /* colonne addossate, con base e capitello */
  const column = lathe(
    [
      [0, -0.5],
      [0.44, -0.5],
      [0.44, 0.16],
      [0.36, 0.2],
      [0.4, 0.28],
      [0.36, 0.36],
      [0.29, 0.42],
      [0.3, 0.42 + (cy - 1.04) * 0.5],
      [0.27, cy - 0.62],
      [0.32, cy - 0.58],
      [0.32, cy - 0.52],
      [0.27, cy - 0.48],
      [0.29, cy - 0.38],
      [0.4, cy - 0.24],
      [0, cy - 0.24],
    ],
    22,
  );
  for (const side of [-1, 1]) {
    const x = side * (r + THICK / 2 + 0.02);
    masonry.piece(column.clone().translate(x, 0, 1), "#f3e2c4");
    // abaco: ci si appoggia l'arco
    masonry.piece(
      box(0.98, 0.13, 1.42, 0.03, 2).translate(x, cy - 0.17, 0.7),
      "#f6e8cd",
    );
    masonry.piece(
      box(0.86, 0.1, 1.3, 0.03, 2).translate(x, cy - 0.06, 0.68),
      "#e9d3ac",
    );
  }
  column.dispose();
  // la soglia, consumata al centro
  const slabs = Math.round((2 * r + 0.7) / 0.88);
  const long = (2 * r + 0.7) / slabs;
  for (let i = 0; i < slabs; i++)
    masonry.piece(
      box(
        long - 0.04,
        0.16,
        1.46 + 0.08 * Math.sin(i * 2.2),
        0.05,
        2,
      ).translate(-r - 0.35 + (i + 0.5) * long, 0, 0.78),
      ["#ead4ae", "#f2e2c4", "#e0c79e"][i % 3],
    );
}

/** Un punto sul bordo dell'arco: angolo in gradi, quanto in fuori */
const along =
  (r: number, cy: number) =>
  (deg: number, off: number, z = 1.12): V3 => {
    const a = (deg * Math.PI) / 180;
    const R = r + THICK + off;
    return [Math.cos(a) * R, cy + Math.sin(a) * R, z];
  };

/* ---------- ciao! e contatti ---------- */

function stoneArch(
  options: GateOptions,
  look: {
    seed: number;
    /** da che parte sta il fogliame pieno */
    side: 1 | -1;
    /** i rametti che pendono in mezzo: solo dove non coprono la stanza */
    hanging: boolean;
    flowers: string[];
    back: string;
  },
): Gate {
  const rnd = random(look.seed);
  const r = 1.85;
  const cy = 2.35;
  const h = cy + r;
  const outer = r + THICK;
  const masonry = createMasonry(rnd, STONE);
  arcade(masonry, r, cy);

  const over = along(r, cy);
  const list: Vine[] = [
    // dal piede sale fuori dalla colonna e si butta sull'arco
    {
      points: [
        [outer + 0.25, -0.1, 0.8],
        [outer + 0.1, 1, 0.95],
        [outer + 0.2, cy, 0.95],
        over(35, 0.05),
        over(62, 0.02),
        over(88, -0.02),
      ],
      wide: [0.42, 0.3],
      leaves: 620,
      blooms: 190,
    },
    // dall'altra parte un tralcio più magro, che non arriva in cima
    {
      points: [
        [-outer - 0.12, -0.1, 0.8],
        [-outer - 0.02, 1.1, 0.95],
        [-outer - 0.05, cy + 0.1, 1],
        over(150, 0),
        over(128, -0.05),
      ],
      wide: [0.3, 0.16],
      leaves: 300,
      blooms: 42,
    },
  ];
  if (look.hanging)
    list.push(
      {
        points: [
          over(72, -0.45),
          [0.72, h - 0.35, 1.12],
          [0.66, h - 0.95, 1.1],
        ],
        wide: [0.2, 0.07],
        leaves: 70,
        blooms: 12,
      },
      {
        points: [over(52, -0.45), [1.28, h - 0.7, 1.12], [1.25, h - 1.05, 1.1]],
        wide: [0.18, 0.07],
        leaves: 48,
        blooms: 0,
      },
    );
  // i due archi si guardano: il fogliame pieno sta sempre verso l'esterno
  for (const v of list)
    v.points = v.points.map(([x, y, z]) => [x * look.side, y, z]);
  return {
    opening: arch(2 * r + 0.06, h + 0.03),
    outline: arch(2 * outer + 0.4, h + THICK + 0.2, BASE),
    back: look.back,
    parts: [masonry.build(), ...vines(list, rnd, options, look.flowers)],
  };
}

/* ---------- lavori: ponte ---------- */

function stoneBridge(options: GateOptions): Gate {
  const { portrait } = options;
  const rnd = random(31);
  const r = 2.8;
  // sui telefoni è più alto, e spunta sopra agli altri due che gli stanno davanti
  const cy = portrait ? 3.6 : 1.4;
  const outer = r + THICK + RIM;
  const half = portrait ? 8 : 10.4; // dal centro a dove il ponte torna a terra
  const crown = cy + outer + 0.3;
  const [back, front] = [-1.7, 0.8];
  /** il piano del ponte: quasi piatto in mezzo, poi scende ai due lati */
  const deck = (x: number) => {
    const k = Math.min(1, Math.abs(x) / half);
    return -0.1 + (crown + 0.1) * (0.5 + 0.5 * Math.cos(Math.PI * k ** 1.25));
  };
  const masonry = createMasonry(rnd, STONE);
  arcade(masonry, r, cy);

  /* il muro attorno all'arco */
  const body = new THREE.Shape();
  body.moveTo(-half, BASE);
  for (let i = 0; i <= 48; i++) {
    const x = -half + (i / 48) * 2 * half;
    body.lineTo(x, deck(x) - 0.05);
  }
  body.lineTo(half, BASE);
  body.lineTo(r + 0.1, BASE);
  body.lineTo(r + 0.1, cy);
  body.absarc(0, cy, r + 0.1, 0, Math.PI, false);
  body.lineTo(-r - 0.1, BASE);
  body.closePath();
  masonry.piece(
    new THREE.ExtrudeGeometry(body, {
      depth: front - back - 0.06,
      bevelEnabled: false,
      curveSegments: 32,
    }).translate(0, 0, back),
    MORTAR,
  );
  for (const side of [-1, 1])
    masonry.courses(
      {
        x: side < 0 ? [-half, 0] : [0, half],
        y: [-0.2, crown],
        row: 0.46,
        long: [0.6, 1.1],
        z: [front - 0.3, front + 0.03],
      },
      (poly) => {
        const xs = poly.map((p) => p[0]);
        const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
        const [y0, y1] = [deck(x0) - 0.2, deck(x1) - 0.2];
        const under = clip(poly, { at: [x0, y0], normal: [y1 - y0, x0 - x1] });
        if (under.length < 3) return [];
        return under.every((p) => p[1] <= cy + 0.01)
          ? clip(under, { at: [side * (r + THICK), 0], normal: [side, 0] })
          : outsideCircle(under, 0, cy, outer);
      },
    );
  // cordolo: lastre lungo i due bordi, su cui poggiano le staccionate
  for (const [z0, z1] of [
    [front - 0.4, front + 0.18],
    [back - 0.1, back + 0.4],
  ])
    for (let x = -half + 0.4; x < half - 0.4; ) {
      const l = 0.7 + rnd() * 0.35;
      masonry.stone(
        [
          [x, deck(x) - 0.2],
          [x + l, deck(x + l) - 0.2],
          [x + l, deck(x + l) + 0.04],
          [x, deck(x) + 0.04],
        ],
        z0,
        z1,
        0.02,
      );
      x += l;
    }

  /* due staccionate uguali, una per lato: è quello che dice "qui sopra si cammina" */
  const wood: THREE.BufferGeometry[] = [];
  const timber = (g: THREE.BufferGeometry) =>
    wood.push(
      solid(g, (x, y, z) =>
        blend(
          "#a9785c",
          "#dcb48f",
          0.45 + 0.35 * Math.sin(x * 6 + y * 4 + z * 9),
        ),
      ),
    );
  const gap = 1.3;
  const posts = Math.floor((half - 1.2) / gap);
  for (const z of [front - 0.1, back + 0.15]) {
    for (let i = -posts; i <= posts; i++) {
      const x = i * gap;
      timber(
        cylinder(0.06, 0.075, 1.05, 8)
          .rotateZ((rnd() - 0.5) * 0.06)
          .translate(x, deck(x) + 0.42, z),
      );
    }
    for (const y of [0.42, 0.8])
      timber(
        tube(
          Array.from({ length: posts * 2 + 1 }, (_, i) => {
            const x = (i - posts) * gap;
            return [x, deck(x) + y + (rnd() - 0.5) * 0.04, z + 0.07];
          }),
          0.045,
          posts * 8,
          6,
        ),
      );
  }
  const rail = new THREE.Mesh(
    join(wood),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  );
  rail.castShadow = true;

  // l'edera scende dal bordo ai due lati dell'arco
  const on = (x: number, down: number): V3 => [x, deck(x) - down, front + 0.12];
  const climbers = vines(
    [
      {
        points: [on(2.5, 0), on(3.4, 0.7), on(3.9, 1.9)],
        wide: [0.5, 0.22],
        leaves: 300,
        blooms: 50,
      },
      {
        points: [on(-3.3, 0), on(-3.9, 0.9)],
        wide: [0.36, 0.18],
        leaves: 130,
        blooms: 18,
      },
    ],
    rnd,
    options,
    ["#ffffff", "#ffd3e6", "#ff9fbf"],
  );

  const outline = new THREE.Shape();
  outline.moveTo(-half, 0);
  for (let i = 0; i <= 24; i++) {
    const x = -half + (i / 24) * 2 * half;
    outline.lineTo(x, Math.max(0, deck(x)) + 0.1);
  }
  outline.closePath();
  return {
    opening: arch(2 * r + 0.06, cy + r + 0.03),
    outline,
    back: CLR.bg,
    parts: [masonry.build(), rail, ...climbers],
  };
}

export const GATES: Record<Destination, (options: GateOptions) => Gate> = {
  ciao: (options) =>
    stoneArch(options, {
      seed: 58,
      side: -1,
      hanging: false,
      flowers: ["#ffffff", "#ffffff", "#fdfff6"],
      back: "#fdf6f3",
    }),
  lavori: stoneBridge,
  contatti: (options) =>
    stoneArch(options, {
      seed: 77,
      side: 1,
      hanging: true,
      flowers: ["#f0508f", "#ff77a8", "#e8407c", "#ff9fbf"],
      back: "#fff0c9",
    }),
};
