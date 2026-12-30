import * as THREE from "three";
import {
  clamp,
  DESTINATIONS,
  type Destination,
  type PortalPlace,
} from "./config";
import type { Breeze } from "./flora";
import { GATES } from "./gates";
import { breathe, disposeTree } from "./kit";

export const STENCIL: Record<Destination, number> = {
  ciao: 1,
  lavori: 2,
  contatti: 3,
};

export interface Portal {
  dest: Destination;
  group: THREE.Group;
  door: { half: number; top: number };
  hit: THREE.Mesh[];
  back: string;
  focus: number;
}

export async function createPortalSystem(
  places: Record<Destination, PortalPlace>,
  options: { portrait: boolean; lowPower: boolean; breeze: Breeze },
) {
  const group = new THREE.Group();
  const portals = {} as Record<Destination, Portal>;

  for (const dest of DESTINATIONS) {
    const place = places[dest];
    await breathe();
    const arc = await GATES[dest](options);
    const g = new THREE.Group();
    g.position.set(place.x, 0, place.z);
    g.rotation.y = place.rot;
    g.add(...arc.parts);
    const front = new THREE.Mesh(new THREE.ShapeGeometry(arc.outline, 12));
    front.position.z = 1;
    front.visible = false;
    g.add(front);
    const hit = [front];

    const openGeo = new THREE.ShapeGeometry(arc.opening, 32);
    const write = new THREE.Mesh(
      openGeo,
      new THREE.MeshBasicMaterial({
        transparent: true,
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

    openGeo.computeBoundingBox();
    const box = openGeo.boundingBox as THREE.Box3;
    group.add(g);
    portals[dest] = {
      dest,
      group: g,
      door: { half: box.max.x, top: box.max.y },
      hit,
      back: arc.back,
      focus: 0,
    };
  }

  return {
    group,
    portals,
    update(state: { dt: number; rise: number; selected: Destination | null }) {
      const order: Destination[] = ["lavori", "ciao", "contatti"];
      order.forEach((dest, i) => {
        const p = portals[dest];
        const t = clamp((state.rise - i * 0.16) / 0.68, 0, 1);
        const e = 1 - (1 - t) ** 4 * Math.cos(t * 2.4);
        p.group.position.y = -7.2 * (1 - e);
        p.group.visible = t > 0;
        const on = state.selected === dest ? 1 : 0;
        p.focus = THREE.MathUtils.damp(p.focus, on, 9, state.dt);
      });
    },
    dispose: () => disposeTree(group),
  };
}

export type PortalSystem = Awaited<ReturnType<typeof createPortalSystem>>;
