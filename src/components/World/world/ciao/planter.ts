import * as THREE from "three";
import { type Put, painted, paintHeap, type Sway } from "./watercolor";

const TIME = 3;

export function createPlanter(
  add: (...objects: THREE.Object3D[]) => void,
  onUpdate: (fn: () => void) => void,
) {
  const moving: (() => void)[] = [];
  onUpdate(() => {
    for (const move of moving) move();
  });
  return async (
    at: [number, number, number],
    scale: number,
    turn: number,
    shape: (put: Put) => void | Promise<void>,
    root = 0,
  ) => {
    const heap = paintHeap();
    await shape(heap.object(at, turn, scale));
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
      const k = Math.min(1, t / 0.12) * Math.exp(-1.7 * t) * (1 - t / TIME);
      sway.bend.value.set(
        side * 0.13 * k * Math.sin(t * 6.4),
        0.07 * k * Math.sin(t * 13),
      );
    });
    return () => {
      if (performance.now() - from < 1300) return;
      from = performance.now();
      side = -side;
    };
  };
}
