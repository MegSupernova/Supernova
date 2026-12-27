import * as THREE from "three";
import { BRUSH_GLSL } from "../contact/PaintedSea";

/*
 * Lo specchio del salotto riflette davvero: prima della stanza si ridisegna la stessa scena da
 * una camera capovolta dietro al muro, solo nel riquadro dello specchio, e il risultato va sul
 * vetro. Il pupo, la poltroncina e tutto il resto ci sono perché sono quelli veri.
 *
 * Quello che esiste solo di là (la parete dietro alla camera) sta nel livello BEYOND, che la camera della pagina non vede.
 */

export const BEYOND = 1;
const SHELLS = 12;

export function createMirror(
  shape: THREE.Shape,
  size: { w: number; h: number },
  lowPower: boolean,
) {
  const target = new THREE.WebGLRenderTarget(
    lowPower ? 288 : 480,
    lowPower ? 528 : 880,
    {
      samples: lowPower ? 0 : 2,
      stencilBuffer: true,
      resolveDepthBuffer: false,
      resolveStencilBuffer: false,
    },
  );
  target.texture.colorSpace = THREE.SRGBColorSpace;
  target.texture.internalFormat = "RGBA8"; // sRGB già scritto: si legge com'è, senza conversioni
  // disegnata come lo schermo: stessi colori finiti (toni, sRGB) e gli stessi shader già pronti
  (target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;

  const uniforms = {
    uImage: { value: target.texture },
    uFrame: { value: new THREE.Matrix4() },
    /** 0: solo cielo (da fuori, dove il riflesso non si calcola), 1: riflesso */
    uLive: { value: 0 },
    uGrain: { value: 1 },
  };
  const glass = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform mat4 uFrame;
        varying vec4 vAt;
        varying vec2 vP;
        void main() {
          vP = position.xy;
          vAt = uFrame * vec4(position, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uImage;
        uniform float uLive, uGrain;
        varying vec4 vAt;
        varying vec2 vP;
        ${BRUSH_GLSL}
        void main() {
          // vetro dipinto: il riflesso trema appena, coi bordi delle pennellate
          vec2 slip = vec2(noise(vP * 5.0), noise(vP * 5.0 + 9.0)) - 0.5;
          vec3 seen = texture2D(uImage, vAt.xy / vAt.w + slip * 0.006).rgb;
          vec3 sky = mix(vec3(0.78, 0.86, 0.98), vec3(0.93, 0.95, 1.0), wash(vP * 0.8 + 3.0));
          // un velo d'azzurro, e due riflessi di luce in diagonale
          vec3 c = mix(sky, mix(seen, sky, 0.2), uLive);
          float ray = vP.x * 0.9 + vP.y * 0.5 + 0.12 * wash(vP * 2.0);
          float shine = smoothstep(0.1, 0.2, ray) * smoothstep(0.62, 0.5, ray)
            + 0.6 * smoothstep(0.74, 0.8, ray) * smoothstep(0.96, 0.88, ray);
          c = mix(c, vec3(1.0), 0.2 * shine);
          gl_FragColor = vec4(grain(c, uGrain), 1.0);
        }`,
    }),
  );
  glass.frustumCulled = false;

  const eye = new THREE.PerspectiveCamera();
  eye.layers.enable(BEYOND);
  const P = new THREE.Matrix4();
  const crop = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const from = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const look = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const last = new THREE.Matrix4();
  let shown = false;
  let turnOf = 0;

  return {
    glass,
    /** Il riflesso compare e sparisce sfumando (entrando dalla porta) */
    update(near: number) {
      const goal = shown ? 1 : 0;
      uniforms.uLive.value +=
        (goal - uniforms.uLive.value) * (near > 0.98 ? 0.2 : 0.08);
      shown = false;
    },
    render(
      renderer: THREE.WebGLRenderer,
      scene: THREE.Scene,
      camera: THREE.PerspectiveCamera,
      back: string,
      stencil: number,
    ) {
      // a camera ferma il riflesso si ridisegna un fotogramma su tre: cambia poco, e costa
      const fixed =
        uniforms.uLive.value > 0.98 && last.equals(camera.matrixWorld);
      turnOf = (turnOf + 1) % 3;
      if (fixed && turnOf > 0) {
        shown = true;
        return;
      }
      last.copy(camera.matrixWorld);
      glass.updateWorldMatrix(true, false);
      at.setFromMatrixPosition(glass.matrixWorld);
      from.setFromMatrixPosition(camera.matrixWorld);
      turn.extractRotation(glass.matrixWorld);
      normal.set(0, 0, 1).applyMatrix4(turn);
      if (look.copy(from).sub(at).dot(normal) <= 0) return;

      // la camera allo specchio
      eye.position.copy(from).sub(at).reflect(normal).add(at);
      turn.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(turn).add(from);
      look.sub(at).reflect(normal).add(at);
      eye.up.set(0, 1, 0).applyMatrix4(turn).reflect(normal);
      eye.lookAt(look);
      eye.near = camera.near;
      eye.far = camera.far;
      eye.updateMatrixWorld();
      P.copy(camera.projectionMatrix);
      P.elements[8] *= -1;

      // solo il riquadro dello specchio, a tutta risoluzione
      let [x0, x1, y0, y1] = [1, -1, 1, -1];
      for (const sx of [-0.5, 0.5])
        for (const sy of [-0.5, 0.5]) {
          corner
            .set(sx * size.w, sy * size.h, 0, 1)
            .applyMatrix4(glass.matrixWorld)
            .applyMatrix4(eye.matrixWorldInverse)
            .applyMatrix4(P);
          if (corner.w <= 0.01) return;
          x0 = Math.min(x0, corner.x / corner.w);
          x1 = Math.max(x1, corner.x / corner.w);
          y0 = Math.min(y0, corner.y / corner.w);
          y1 = Math.max(y1, corner.y / corner.w);
        }
      x0 = Math.max(-1, x0 - 0.01);
      y0 = Math.max(-1, y0 - 0.01);
      x1 = Math.min(1, x1 + 0.01);
      y1 = Math.min(1, y1 + 0.01);
      if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
      crop.set(
        2 / (x1 - x0),
        0,
        0,
        -(x1 + x0) / (x1 - x0),
        0,
        2 / (y1 - y0),
        0,
        -(y1 + y0) / (y1 - y0),
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      );
      P.premultiply(crop);
      uniforms.uFrame.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(P)
        .multiply(eye.matrixWorldInverse)
        .multiply(glass.matrixWorld);

      // si vede solo ciò che sta davanti al vetro: il piano vicino della camera è lo specchio
      plane.setFromNormalAndCoplanarPoint(normal, at);
      plane.applyMatrix4(eye.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = P.elements;
      q.set(
        (Math.sign(clip.x) + e[8]) / e[0],
        (Math.sign(clip.y) + e[9]) / e[5],
        -1,
        (1 + e[10]) / e[14],
      );
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x;
      e[6] = clip.y;
      e[10] = clip.z + 1;
      e[14] = clip.w;
      eye.projectionMatrix.copy(P);
      eye.projectionMatrixInverse.copy(P).invert();

      // il pelo riflesso è piccolo e dietro a un vetro: bastano pochi gusci
      const furs: { fur: THREE.InstancedMesh; count: number }[] = [];
      scene.traverseVisible((o) => {
        const fur = o as THREE.InstancedMesh;
        const uniform = (fur.material as THREE.ShaderMaterial | undefined)
          ?.uniforms?.uShells;
        if (!fur.isInstancedMesh || !uniform) return;
        furs.push({ fur, count: fur.count });
        fur.count = Math.min(fur.count, SHELLS);
        uniform.value = fur.count;
      });

      const { shadowMap } = renderer;
      const auto = shadowMap.autoUpdate;
      shadowMap.autoUpdate = false; // le ombre sono le stesse
      glass.visible = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(back, 1);
      renderer.state.buffers.stencil.setClear(stencil);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      for (const { fur, count } of furs) {
        fur.count = count;
        (fur.material as THREE.ShaderMaterial).uniforms.uShells.value = count;
      }
      glass.visible = true;
      shadowMap.autoUpdate = auto;
      uniforms.uGrain.value = Math.max(1, renderer.getPixelRatio() * 0.75);
      shown = true;
    },
    dispose: () => target.dispose(),
  };
}
