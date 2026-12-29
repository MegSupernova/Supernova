export const DESTINATIONS = ["ciao", "lavori", "contatti"] as const;
export type Destination = (typeof DESTINATIONS)[number];

export interface PortalPlace {
  x: number;
  z: number;
  rot: number;
  leave: [number, number];
  approach: number;
}

export interface WorldLayout {
  portrait: boolean;
  portals: Record<Destination, PortalPlace>;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    fov: number;
  };
}

const LANDSCAPE: WorldLayout = {
  portrait: false,
  portals: {
    ciao: { x: -8.2, z: -7.6, rot: 0.5, leave: [-1.2, -3.6], approach: 4.2 },
    lavori: { x: 0, z: -12.5, rot: 0, leave: [1.9, -4.2], approach: 4.6 },
    contatti: { x: 8.2, z: -7.6, rot: -0.5, leave: [1.2, -3.6], approach: 4.2 },
  },
  camera: { pos: [0, 5.6, 13], target: [0, 2.1, -5], fov: 42 },
};

const PORTRAIT: WorldLayout = {
  portrait: true,
  portals: {
    ciao: { x: -4.6, z: -5.2, rot: 0.3, leave: [-0.9, -1.6], approach: 2.4 },
    lavori: { x: 0, z: -15, rot: 0, leave: [0.9, -4.5], approach: 5 },
    contatti: {
      x: 4.6,
      z: -5.2,
      rot: -0.3,
      leave: [0.9, -1.6],
      approach: 2.4,
    },
  },
  camera: { pos: [0, 8.2, 20.5], target: [0, 2.3, -4], fov: 50 },
};

const PORTRAIT_ASPECT = 1;
export const layoutFor = (aspect: number) =>
  aspect < PORTRAIT_ASPECT ? PORTRAIT : LANDSCAPE;

export const CLR = {
  bg: "#fbf8ff",
  ink: "#1d1730",
  white: "#ffffff",
  cream: "#fff4e6",
  sky: "#86c5ff",
  lilac: "#c2a6f7",
  violet: "#6f52d9",
  pink: "#ffafd8",
  blush: "#ff7fbf",
  yellow: "#ffcf33",
  grassDeep: "#69a783",
  grass: "#9dd1a0",
  grassTip: "#def0b8",
  grassFar: "#a9d79c",
  soil: "#ecd9c6",
} as const;

export const clamp = (x: number, a: number, b: number) =>
  Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
