import * as THREE from "three";
import type { Dice } from "./masonry";

/*
 * Rampicanti e ghirlande: foglie e fiori appoggiati su una superficie, per istanze. Chi li usa
 * dice dove (punto e normale), qui si orientano: il dorso in fuori, la punta che ricade.
 */

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

export type SprayItems = { m: THREE.Matrix4; c: THREE.Color }[];

export function createSprays(rnd: Dice) {
  const around = (n: number) => (rnd() - 0.5) * 2 * n;
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s3 = new THREE.Vector3();
  return {
    around,
    pick: (list: string[]) => list[Math.floor(rnd() * list.length)],
    /** Foglia (punta verso y+, dorso z+): segue la superficie e scende */
    leaf(
      to: SprayItems,
      at: THREE.Vector3,
      normal: THREE.Vector3,
      size: number,
      color: THREE.Color,
    ) {
      z.copy(normal)
        .add(s3.set(around(0.45), around(0.35), around(0.3)))
        .normalize();
      y.copy(DOWN).add(s3.set(around(0.8), around(0.35), 0.15));
      y.addScaledVector(z, -y.dot(z)).normalize();
      x.crossVectors(y, z).normalize();
      m.makeBasis(x, y, z).scale(s3.setScalar(size)).setPosition(at);
      to.push({ m: m.clone(), c: color });
    },
    /** Fiore, o piuma (aperti verso y+): guarda dove guarda la normale */
    bloom(
      to: SprayItems,
      at: THREE.Vector3,
      normal: THREE.Vector3,
      size: number,
      color: THREE.Color,
      turn = rnd() * 6.283,
    ) {
      z.copy(normal)
        .add(s3.set(around(0.22), around(0.22), around(0.22)))
        .normalize();
      q.setFromUnitVectors(UP, z).multiply(
        new THREE.Quaternion().setFromAxisAngle(UP, turn),
      );
      m.compose(at, q, s3.setScalar(size));
      to.push({ m: m.clone(), c: color });
    },
  };
}

export function sprayMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: SprayItems,
  cast: boolean,
) {
  const out = new THREE.InstancedMesh(geometry, material, items.length);
  items.forEach(({ m, c }, i) => {
    out.setMatrixAt(i, m);
    out.setColorAt(i, c);
  });
  out.castShadow = cast;
  out.receiveShadow = true;
  return out;
}
