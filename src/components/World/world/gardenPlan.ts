export type Tone = "verde" | "lilla" | "blu" | "oliva";
export type Petal = "rosaChiaro" | "rosaScuro" | "rosso" | "giallo";
export type TreeKind = "tondo" | "pino" | "doppio";
export type TreeTone = "foglia" | "fresco" | "pino";

interface Meadow {
  gap: number;
  tulips: number;
  x: [number, number];
  z: [number, number];
}
export type Spot = [x: number, z: number, size: number];

export interface GardenPlan {
  trees: { x: number; z: number; s: number; kind: TreeKind; tone: TreeTone }[];
  shrubs: [...Spot, Tone][];
  rosemary: Spot[];
  meadow: Meadow;
}

const LANDSCAPE: GardenPlan = {
  trees: [
    { x: -14.6, z: -10.4, s: 1.12, kind: "tondo", tone: "foglia" },
    { x: -17.6, z: -4.2, s: 1.05, kind: "doppio", tone: "fresco" },
    { x: 10.9, z: -5, s: 1.2, kind: "pino", tone: "pino" },
  ],
  shrubs: [
    [-13.2, -5.4, 1.15, "verde"],
    [-11.4, -4.3, 0.78, "oliva"],
    [-10.5, -5.7, 0.5, "lilla"],
    [-14.8, -1.6, 0.95, "blu"],
    [-6.4, -12.4, 1.05, "verde"],
    [-7.9, -13.6, 0.8, "blu"],
    [-5.5, -10.9, 0.5, "oliva"],
    // tra Portfolio e contatti: bassi, si deve vedere la spiaggia
    [6.3, -13.3, 0.95, "oliva"],
    [7.5, -12.2, 0.55, "verde"],
    [11.5, -6.5, 0.7, "oliva"],
    [11.9, -4.6, 0.44, "verde"],
  ],
  rosemary: [
    [-5.35, -10.7, 1.15],
    [5.35, -10.7, 1.15],
  ],
  meadow: { gap: 0.98, tulips: 0.43, x: [-17, 14], z: [-19, 8] },
};

const PORTRAIT: GardenPlan = {
  trees: [{ x: -6.9, z: -15.6, s: 1.02, kind: "tondo", tone: "foglia" }],
  shrubs: [
    [-8, -4.7, 0.72, "verde"],
    [-6.6, -11.6, 1.05, "verde"],
    [-5.3, -13.2, 0.7, "oliva"],
    [-5.2, -17.6, 1.1, "blu"],
    [5.3, -13.4, 0.78, "oliva"],
    [7.7, -4.4, 0.5, "oliva"],
  ],
  rosemary: [
    [-4.9, -10.2, 1.15],
    [4.9, -10.2, 1.15],
  ],
  meadow: { gap: 0.95, tulips: 0.43, x: [-9, 9], z: [-19, 13] },
};

export const planFor = (portrait: boolean) => (portrait ? PORTRAIT : LANDSCAPE);

const FOOT = {
  rosemary: 0.55,
  shrubs: 1.05,
} as const;

export const footprints = (plan: GardenPlan) =>
  (Object.keys(FOOT) as (keyof typeof FOOT)[]).flatMap((kind) =>
    plan[kind].map(([x, z, size]) => ({ kind, x, z, r: size * FOOT[kind] })),
  );
