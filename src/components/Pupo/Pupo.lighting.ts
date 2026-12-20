import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/**
 * Illuminazione del pupo: ambiente da studio + key/fill/rim.
 * Condivisa tra la scena del sito e il banco di prova (/test-pupo),
 * così quello che si controlla lì è esattamente quello che si vede sul sito.
 */
export function createLighting(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  lowPower: boolean,
) {
  // Ambiente da studio generato al volo (nessun HDR da scaricare): riflessi credibili sulla lacca
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();

  // Key: calda, alta a sinistra, ombre morbide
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
  // Fill: fredda e debole da destra, apre le ombre senza appiattirle
  const fill = new THREE.DirectionalLight("#ffe6fb", 0.9);
  fill.position.set(3.5, 0.6, 2.5);
  // Rim: da dietro in alto, stacca la silhouette dallo sfondo (il ruolo del contorno nell'SVG)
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
    dispose: () => envRT.dispose(),
  };
}
