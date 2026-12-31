import * as THREE from "three";

/**
 * La stanza che si lascia, ferma, mentre scorre via. È una copia sulla scheda grafica:
 * passarla a un'altra tela costringeva il telefono a rileggerla, e lo scorrimento partiva a scatti.
 */
export function createSlideFrame(renderer: THREE.WebGLRenderer) {
  let texture: THREE.FramebufferTexture | null = null;
  const material = new THREE.ShaderMaterial({
    uniforms: { uShot: { value: null as THREE.Texture | null } },
    vertexShader:
      "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    // i colori sono già quelli dello schermo: niente conversioni
    fragmentShader:
      "uniform sampler2D uShot; varying vec2 vUv; void main() { gl_FragColor = texture2D(uShot, vUv); }",
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
    // sfumando, anche la trasparenza: sotto alla tela può esserci la hero
    blendSrc: THREE.ConstantAlphaFactor,
    blendDst: THREE.OneMinusConstantAlphaFactor,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(plane);
  const camera = new THREE.Camera();
  const size = new THREE.Vector2();

  const release = () => {
    texture?.dispose();
    texture = null;
    material.uniforms.uShot.value = null;
  };
  return {
    /** da chiamare subito dopo il disegno, nello stesso fotogramma */
    take() {
      renderer.getDrawingBufferSize(size);
      release();
      texture = new THREE.FramebufferTexture(size.x, size.y);
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      renderer.copyFramebufferToTexture(texture);
      material.uniforms.uShot.value = texture;
    },
    /** `alpha`: quanto copre quello che c'è già sulla tela */
    draw(alpha = 1) {
      material.blending = alpha < 1 ? THREE.CustomBlending : THREE.NoBlending;
      material.blendAlpha = alpha;
      renderer.render(scene, camera);
    },
    release,
    dispose() {
      release();
      plane.geometry.dispose();
      material.dispose();
    },
  };
}
