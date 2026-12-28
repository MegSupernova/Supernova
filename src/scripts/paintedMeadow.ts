import * as THREE from "three";
import {
  DESTINATIONS,
  type Destination,
  layoutFor,
} from "../components/World/world/config";
import { createEnvironment } from "../components/World/world/EnvironmentManager";
import { SHORE_GLSL, shoreShift } from "../components/World/world/Landscape";
import { createPortalSystem } from "../components/World/world/PortalSystem";
import { WorldPath } from "../components/World/world/WorldPath";
import { isMotionPaused } from "./motion";
import {
  POSTER_DOOR,
  POSTER_GRASS,
  POSTER_GROUND,
  POSTER_RIDGE,
  POSTER_SHORE,
  posterBase,
  posterSky,
} from "./posterStyle";

/*
 * Prova: prende il prato vero (terreno, giardino, porte) e gli cambia i materiali con quelli di
 * posterStyle.ts. Vedi src/pages/test-poster.astro.
 */

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

const time = { value: 0 };

function backdrop(shore: number, portrait: boolean) {
  const uniforms = {
    uTime: time,
    uShore: { value: shore },
    uGrain: { value: 1 },
  };
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: posterSky(portrait),
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -10;
  m.onBeforeRender = (renderer) => {
    uniforms.uGrain.value = Math.max(1, renderer.getPixelRatio() * 0.75);
  };
  return m;
}

interface Look {
  /** codice che decide il colore, al posto di quello dei vertici */
  color?: string;
  uniforms?: Shader["uniforms"];
}

/** Ridipinge un pezzo del mondo nello stile poster: stessa forma, altro materiale */
function repaint(m: THREE.Mesh, look: Look) {
  const old = m.material as THREE.MeshStandardMaterial;
  const g = m.geometry;
  const n = g.getAttribute("position").count;
  if (!g.hasAttribute("color"))
    g.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3),
    );
  const tinted = g.hasAttribute("aTint");
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.side = old.side;
  if (old.color) material.color.copy(old.color);
  material.customProgramCacheKey = () =>
    `poster-${tinted}-${look.color?.length ?? 0}`;
  material.onBeforeCompile = (s) => {
    posterBase(s, !!look.color);
    Object.assign(s.uniforms, look.uniforms);
    if (tinted)
      s.vertexShader = s.vertexShader.replace(
        "#include <common>",
        "#include <common>\nattribute float aTint;",
      );
    // i colori del mondo sono lineari, quelli del dipinto sono già dello schermo
    s.vertexShader = s.vertexShader.replace(
      "#include <color_vertex>",
      `#include <color_vertex>
      ${tinted ? "vColor.rgb = mix(color.rgb, vColor.rgb, aTint);" : ""}
      vColor.rgb = pow(vColor.rgb, vec3(0.4545));`,
    );
    if (look.color)
      s.fragmentShader = s.fragmentShader
        .replace("#include <color_fragment>", look.color)
        .replace(
          "void main() {",
          `uniform sampler2D uMask;\n${SHORE_GLSL}\n${POSTER_SHORE}\nvoid main() {`,
        );
  };
  m.material = material;
  old.dispose();
}

/** Erba: pochi fili, come colpi di pennello */
function thinGrass(m: THREE.Mesh, material: THREE.ShaderMaterial) {
  const g = m.geometry as THREE.InstancedBufferGeometry;
  g.instanceCount = Math.round(g.instanceCount * 0.2);
  material.vertexShader = material.vertexShader.replace("0.042 *", "0.085 *");
  material.fragmentShader = POSTER_GRASS;
  material.needsUpdate = true;
}

type Shared = Record<string, THREE.IUniform>;
type MaskOf = (material: THREE.Material) => THREE.IUniform;

const sizeOf = (g: THREE.BufferGeometry) => {
  g.computeBoundingSphere();
  return g.boundingSphere?.radius ?? 1;
};

function paintPoster(meshes: THREE.Mesh[], shared: Shared, maskOf: MaskOf) {
  for (const m of meshes) {
    const material = m.material as THREE.Material;
    if (material.name === "terreno")
      repaint(m, {
        color: POSTER_GROUND,
        uniforms: { ...shared, uMask: maskOf(material) },
      });
    else if (material.name === "erba")
      thinGrass(m, material as THREE.ShaderMaterial);
    else if (material instanceof THREE.MeshStandardMaterial)
      repaint(
        m,
        sizeOf(m.geometry) > 60
          ? {
              color: POSTER_RIDGE,
              uniforms: { ...shared, uMask: { value: null } },
            }
          : {},
      );
    else if (material instanceof THREE.ShaderMaterial) {
      if (material.uniforms.uColor) paintDoor(material, POSTER_DOOR);
      else m.visible = false; // cielo, mare, nuvole: li fa lo sfondo
    }
  }
}

function paintDoor(material: THREE.ShaderMaterial, fragment: string) {
  material.vertexShader =
    "varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  material.fragmentShader = fragment;
}

export async function setupPaintedMeadow() {
  const canvas = document.querySelector<HTMLCanvasElement>(".Prato__Canvas");
  const pupo = document.querySelector<HTMLElement>(".Prato__Pupo");
  if (!canvas || !pupo) return;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    stencil: true,
  });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const width = canvas.clientWidth;
  const layout = layoutFor(width / canvas.clientHeight);
  const { portrait } = layout;
  const shore = shoreShift(portrait);
  const camera = new THREE.PerspectiveCamera(layout.camera.fov, 1, 0.1, 400);
  camera.position.set(...layout.camera.pos);
  camera.lookAt(...layout.camera.target);

  const paths = {} as Record<Destination, WorldPath>;
  for (const d of DESTINATIONS)
    paths[d] = new WorldPath(d, layout.portals[d], [0, -4]);
  const env = await createEnvironment(paths, portrait);
  const portals = await createPortalSystem(layout.portals, {
    portrait,
    lowPower: portrait,
    breeze: env.breeze,
  });
  scene.add(env.group, portals.group, backdrop(shore, portrait));

  const shared = { uTime: time, uShore: { value: shore } };
  const meshes: THREE.Mesh[] = [];
  for (const root of [env.group, portals.group])
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
  const maskOf = (material: THREE.Material) => {
    // la mappa delle strade sta nelle uniform del materiale vero
    const s = { uniforms: {}, vertexShader: "", fragmentShader: "" };
    material.onBeforeCompile(s as Shader, renderer);
    return (s.uniforms as Shader["uniforms"]).uMask;
  };
  paintPoster(meshes, shared, maskOf);

  // una luce sola, per le ombre
  const sun = new THREE.DirectionalLight("#ffffff", 1);
  sun.position.set(-12, 22, 12);
  sun.target.position.set(0, 0, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(portrait ? 1024 : 2048);
  Object.assign(sun.shadow.camera, {
    left: -20,
    right: 20,
    top: 20,
    bottom: -20,
    far: 70,
  });
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const draw = () => renderer.render(scene, camera);
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, portrait ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // il pupo, col suo riquadro, appoggiato dove cade nel prato vero
    const at = new THREE.Vector3(0, 1, 0).project(camera);
    const far = camera.position.distanceTo(new THREE.Vector3(0, 1, 0));
    const unit =
      h / (2 * far * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    pupo.style.left = `${(at.x * 0.5 + 0.5) * 100}%`;
    pupo.style.top = `${(0.5 - at.y * 0.5) * 100}%`;
    pupo.style.width = `${unit * 3.4}px`;
    draw();
  };
  resize();
  renderer.shadowMap.autoUpdate = false; // niente si sposta: l'ombra si calcola una volta
  window.addEventListener("resize", resize);

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (still.matches || isMotionPaused()) return;
    time.value += dt;
    env.breeze.uTime.value = time.value;
    draw();
  });
}
