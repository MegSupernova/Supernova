import * as THREE from "three";
import { type random, smooth } from "./config";
import { blend, join, solid } from "./flora";

/*
 * Muratura: pietre squadrate a mano, una per una, coi colori nei vertici. Ogni pietra è un
 * poligono un po' storto, con gli angoli smussati; tra l'una e l'altra si vede la malta, che è
 * il corpo dell'arco. Tutto finisce in una geometria sola per porta.
 */

export type Dice = ReturnType<typeof random>;
type P2 = [number, number];

/** Semipiano: si tiene ciò che sta dalla parte della normale */
export interface Cut {
  at: P2;
  normal: P2;
}

/** Taglia un poligono convesso lungo una retta */
export function clip(poly: P2[], { at, normal }: Cut): P2[] {
  const side = ([x, y]: P2) =>
    (x - at[0]) * normal[0] + (y - at[1]) * normal[1];
  const out: P2[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const [da, db] = [side(a), side(b)];
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return out;
}

export const area = (poly: P2[]) =>
  Math.abs(
    poly.reduce((s, [x, y], i) => {
      const [a, b] = poly[(i + 1) % poly.length];
      return s + x * b - a * y;
    }, 0),
  ) / 2;

/** Quello che resta fuori da un cerchio, vicino al poligono: il taglio è la tangente */
export function outsideCircle(poly: P2[], cx: number, cy: number, r: number) {
  const [mx, my] = poly.reduce(
    ([a, b], [x, y]) => [a + x / poly.length, b + y / poly.length],
    [0, 0],
  );
  const l = Math.hypot(mx - cx, my - cy) || 1;
  const n: P2 = [(mx - cx) / l, (my - cy) / l];
  return clip(poly, { at: [cx + n[0] * r, cy + n[1] * r], normal: n });
}

export interface StoneTones {
  /** pietre: si sceglie a caso */
  stones: string[];
  /** in basso e negli spigoli, dove resta l'umido */
  damp: string;
}

export function createMasonry(rnd: Dice, tones: StoneTones) {
  const parts: THREE.BufferGeometry[] = [];
  /** Una pietra: contorno, da quale z a quale z */
  const stone = (poly: P2[], z0: number, z1: number, gap = 0.035) => {
    if (poly.length < 3 || area(poly) < 0.035) return;
    const [mx, my] = poly.reduce(
      ([a, b], [x, y]) => [a + x / poly.length, b + y / poly.length],
      [0, 0],
    );
    // un filo di malta tutt'attorno, e la mano di chi le ha tagliate
    const pts = poly.map(([x, y]) => {
      const l = Math.hypot(x - mx, y - my);
      const k = Math.max(0.3, 1 - (gap * 1.35) / l) + (rnd() - 0.5) * 0.03;
      return new THREE.Vector2(mx + (x - mx) * k, my + (y - my) * k);
    });
    const shape = new THREE.Shape();
    pts.forEach((p, i) => {
      const before = pts[(i + pts.length - 1) % pts.length];
      const after = pts[(i + 1) % pts.length];
      const cut = (q: THREE.Vector2) =>
        p.clone().lerp(q, Math.min(0.4, 0.075 / p.distanceTo(q)));
      const a = cut(before);
      const b = cut(after);
      if (i) shape.lineTo(a.x, a.y);
      else shape.moveTo(a.x, a.y);
      shape.quadraticCurveTo(p.x, p.y, b.x, b.y);
    });
    const bevel = 0.045;
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: z1 - z0 - bevel * 2,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      curveSegments: 2,
    });
    const out = z1 + (rnd() - 0.5) * 0.07;
    g.translate(0, 0, z0 + bevel + out - z1);
    const tone = tones.stones[Math.floor(rnd() * tones.stones.length)];
    const shade = 0.12 * rnd();
    parts.push(
      solid(g, (x, y, z) => {
        const spot = Math.sin(x * 5.1 + z * 3) * Math.sin(y * 6.3 + x);
        const wet = 0.42 * smooth(1.2, 0, y) + 0.1 * spot + shade;
        // la faccia è chiara, lo smusso va verso la malta
        return blend(tone, tones.damp, z > out - 0.02 ? wet : wet + 0.28);
      }),
    );
  };

  return {
    stone,
    /** I conci dell'arco: a ventaglio da un'imposta all'altra; quello in chiave sporge */
    ring(c: {
      cy: number;
      r: number;
      thick: number;
      n: number;
      z: P2;
      key?: number;
    }) {
      const step = Math.PI / c.n;
      for (let i = 0; i < c.n; i++) {
        const a0 = i * step;
        const key = i === (c.n - 1) / 2 ? (c.key ?? 0) : 0;
        const r1 = c.r + c.thick + key + (rnd() - 0.5) * 0.06;
        const on = (r: number, a: number): P2 => [
          Math.cos(a) * r,
          c.cy + Math.sin(a) * r,
        ];
        stone(
          [on(c.r, a0), on(r1, a0), on(r1, a0 + step), on(c.r, a0 + step)],
          c.z[0],
          c.z[1] + key * 0.6,
          0.028,
        );
      }
    },
    /** Filari orizzontali, a giunti sfalsati; `trim` taglia ogni pietra al suo posto */
    courses(
      c: { x: P2; y: P2; row: number; long: P2; z: P2 },
      trim: (poly: P2[]) => P2[] = (p) => p,
    ) {
      const rows = Math.max(1, Math.round((c.y[1] - c.y[0]) / c.row));
      const h = (c.y[1] - c.y[0]) / rows;
      for (let j = 0; j < rows; j++) {
        const y = c.y[0] + j * h;
        let x = c.x[0];
        while (x < c.x[1] - 0.01) {
          let w = c.long[0] + rnd() * (c.long[1] - c.long[0]);
          if (x === c.x[0] && j % 2) w *= 0.6;
          // l'ultima prende quel che resta: mai una scheggia
          if (c.x[1] - x - w < c.long[0] * 0.6) w = c.x[1] - x;
          stone(
            trim([
              [x, y],
              [x + w, y],
              [x + w, y + h],
              [x, y + h],
            ]),
            c.z[0],
            c.z[1],
          );
          x += w;
        }
      }
    },
    /** Un pezzo già fatto (base, capitello, corpo di malta) */
    piece(g: THREE.BufferGeometry, tone: string) {
      parts.push(
        solid(g, (x, y, z) =>
          blend(
            tone,
            tones.damp,
            0.4 * smooth(1.2, 0, y) +
              0.1 +
              0.1 * Math.sin(x * 7 + y * 5 + z * 9),
          ),
        ),
      );
    },
    build() {
      const m = new THREE.Mesh(
        join(parts),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
      );
      m.castShadow = m.receiveShadow = true;
      return m;
    },
  };
}
