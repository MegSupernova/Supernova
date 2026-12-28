import * as THREE from "three";
import { painted, paintHeap } from "./ciao/watercolor";
import { disposeTree, roundedRect } from "./kit";

/*
 * Le frecce sul prato: tre tasti (uno per porta) dipinti a pastello, con gli stessi pennelli delle stanze
 * (ciao/watercolor.ts), disegnati sopra al mondo nel riquadro dei bottoni veri
 * ([data-world-keys] in World.astro), che ricevono clic e tocchi. Camera dritta davanti,
 * 1 unità = 1 px: ogni tasto cade esattamente sul suo bottone.
 */

export type ArrowKey = "ArrowLeft" | "ArrowUp" | "ArrowRight";
export const ARROWS: ArrowKey[] = ["ArrowLeft", "ArrowUp", "ArrowRight"];
const TURN: Record<ArrowKey, number> = {
  ArrowUp: 0,
  ArrowLeft: Math.PI / 2,
  ArrowRight: -Math.PI / 2,
};

const BLUE = "#3d5fd6"; // il blu del divanetto, più carico: la freccia bianca deve staccare
const MARGIN = 10; // px attorno al riquadro, per il rimbalzo

/** Un quadrotto fatto a mano, largo 1: lati un po' gonfi, mai uguale a un altro */
function patch(seed: number) {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const square = 0.5 / (Math.abs(c) ** 4.5 + Math.abs(s) ** 4.5) ** (1 / 4.5);
    const hand =
      0.014 * Math.sin(3 * a + seed * 2.1) +
      0.01 * Math.sin(7 * a + seed * 4.3) +
      0.006 * Math.sin(17 * a + seed);
    points.push(new THREE.Vector2(c, s).multiplyScalar(square * 0.96 + hand));
  }
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

export function createKeyPad(root: HTMLElement) {
  const buttons = ARROWS.map(
    (key) => root.querySelector(`[data-key="${key}"]`) as HTMLElement,
  );
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
  camera.position.z = 50;

  const white = new THREE.MeshBasicMaterial({
    color: "#ffffff",
    toneMapped: false,
  });
  // una seconda mano di colore: dove il pastello è diluito la freccia bianca non staccherebbe
  const coat = new THREE.MeshBasicMaterial({
    color: BLUE,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    toneMapped: false,
  });
  const line = (length: number) =>
    new THREE.ShapeGeometry(roundedRect(0.085, length, 0.042), 6);
  const keys = ARROWS.map((key, i) => {
    const group = new THREE.Group();
    const heap = paintHeap();
    // spostata nel foglio, così ogni tasto ha le sue macchie
    heap.put(patch(i + 1).translate(i * 5, 0, 0), BLUE);
    const paper = painted(heap.geometry(), { shadows: false });
    paper.position.x = -i * 5;
    const second = new THREE.Mesh(patch(i + 1), coat);
    second.position.z = 0.5;
    group.add(paper, second);
    const arrow = new THREE.Group();
    arrow.add(new THREE.Mesh(line(0.46), white));
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(line(0.27), white);
      wing.position.set(s * 0.082, 0.137, 0);
      wing.rotation.z = (s * Math.PI) / 4;
      arrow.add(wing);
    }
    arrow.position.z = 1;
    arrow.rotation.z = TURN[key];
    group.add(arrow);
    scene.add(group);
    return { key, group, down: 0, v: 0 };
  });

  let show = 0;
  let showV = 0;

  return {
    /** Shader pronti prima che le frecce compaiano */
    compile: (renderer: THREE.WebGLRenderer) =>
      renderer.compileAsync(scene, camera),
    /** Falso quando è tutto fermo */
    update(
      dt: number,
      state: {
        open: boolean;
        still: boolean;
        pressed: (key: ArrowKey) => boolean;
        hovered: ArrowKey | null;
      },
    ) {
      const n = Math.max(1, Math.ceil(dt * 120));
      const h = Math.min(dt, 0.1) / n;
      let moving = false;
      const goal = state.open ? 1 : 0;
      if (state.still) show = goal;
      for (let i = 0; i < n && !state.still; i++) {
        showV += (110 * (goal - show) - 15 * showV) * h;
        show += showV * h;
      }
      moving ||= Math.abs(goal - show) > 0.002 || Math.abs(showV) > 0.01;
      for (const k of keys) {
        // sotto al mouse cresce un po', premuto si schiaccia
        const down = state.pressed(k.key);
        const to = down ? 1 : state.hovered === k.key ? -0.5 : 0;
        if (state.still) k.down = down ? 0.6 : 0;
        // giù in fretta, su con un rimbalzo
        const stiff = down ? 900 : 420;
        for (let i = 0; i < n && !state.still; i++) {
          k.v += (stiff * (to - k.down) - (down ? 52 : 17) * k.v) * h;
          k.down += k.v * h;
        }
        moving ||= Math.abs(to - k.down) > 0.002 || Math.abs(k.v) > 0.01;
      }
      return moving;
    },
    /** Sopra a tutto, nel suo riquadro. `view`: dove sta la tela nello schermo */
    render(
      renderer: THREE.WebGLRenderer,
      width: number,
      height: number,
      view: DOMRect,
    ) {
      if (show < 0.01) return;
      const r = root.getBoundingClientRect();
      if (!r.width) return;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (const [i, k] of keys.entries()) {
        const b = buttons[i].getBoundingClientRect();
        k.group.position.set(
          b.left + b.width / 2 - cx,
          cy - b.top - b.height / 2,
          0,
        );
        const s = Math.max(0.001, show) * b.width * (1 - 0.17 * k.down);
        k.group.scale.set(s, s, 1);
      }
      const w = r.width + MARGIN * 2;
      const h = r.height + MARGIN * 2;
      camera.right = w / 2;
      camera.left = -w / 2;
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.updateProjectionMatrix();
      const x = r.left - MARGIN - view.left;
      const y = height - (r.bottom + MARGIN - view.top);
      renderer.setScissorTest(true);
      renderer.setScissor(x, y, w, h);
      renderer.setViewport(x, y, w, h);
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, width, height);
    },
    dispose: () => disposeTree(scene),
  };
}
