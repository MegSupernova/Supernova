import * as THREE from "three";
import { createLighting } from "../Pupo/Pupo.lighting";
import { buildPupo, QUALITY_HIGH } from "../Pupo/Pupo.model";

/** Il poster è fermo: conserva il fotogramma in un canvas 2D e libera la scena 3D. */
export function createPosterFrame() {
  let renderer: THREE.WebGLRenderer | undefined;
  let model: ReturnType<typeof buildPupo> | undefined;
  let lighting: ReturnType<typeof createLighting> | undefined;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    const size = 800;
    renderer.setSize(size, size);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
    const distance = 1.45 / Math.sin(THREE.MathUtils.degToRad(13));
    camera.position.set(0, 0.12 * distance, distance);
    camera.lookAt(0, -0.05, 0);
    lighting = createLighting(renderer, scene, false);
    model = buildPupo(QUALITY_HIGH, renderer);
    scene.add(model.root);
    renderer.render(scene, camera);
    const frame = document.createElement("canvas");
    frame.width = frame.height = size;
    const context = frame.getContext("2d");
    if (!context) return null;
    // Più esposizioni ravvicinate danno al pelo una scia orizzontale.
    context.globalCompositeOperation = "lighter";
    const samples = 25;
    context.globalAlpha = 1 / samples;
    for (let i = 0; i < samples; i++) {
      context.drawImage(renderer.domElement, (i - (samples - 1) / 2) * 2, 0);
    }
    return frame;
  } finally {
    model?.dispose();
    lighting?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}
