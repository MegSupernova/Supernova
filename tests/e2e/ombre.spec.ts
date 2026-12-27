import type { Camera, Mesh, OrthographicCamera, Scene } from "three";
import { enter, expect, inside, test } from "./site";

/*
 * Ciò che si vede e fa ombra deve stare dentro al riquadro della mappa d'ombra, o l'ombra
 * esce tagliata (docs/qualita.md, n. 1). Si guarda la stanza vera, vertice per vertice.
 */
// Lavori è vuota e la copre la pagina dei progetti: non si disegna
for (const [width, height] of [
  [1440, 900],
  [500, 900],
] as const)
  for (const room of ["ciao", "contatti"] as const)
    test(`${room} ${width}×${height}: nessuna ombra tagliata`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await enter(page, `/?vai=${room}`);
      await inside(page, room);
      const found = await page.evaluate(async () => {
        const { renderer } = (
          window as unknown as {
            pupo: { stage: { renderer: import("three").WebGLRenderer } };
          }
        ).pupo.stage;
        const seen = new Map<Scene, Camera>();
        const render = renderer.render.bind(renderer);
        renderer.render = (scene, camera) => {
          seen.set(scene as Scene, camera);
          render(scene, camera);
        };
        await new Promise((r) => setTimeout(r, 600));
        renderer.render = render;

        let casters = 0;
        let cut = 0;
        for (const [scene, view] of seen) {
          let light: OrthographicCamera | null = null;
          const meshes: Mesh[] = [];
          scene.traverseVisible((o) => {
            const l = o as import("three").DirectionalLight;
            if (l.isDirectionalLight && l.castShadow) light = l.shadow.camera;
            const m = o as Mesh;
            if (m.isMesh && m.castShadow) meshes.push(m);
          });
          if (!light) continue;
          const toLight = (light as OrthographicCamera).matrixWorldInverse;
          const { left, right, top, bottom } = light as OrthographicCamera;
          for (const m of meshes) {
            casters++;
            const pos = m.geometry.getAttribute("position");
            const p = m.position.clone();
            const inst = m as import("three").InstancedMesh;
            const copies = inst.isInstancedMesh ? inst.count : 1;
            const place = m.matrixWorld.clone();
            for (let c = 0; c < copies; c++) {
              if (inst.isInstancedMesh) {
                inst.getMatrixAt(c, place);
                place.premultiply(m.matrixWorld);
              }
              for (let i = 0; i < pos.count; i++) {
                p.fromBufferAttribute(pos, i).applyMatrix4(place);
                const s = p.clone().project(view);
                if (Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)) > 1)
                  continue;
                p.applyMatrix4(toLight);
                if (p.x < left || p.x > right || p.y < bottom || p.y > top)
                  cut++;
              }
            }
          }
        }
        return { casters, cut };
      });
      expect(found.casters).toBeGreaterThan(0);
      expect(found.cut, "vertici visibili fuori dal riquadro").toBe(0);
    });
