import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/*
 * Cassetta degli attrezzi del mondo: materiali e forme morbide.
 * Tutto è procedurale (nessun modello da scaricare) e ha lo stesso trattamento:
 * spigoli smussati, superfici opache come argilla, pochi accenti lucidi.
 */

/** Oltre questo tempo (ms) non si aspetta il disegno: a scheda nascosta non arriva mai */
const NO_FRAME = 60;

/** Lascia respirare la pagina tra un pezzo di mondo e l'altro: si riparte solo dopo che il
 *  browser ha disegnato, così due pezzi non finiscono mai nello stesso fotogramma */
export const breathe = () =>
  new Promise<void>((done) => {
    const timer = window.setTimeout(done, NO_FRAME);
    requestAnimationFrame(() => {
      window.clearTimeout(timer);
      window.setTimeout(done, 0);
    });
  });

export const clay = (
  color: string,
  roughness = 0.72,
  extra: THREE.MeshStandardMaterialParameters = {},
) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

/** Superficie smaltata: ceramica, plastica lucida, vetro dipinto */
export const glaze = (
  color: string,
  roughness = 0.28,
  extra: THREE.MeshStandardMaterialParameters = {},
) => clay(color, roughness, extra);

export function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export const box = (w: number, h: number, d: number, r = 0.06, seg = 3) =>
  new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));

export const cylinder = (rTop: number, rBottom: number, h: number, seg = 40) =>
  new THREE.CylinderGeometry(rTop, rBottom, h, seg);

/** Solido di rotazione da un profilo [raggio, altezza] */
export const lathe = (profile: [number, number][], seg = 48) =>
  new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    seg,
  );

export const tube = (
  points: [number, number, number][],
  radius: number,
  segments = 48,
  radial = 8,
) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    segments,
    radius,
    radial,
  );

export function extrude(
  shapes: THREE.Shape | THREE.Shape[],
  depth: number,
  bevel: number,
  curveSegments = 12,
) {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments,
  });
  g.translate(0, 0, bevel);
  return g;
}

export function roundedRect(w: number, h: number, r: number, y0 = -h / 2) {
  const s = new THREE.Shape();
  const x = w / 2;
  const y1 = y0 + h;
  s.moveTo(-x + r, y0);
  s.lineTo(x - r, y0);
  s.absarc(x - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y1 - r);
  s.absarc(x - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y1);
  s.absarc(-x + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, y0 + r);
  s.absarc(-x + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export function merge(list: THREE.BufferGeometry[]) {
  // estrusioni (senza indice) e solidi (con indice) insieme: tutto senza indice
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(flat);
  for (const g of new Set([...list, ...flat])) g.dispose();
  return out;
}

/** Istanze da una lista di trasformazioni (e colori) */
export function instances(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: {
    p: [number, number, number];
    r?: [number, number, number];
    s?: number | [number, number, number];
    c?: string;
  }[],
) {
  const m = new THREE.InstancedMesh(geometry, material, items.length);
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach(({ p, r = [0, 0, 0], s = 1, c }, i) => {
    o.position.set(...p);
    o.rotation.set(...r);
    if (typeof s === "number") o.scale.setScalar(s);
    else o.scale.set(...s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (c) m.setColorAt(i, color.set(c));
  });
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
      m.map?.dispose();
      m.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}
