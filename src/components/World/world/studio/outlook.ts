import * as THREE from "three";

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
export function photograph(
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
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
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
    target.dispose();
  }

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d");
  if (g) {
    // il cielo sul prato è della pagina (Landing.scss), non del 3D: qui va rifatto
    const image = g.createImageData(SIZE, SIZE);
    const top = [160, 209, 255];
    const low = [221, 239, 255];
    for (let y = 0; y < SIZE; y++) {
      const k = Math.min(1, y / (SIZE * 0.4));
      for (let x = 0; x < SIZE; x++) {
        const from = ((SIZE - 1 - y) * SIZE + x) * 4; // la scheda grafica parte dal basso
        const to = (y * SIZE + x) * 4;
        const clear = 1 - pixels[from + 3] / 255;
        for (let c = 0; c < 3; c++)
          image.data[to + c] =
            pixels[from + c] + clear * (top[c] + (low[c] - top[c]) * k);
        image.data[to + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
