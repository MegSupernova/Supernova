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

/*
 * I tre portali, ognuno con la sua architettura (`gates.ts`):
 *   Ciao!     un arco di pietra coi fiori bianchi
 *   Lavori    lo stesso arco dentro a un ponte con due staccionate: si passa sotto
 *   Contatti  un arco di pietra coi rampicanti, aperto sul mare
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

export interface Portal {
  dest: Destination;
  /** al suo posto nel mondo (sale dalla terra all'apparizione) */
  group: THREE.Group;
  /** apertura nel sistema del portale: ci si appoggia il bottone HTML */
  door: { half: number; top: number };
  /** superfici cliccabili (sagoma e apertura) */
  hit: THREE.Mesh[];
  back: string;
  /** 0..1: quanto è evidenziato */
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
    const arc = GATES[dest](options);
    const g = new THREE.Group();
    g.position.set(place.x, 0, place.z);
    g.rotation.y = place.rot;
    g.add(...arc.parts);
    // si clicca la sagoma: le foglie una per una costerebbero a ogni passo del mouse
    const front = new THREE.Mesh(new THREE.ShapeGeometry(arc.outline, 12));
    front.position.z = 1;
    front.visible = false; // il raggio la trova lo stesso
    g.add(front);
    const hit = [front];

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
    /** rise: 0..1 per la salita dalla terra, sfalsata tra i tre */
    update(state: { dt: number; rise: number; selected: Destination | null }) {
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
      });
    },
    dispose: () => disposeTree(group),
  };
}

export type PortalSystem = Awaited<ReturnType<typeof createPortalSystem>>;
