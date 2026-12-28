import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  DESTINATIONS,
  type Destination,
  layoutFor,
  random,
  smooth,
} from "../../src/components/World/world/config";
import { createEnvironment } from "../../src/components/World/world/EnvironmentManager";
import { planFor } from "../../src/components/World/world/gardenPlan";
import {
  shoreShift,
  shoreX,
  streamPoints,
} from "../../src/components/World/world/Landscape";
import {
  AFTER,
  BEFORE,
} from "../../src/components/World/world/PortalNavigation";
import { shadowFrame } from "../../src/components/World/world/Room";
import { WorldPath } from "../../src/components/World/world/WorldPath";

// qui non c'è un browser che disegna: il mondo si costruisce senza aspettarlo
beforeAll(() => {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("requestAnimationFrame", (then: () => void) => then());
});

describe("disposizione", () => {
  it("cambia solo quando lo schermo diventa più alto che largo", () => {
    expect(layoutFor(1.8)).toBe(layoutFor(1));
    expect(layoutFor(0.5)).not.toBe(layoutFor(1));
  });
  it("il caso è uguale a ogni visita", () => {
    const [a, b] = [random(7), random(7)];
    for (let i = 0; i < 50; i++) expect(a()).toBe(b());
  });
  it("smooth resta tra 0 e 1, anche al contrario", () => {
    expect(smooth(0, 1, -3)).toBe(0);
    expect(smooth(0, 1, 9)).toBe(1);
    expect(smooth(2, 1, 0)).toBe(1);
  });
});

describe("strade", () => {
  for (const aspect of [1.8, 0.5])
    for (const d of DESTINATIONS)
      it(`${d} (${aspect}): parte dal centro, passa dalla porta, va avanti`, () => {
        const place = layoutFor(aspect).portals[d];
        const path = new WorldPath(d, place, [0, -6]);
        expect(path.at(0)).toMatchObject({ x: 0, z: 0 });
        const door = path.at(path.door);
        expect(door.x).toBeCloseTo(place.x, 3);
        expect(door.z).toBeCloseTo(place.z, 3);
        expect(path.length).toBeGreaterThan(path.door);
      });
});

describe("giro delle stanze", () => {
  it("scendendo si passa da tutte e si torna all'inizio", () => {
    const seen = new Set<string>();
    let d: Destination = DESTINATIONS[0];
    for (let i = 0; i < 3; i++) {
      seen.add(d);
      d = AFTER[d];
    }
    expect(seen.size).toBe(3);
    expect(d).toBe(DESTINATIONS[0]);
  });
  it("risalendo da Lavori si torna sempre a ciao!, e da lì al prato", () => {
    expect(BEFORE.lavori).toBe("ciao");
    expect(BEFORE.contatti).toBe("lavori");
    expect(BEFORE.ciao).toBeUndefined();
  });
});

describe("riquadro delle ombre", () => {
  const from: THREE.Vector3Tuple = [-5, 9, 6];
  const target = new THREE.Vector3(0, 0.6, -5.4);
  /** dove cade un punto della stanza, visto dalla luce */
  const seen = (p: THREE.Vector3Tuple) => {
    const cam = new THREE.OrthographicCamera();
    cam.position.set(...from);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    const v = new THREE.Vector3(...p).applyMatrix4(cam.matrixWorldInverse);
    return new THREE.Vector2(v.x, v.y);
  };
  it("senza misure resta quello di prima", () => {
    const { min, max } = shadowFrame(from, target);
    expect([min.x, min.y, max.x, max.y]).toEqual([-8, -8, 8, 8]);
  });
  it("contiene tutto il quadro di ciao! (prima l'ombra si fermava a metà)", () => {
    const corners: THREE.Vector3Tuple[] = [
      [1.9, 6.4, -11.1],
      [5.2, 6.4, -11.1],
      [1.9, 4.2, -11.1],
      [5.2, 4.2, -11.1],
    ];
    const old = shadowFrame(from, target);
    expect(corners.every((c) => old.containsPoint(seen(c)))).toBe(false);
    const frame = shadowFrame(from, target, [
      [-6.2, 0, -11.2],
      [7.7, 6.7, -2],
    ]);
    for (const c of corners) expect(frame.containsPoint(seen(c))).toBe(true);
  });
});

describe("giardino", () => {
  it.each([
    ["largo", false],
    ["verticale", true],
  ])("%s: ogni pianta sta all'asciutto", (_nome, portrait) => {
    const plan = planFor(portrait);
    const shift = shoreShift(portrait);
    // le radici dei pini piegati stanno fino a mezzo tronco più in là del loro posto
    const feet = [
      ...plan.trees.map(({ x, z, s }) => ({ x: x + 0.6 * s, z, dry: 1.5 })),
      ...[...plan.shrubs, ...plan.rosemary].map(([x, z, size]) => ({
        x: x + size,
        z,
        dry: 0,
      })),
    ];
    for (const { x, z, dry } of feet)
      expect(shoreX(z, shift) - x, `pianta a ${x}, ${z}`).toBeGreaterThan(dry);
  });
});

/** Il pelo dell'acqua del ruscello prima della foce, dove scende al mare (Landscape.ts) */
const WATER = 0.04;
const MOUTH = 0.86;

describe("ruscello", () => {
  for (const aspect of [1.8, 0.5])
    it(`scorre scoperto, anche dietro al ponte (${aspect})`, async () => {
      const { portals } = layoutFor(aspect);
      const path = (d: Destination) => new WorldPath(d, portals[d], [0, -6]);
      const env = await createEnvironment(
        {
          ciao: path("ciao"),
          lavori: path("lavori"),
          contatti: path("contatti"),
        },
        false,
      );
      const ground = env.group.children.find(
        (o) =>
          ((o as THREE.Mesh).material as THREE.Material | undefined)?.name ===
          "terreno",
      ) as THREE.Mesh;
      env.group.updateMatrixWorld(true);
      const portrait = aspect < 1;
      const ray = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0);
      // il tratto che si vede dalla finestra dello studio e dal prato
      const tops = streamPoints(portrait, shoreShift(portrait))
        .filter((p, i, all) => p.z > -32 && i < all.length * MOUTH)
        .map((p) => {
          ray.set(new THREE.Vector3(p.x, 20, p.z), down);
          return ray.intersectObject(ground)[0].point.y;
        });
      expect(tops.length).toBeGreaterThan(30);
      expect(Math.max(...tops)).toBeLessThan(WATER);
      env.dispose();
    });
});
