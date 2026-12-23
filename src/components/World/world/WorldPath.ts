import type { Destination, PortalPlace } from "./config";

/** Punto della stanza in cui il pupo si ferma (coordinate del portale, z negativa = dentro) */
export type StopPoint = [number, number];

export interface PathPoint {
  x: number;
  z: number;
  /** direzione di marcia: rotazione y che porta z+ sulla tangente */
  heading: number;
}

/** Dal sistema del portale (origine sulla soglia, z+ verso il prato) al mondo */
export function portalToWorld(p: PortalPlace, x: number, z: number) {
  const c = Math.cos(p.rot);
  const s = Math.sin(p.rot);
  return { x: p.x + x * c + z * s, z: p.z - x * s + z * c };
}

/**
 * Strada verso un portale: una curva dal punto di atterraggio alla soglia, poi un tratto
 * dentro la stanza. Parametrizzata per lunghezza (unità del raggio del pupo): è la stessa
 * per il disegno a terra, il rotolamento e la camera che lo segue.
 */
export class WorldPath {
  readonly length: number;
  /** distanza a cui si attraversa la soglia */
  readonly door: number;
  /** punti della parte esterna, per disegnare la strada */
  readonly outside: { x: number; z: number }[] = [];
  private readonly pts: { x: number; z: number; s: number }[] = [];

  constructor(
    readonly dest: Destination,
    readonly place: PortalPlace,
    readonly stop: StopPoint,
  ) {
    const door = { x: place.x, z: place.z };
    const near = portalToWorld(place, 0, place.approach);
    const inside1 = portalToWorld(place, 0, stop[1] * 0.55);
    const inside2 = portalToWorld(place, stop[0] * 0.75, stop[1] * 0.62);
    const end = portalToWorld(place, stop[0], stop[1]);
    this.bezier({ x: 0, z: 0 }, vec(place.leave), near, door, 60);
    this.door = this.pts[this.pts.length - 1].s;
    this.outside = this.pts.map(({ x, z }) => ({ x, z }));
    this.bezier(door, inside1, inside2, end, 30);
    this.length = this.pts[this.pts.length - 1].s;
  }

  private bezier(a: Vec, b: Vec, c: Vec, d: Vec, n: number) {
    for (let i = this.pts.length ? 1 : 0; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const [k0, k1, k2, k3] = [
        u * u * u,
        3 * u * u * t,
        3 * u * t * t,
        t * t * t,
      ];
      const x = k0 * a.x + k1 * b.x + k2 * c.x + k3 * d.x;
      const z = k0 * a.z + k1 * b.z + k2 * c.z + k3 * d.z;
      const last = this.pts[this.pts.length - 1];
      this.pts.push({
        x,
        z,
        s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0,
      });
    }
  }

  /** Posizione a distanza s; fuori dai capi prosegue dritta */
  private pos(s: number) {
    const p = this.pts;
    let lo = 0;
    let hi = p.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (p[m].s <= s) lo = m;
      else hi = m;
    }
    const t = (s - p[lo].s) / (p[hi].s - p[lo].s);
    return {
      x: p[lo].x + (p[hi].x - p[lo].x) * t,
      z: p[lo].z + (p[hi].z - p[lo].z) * t,
    };
  }

  at(s: number): PathPoint {
    // tangente su un tratto corto: la direzione cambia in modo continuo tra i segmenti
    const e = 0.3;
    const mid = Math.min(Math.max(s, e), this.length - e);
    const a = this.pos(mid - e);
    const b = this.pos(mid + e);
    return { ...this.pos(s), heading: Math.atan2(b.x - a.x, b.z - a.z) };
  }
}

type Vec = { x: number; z: number };
const vec = ([x, z]: [number, number]): Vec => ({ x, z });
