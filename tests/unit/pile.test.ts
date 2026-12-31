import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { expect, it } from "vitest";
import { pile } from "../../src/components/World/world/kit";

/* Le forme unite da noi sono identiche a quelle unite da three.js */

const shapes = () => [
  new THREE.SphereGeometry(1, 6, 5),
  new THREE.TorusGeometry(1, 0.2, 5, 7),
  new THREE.PlaneGeometry(2, 3),
];

it.each([
  ["con l'indice", shapes],
  ["senza indice", () => shapes().map((g) => g.toNonIndexed())],
])("forme unite %s", (_, list) => {
  const ours = pile(list());
  const theirs = mergeGeometries(list());
  for (const name of ["position", "normal", "uv"])
    expect([...ours.getAttribute(name).array]).toEqual([
      ...theirs.getAttribute(name).array,
    ]);
  expect([...(ours.index?.array ?? [])]).toEqual([
    ...(theirs.index?.array ?? []),
  ]);
});
