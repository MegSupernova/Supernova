import * as THREE from "three";

export { breathe, pace } from "../../../scripts/pace";

export const clay = (
  color: string,
  roughness = 0.72,
  extra: THREE.MeshStandardMaterialParameters = {},
) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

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

/** Di una scatola arrotondata cambiano solo le misure: angoli e normali si calcolano una volta */
const corners = new Map<number, { side: Float32Array; normal: Float32Array }>();
function cornersOf(seg: number) {
  const known = corners.get(seg);
  if (known) return known;
  const steps = seg * 2 + 1;
  const cube = new THREE.BoxGeometry(1, 1, 1, steps, steps, steps);
  const flat = cube.toNonIndexed();
  const at = flat.getAttribute("position").array;
  const side = new Float32Array(at.length);
  const normal = new Float32Array(at.length);
  const v = new THREE.Vector3();
  for (let i = 0; i < at.length; i += 3) {
    for (let k = 0; k < 3; k++) side[i + k] = Math.sign(at[i + k]);
    v.set(
      at[i] - (side[i] * 0.5) / steps,
      at[i + 1] - (side[i + 1] * 0.5) / steps,
      at[i + 2] - (side[i + 2] * 0.5) / steps,
    )
      .normalize()
      .toArray(normal, i);
  }
  cube.dispose();
  flat.dispose();
  const made = { side, normal };
  corners.set(seg, made);
  return made;
}

/** Come `RoundedBoxGeometry` di three.js, ma senza coordinate per le immagini: qui le scatole
 *  sono solo dipinte, e quelle erano quasi tutto il suo costo */
export function box(w: number, h: number, d: number, r = 0.06, seg = 3) {
  const { side, normal } = cornersOf(seg);
  const radius = Math.min(r, w / 2, h / 2, d / 2);
  const inner = [w / 2 - radius, h / 2 - radius, d / 2 - radius];
  const at = new Float32Array(side.length);
  for (let i = 0; i < at.length; i++)
    at[i] = inner[i % 3] * side[i] + normal[i] * radius;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(at, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal.slice(), 3));
  return g;
}

export const cylinder = (rTop: number, rBottom: number, h: number, seg = 40) =>
  new THREE.CylinderGeometry(rTop, rBottom, h, seg);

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

/** Forme in una sola: tutte con gli stessi attributi, e tutte con l'indice o tutte senza.
 *  Quella di three.js pesa troppo per quello che serve qui */
export function pile(list: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(list[0].attributes)) {
    const parts = list.map((g) => g.getAttribute(name));
    const { itemSize, normalized } = parts[0];
    const all = new Float32Array(
      parts.reduce((n, a) => n + a.count * itemSize, 0),
    );
    let at = 0;
    for (const { array } of parts) {
      all.set(array, at);
      at += array.length;
    }
    out.setAttribute(
      name,
      new THREE.BufferAttribute(all, itemSize, normalized),
    );
  }
  if (list[0].index) {
    let from = 0;
    out.setIndex(
      list.flatMap((g) => {
        const index = Array.from(g.index?.array ?? [], (i) => i + from);
        from += g.getAttribute("position").count;
        return index;
      }),
    );
  }
  return out;
}

export function merge(list: THREE.BufferGeometry[]) {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  // le scatole non hanno coordinate per le immagini: nel mucchio non le ha nessuno
  if (flat.some((g) => !g.hasAttribute("uv")))
    for (const g of flat) g.deleteAttribute("uv");
  const out = pile(flat);
  for (const g of new Set([...list, ...flat])) g.dispose();
  return out;
}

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
