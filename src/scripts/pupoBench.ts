import * as THREE from "three";
import { createLighting } from "../components/Pupo/Pupo.lighting";
import {
  buildPupo,
  QUALITY_HIGH,
  QUALITY_LOW,
} from "../components/Pupo/Pupo.model";

type Mode = "beauty" | "nofur" | "clay" | "wire" | "normals";
interface View {
  yaw: number;
  pitch: number;
  mode: Mode;
  zoom: number;
  target: [number, number, number];
  low: boolean;
  /** sorriso (0..1), uguale sui due lati */
  smile: number;
  /** caduta: pavimento rispetto al centro del corpo (raggi; -100 = niente) e schiacciamento */
  floor: number;
  stretch: number;
}

/** Banco di prova del pupo: camera in orbita, modalità di analisi, misure di costo */
export function setupPupoBench() {
  const canvas = document.querySelector<HTMLCanvasElement>(".Bench");
  const info = document.querySelector<HTMLElement>(".Bench__Info");
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
  const lighting = createLighting(renderer, scene, false);

  let model = buildPupo(QUALITY_HIGH, renderer);
  scene.add(model.root);

  const clay = new THREE.MeshStandardMaterial({
    color: "#bdbdc4",
    roughness: 0.55,
  });
  const wire = new THREE.MeshBasicMaterial({
    color: "#1d1730",
    wireframe: true,
  });
  const normals = new THREE.MeshNormalMaterial();
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

  const view: View = {
    yaw: 0,
    pitch: 0,
    mode: "beauty",
    zoom: 1,
    target: [0, -0.05, 0],
    low: false,
    smile: 0,
    floor: -100,
    stretch: 1,
  };

  const apply = () => {
    for (const m of model.meshes) {
      if (!originals.has(m)) originals.set(m, m.material);
      const isFur = m.name === "pelo";
      m.visible = !(isFur && view.mode !== "beauty");
      m.material =
        view.mode === "clay"
          ? clay
          : view.mode === "wire"
            ? wire
            : view.mode === "normals"
              ? normals
              : (originals.get(m) as THREE.Material);
    }
    const dist = 1.45 / Math.sin(THREE.MathUtils.degToRad(13)) / view.zoom;
    const yaw = THREE.MathUtils.degToRad(view.yaw);
    const pitch = THREE.MathUtils.degToRad(view.pitch);
    const t = new THREE.Vector3(...view.target);
    camera.position.set(
      t.x + dist * Math.sin(yaw) * Math.cos(pitch),
      t.y + dist * Math.sin(pitch),
      t.z + dist * Math.cos(yaw) * Math.cos(pitch),
    );
    camera.lookAt(t);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    if (info) info.textContent = JSON.stringify(view);
  };

  const stats = () => {
    const gl = renderer.getContext();
    renderer.render(scene, camera);
    gl.finish();
    const n = 30;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) renderer.render(scene, camera);
    gl.finish();
    const ms = (performance.now() - t0) / n;
    let triangles = 0;
    for (const m of model.meshes) {
      if (!m.visible) continue;
      const idx = m.geometry.getIndex();
      const tris =
        (idx ? idx.count : m.geometry.getAttribute("position").count) / 3;
      triangles += tris * (m instanceof THREE.InstancedMesh ? m.count : 1);
    }
    return {
      triangles,
      calls: renderer.info.render.calls,
      msPerFrame: Math.round(ms * 100) / 100,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs?.length,
    };
  };

  const set = (next: Partial<View>) => {
    if (next.low !== undefined && next.low !== view.low) {
      scene.remove(model.root);
      model.dispose();
      originals.clear();
      model = buildPupo(next.low ? QUALITY_LOW : QUALITY_HIGH, renderer);
      scene.add(model.root);
    }
    Object.assign(view, next);
    model.setSmile(view.smile, view.smile);
    const wide = 1 / Math.sqrt(view.stretch);
    model.head.scale.set(wide, view.stretch, wide);
    model.setFloor(view.floor);
    apply();
    return view;
  };

  const params = new URLSearchParams(location.search);
  set({
    yaw: Number(params.get("yaw") ?? 0),
    pitch: Number(params.get("pitch") ?? 0),
    mode: (params.get("mode") as Mode) ?? "beauty",
    zoom: Number(params.get("zoom") ?? 1),
    smile: Number(params.get("smile") ?? 0),
  });

  Object.assign(window, {
    bench: {
      set,
      stats,
      lighting,
      scene,
      renderer,
      fur: () => model.fur,
      render: apply,
    },
  });
}
