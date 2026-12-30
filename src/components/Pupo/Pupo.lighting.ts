import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** Il primo shader aspetta che la scheda grafica si svegli: compilati prima, si aspettano senza
 *  bloccare la pagina. Le condizioni sono quelle in cui li disegnerà `PMREMGenerator`. */
async function compileRoom(renderer: THREE.WebGLRenderer, room: THREE.Scene) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    colorSpace: THREE.LinearSRGBColorSpace,
  });
  const { toneMapping } = renderer;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(target);
  const job = renderer.compileAsync(room, new THREE.PerspectiveCamera());
  renderer.setRenderTarget(null);
  renderer.toneMapping = toneMapping;
  await job.catch(() => {});
  target.dispose();
}

export async function createLighting(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  lowPower: boolean,
) {
  let envRT: THREE.WebGLRenderTarget | null = null;
  const bake = (room = new RoomEnvironment()) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT?.dispose();
    envRT = pmrem.fromScene(room, 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();
    room.dispose();
  };
  const first = new RoomEnvironment();
  await compileRoom(renderer, first);
  bake(first);
  scene.environmentIntensity = 0.4;

  const key = new THREE.DirectionalLight("#fff1e4", 2.4);
  key.position.set(-2.6, 3.4, 3.6);
  key.castShadow = true;
  key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -1.4;
  key.shadow.camera.right = key.shadow.camera.top = 1.4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 9;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  const fill = new THREE.DirectionalLight("#ffe6fb", 0.9);
  fill.position.set(3.5, 0.6, 2.5);
  const rim = new THREE.DirectionalLight("#ffffff", 2.6);
  rim.position.set(1.8, 2.6, -3.8);
  const rimLow = new THREE.DirectionalLight("#ffd0f6", 1.1);
  rimLow.position.set(-2.4, -1.4, -3);
  scene.add(key, key.target, fill, rim, rimLow);

  return {
    key,
    fill,
    rim,
    rimLow,
    bake: () => bake(),
    dispose: () => envRT?.dispose(),
  };
}
