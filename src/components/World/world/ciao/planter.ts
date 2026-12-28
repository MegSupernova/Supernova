import * as THREE from "three";
import { type Put, painted, paintHeap, type Sway } from "./watercolor";

/* Le piante delle stanze: sfiorate, ondeggiano (ombra compresa) e si fermano da sole. */

const TIME = 3; // secondi

export function createPlanter(
  add: (...objects: THREE.Object3D[]) => void,
  onUpdate: (fn: () => void) => void,
) {
  const moving: (() => void)[] = [];
  onUpdate(() => {
    for (const move of moving) move();
  });
  /** Mette la pianta e restituisce chi la fa ondeggiare. `root`: da che altezza si piega */
  return (
    at: [number, number, number],
    scale: number,
    turn: number,
    shape: (put: Put) => void,
    root = 0,
  ) => {
    const heap = paintHeap();
    shape(heap.object(at, turn, scale));
    const sway: Sway = {
      root: new THREE.Vector3(at[0], at[1] + root, at[2]),
      bend: { value: new THREE.Vector2() },
    };
    add(painted(heap.geometry(), { sway }));
    let from = -1e9;
    let side = 1;
    moving.push(() => {
      const t = (performance.now() - from) / 1000;
      if (t > TIME) {
        sway.bend.value.set(0, 0);
        return;
      }
      // parte subito, poi si smorza
      const k = Math.min(1, t / 0.12) * Math.exp(-1.7 * t) * (1 - t / TIME);
      sway.bend.value.set(
        side * 0.13 * k * Math.sin(t * 6.4),
        0.07 * k * Math.sin(t * 13),
      );
    });
    return () => {
      // ondeggia ancora: non riparte a scatto
      if (performance.now() - from < 1300) return;
      from = performance.now();
      side = -side;
    };
  };
}
