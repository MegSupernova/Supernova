import * as THREE from "three";
import { withLimit } from "../../../../scripts/loading";

/*
 * Quello che si vede dalla finestra dello studio: una fotografia del paesaggio vero, scattata una
 * volta sola quando si costruiscono le stanze. Così la finestra somiglia sempre a quello che c'è
 * fuori, comunque sia dipinto. I pixel si copiano in un canvas: restano anche se il contesto
 * WebGL si perde e ritorna.
 */

const SIZE = 768; // px
/** Dal prato, davanti al ponte: fiori, colline, riva e mare */
const EYE = [0.6, 5, -6] as const;
const TURN = 0.06; // un po' verso il mare

/** @param land il paesaggio, senza porte né pupo; torna dov'era */
export async function photograph(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  land: THREE.Object3D,
) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  target.texture.internalFormat = "RGBA8";
  // disegnata come lo schermo: stessi colori finiti, stessi shader già pronti (vedi mirror.ts)
  (target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 400);
  camera.position.set(...EYE);
  camera.rotation.set(-0.1, -TURN, 0, "YXZ");
  camera.updateMatrixWorld();

  const shown = scene.children.filter(
    (o) => o.visible && !(o as THREE.Light).isLight,
  );
  for (const o of shown) o.visible = false;
  const home = land.parent;
  const place = home?.children.indexOf(land) ?? -1;
  const visible = land.visible;
  land.visible = true;
  scene.add(land);
  const { autoClear } = renderer;
  const color = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  try {
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(null);
    renderer.setClearColor(color, alpha);
    renderer.autoClear = autoClear;
    land.removeFromParent();
    land.visible = visible;
    if (home) {
      home.add(land);
      // di nuovo allo stesso posto tra i fratelli: l'ordine della scena non cambia
      home.children.splice(place, 0, ...home.children.splice(-1));
    }
    for (const o of shown) o.visible = true;
  }
  // i pixel arrivano quando la scheda grafica ha finito, senza fermare la pagina ad aspettarla.
  // Se non arrivano, dalla finestra si vede la carta
  await withLimit(
    renderer.readRenderTargetPixelsAsync(target, 0, 0, SIZE, SIZE, pixels),
    "finestra dello studio",
    2000,
  ).catch(() => {});
  target.dispose();

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d");
  if (g) {
    // in alto il dipinto sfuma nel cielo della pagina (Landing.scss): qui va rifatto
    const image = g.createImageData(SIZE, SIZE);
    const paper = [255, 250, 234];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const from = ((SIZE - 1 - y) * SIZE + x) * 4; // la scheda grafica parte dal basso
        const to = (y * SIZE + x) * 4;
        const clear = 1 - pixels[from + 3] / 255;
        for (let c = 0; c < 3; c++)
          image.data[to + c] = pixels[from + c] + clear * paper[c];
        image.data[to + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
