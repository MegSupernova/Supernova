/*
 * Progetto del giardino: dove sta ogni pianta e perché. Solo dati, le forme sono in
 * `flora.ts` e la messa a dimora in `Garden.ts`.
 *
 * L'idea: il vento viene dal mare. A sinistra, verso le colline, è riparato e umido:
 * alberi, foglie larghe, spighe alte. A destra, verso la spiaggia, è sole e sabbia:
 * rosmarino, fiori colorati, erbe. In mezzo il prato resta vuoto, perché è lì che
 * sta il pupo; le margherite sono sparse uguali dappertutto, i tulipani seguono le strade.
 *
 * Misure in raggi del pupo, x a destra, z verso chi guarda.
 */

import type { Destination } from "./config";

export type Tone = "verde" | "lilla" | "blu" | "oliva";
export type Petal = "rosaChiaro" | "rosaScuro" | "rosso" | "giallo";
export type Leafage = "giungla" | "laguna";
export type Accent = "corallo" | "cobalto" | "prugna" | "limone" | "rosa";
export type TreeKind = "tondo" | "slanciato" | "pino" | "fiorito" | "doppio";
export type TreeTone = "foglia" | "fresco" | "pino" | "cipresso" | "fiore";

/** Due colori che si alternano, un fiore sì e uno no */
type Pair = [Petal, Petal];
/** Filare sui due lati di una strada */
export interface TulipRow {
  along: Destination;
  colors: Pair;
  h: number;
  /** passo tra un fiore e l'altro */
  step: number;
}
/** Margherite su tutto il prato, alla stessa distanza l'una dall'altra */
interface Meadow {
  gap: number;
  x: [number, number];
  z: [number, number];
}
/** Una pianta: posto e grandezza */
export type Spot = [x: number, z: number, size: number];

export interface GardenPlan {
  trees: { x: number; z: number; s: number; kind: TreeKind; tone: TreeTone }[];
  shrubs: [...Spot, Tone][];
  lavender: Spot[];
  rosemary: Spot[];
  tulipRows: TulipRow[];
  daisies: Meadow;
  /** foglie larghe: i punti di forza */
  leaves: [...Spot, Leafage][];
  /** erbe a nastro */
  reeds: Spot[];
  spires: [...Spot, Accent, number][];
  dahlias: [...Spot, Accent, number][];
  cosmos: [...Spot, Accent, number][];
}

const LANDSCAPE: GardenPlan = {
  trees: [
    // il bosco a sinistra scende dalle colline: grandi in fondo, uno piccolo davanti
    { x: -14.6, z: -10.4, s: 1.12, kind: "tondo", tone: "foglia" },
    { x: -11.4, z: -16.4, s: 1.05, kind: "slanciato", tone: "cipresso" },
    { x: -12.9, z: -17.6, s: 0.8, kind: "slanciato", tone: "cipresso" },
    { x: -18.5, z: -16.5, s: 1.2, kind: "doppio", tone: "fresco" },
    { x: -17.6, z: -4.2, s: 1.05, kind: "doppio", tone: "fresco" },
    // il ciliegio, da solo, tra due facciate: si vede da ogni strada
    { x: -7, z: -17.2, s: 1.02, kind: "fiorito", tone: "fiore" },
    // i pini piegati dal vento, verso il mare: a destra pochi alberi, la vista resta aperta
    { x: 5.7, z: -18, s: 1.06, kind: "pino", tone: "pino" },
    { x: 13.4, z: -6.4, s: 0.8, kind: "pino", tone: "pino" },
  ],
  shrubs: [
    // massa grande a sinistra, a scalare verso la porta rosa
    [-13.2, -5.4, 1.15, "verde"],
    [-11.4, -4.3, 0.78, "oliva"],
    [-10.5, -5.7, 0.5, "lilla"],
    [-14.8, -1.6, 0.95, "blu"],
    // tra ciao e Portfolio: chiudono il fondo sotto il ciliegio
    [-6.4, -12.4, 1.05, "verde"],
    [-7.9, -13.6, 0.8, "blu"],
    [-5.5, -10.9, 0.5, "oliva"],
    // tra Portfolio e contatti: bassi, si deve vedere la spiaggia
    [6.3, -13.3, 0.95, "oliva"],
    [7.5, -12.2, 0.55, "verde"],
    // fianco della porta gialla
    [11.5, -6.5, 0.7, "oliva"],
    [11.9, -4.6, 0.44, "verde"],
  ],
  // davanti al Portfolio, sparsa ai due lati della strada: un viola che riprende la cornice.
  // Piante distanti, di misure diverse, mai a specchio
  lavender: [
    [-4.15, -10.35, 0.95],
    [-2.75, -10.6, 1.1],
    [-1.75, -9.5, 0.8],
    [-3.45, -8.75, 1],
    [-2, -7.35, 0.86],
    [2.05, -10.5, 1.08],
    [3.6, -10.2, 0.88],
    [2.75, -8.95, 1],
    [4.45, -8.8, 0.8],
    [2.5, -7.1, 0.86],
  ],
  // scuro e in piedi: chiude il prato verso la spiaggia; l'altro contro il cespuglio vicino al Portfolio
  rosemary: [
    [8.35, -1.35, 1.36],
    [9.4, -2.35, 1.12],
    [5.35, -10.7, 1.15],
  ],
  // accompagnano alle due porte laterali, ognuna coi suoi colori; la strada del Portfolio
  // resta senza
  tulipRows: [
    { along: "ciao", colors: ["rosaChiaro", "rosaScuro"], h: 0.86, step: 0.62 },
    { along: "contatti", colors: ["rosso", "giallo"], h: 0.86, step: 0.62 },
  ],
  daisies: { gap: 1.05, x: [-17, 14], z: [-19, 8] },
  leaves: [
    // un solo gruppo di foglie grandi incornicia il lato in ombra
    [-7.75, 1.15, 1.6, "giungla"],
    [-12.2, -2.6, 1.8, "laguna"],
    [-5.1, -9.7, 0.95, "laguna"],
    [7.75, 0.75, 1.15, "laguna"],
  ],
  reeds: [
    [-6.9, 2.5, 1.05],
    [-9.7, -1.4, 1.3],
    [9.9, -0.95, 1.2],
    [11.1, -2.6, 1.35],
    [6.9, -10.7, 1],
  ],
  spires: [
    [-10.5, -3, 1.4, "prugna", 5],
    [-6.9, -10.9, 1.25, "cobalto", 4],
    // l'aiuola a destra, che risponde alle foglie grandi di sinistra: blu alto in fondo,
    // rosa in mezzo, giallo e corallo davanti, una foglia larga a chiudere
    [7.05, -0.55, 1.3, "cobalto", 5],
  ],
  dahlias: [
    [-8.7, 0.1, 1.05, "corallo", 3],
    [6.75, 1.5, 0.82, "limone", 3],
    [5.35, 0.75, 0.74, "corallo", 3],
  ],
  cosmos: [
    [9.6, -4.3, 1.05, "rosa", 3],
    [6.25, 0.3, 0.92, "rosa", 4],
  ],
};

/** Telefoni in verticale: stesso racconto, il campo è stretto e profondo */
const PORTRAIT: GardenPlan = {
  trees: [
    { x: -6.9, z: -15.6, s: 1.02, kind: "tondo", tone: "foglia" },
    { x: -9, z: -21, s: 1.1, kind: "slanciato", tone: "cipresso" },
    { x: -5.4, z: -24, s: 0.95, kind: "fiorito", tone: "fiore" },
    { x: 5.6, z: -18.5, s: 0.98, kind: "pino", tone: "pino" },
  ],
  shrubs: [
    [-6.7, -4.7, 0.72, "verde"],
    [-6.6, -11.6, 1.05, "verde"],
    [-5.3, -13.2, 0.7, "oliva"],
    [-5.2, -17.6, 1.1, "blu"],
    [5.3, -13.4, 0.78, "oliva"],
    [6.5, -4.4, 0.5, "oliva"],
  ],
  lavender: [
    [-2.9, -12.9, 1],
    [-1.75, -12.3, 0.85],
    [-2.3, -10.8, 0.95],
    [-1.6, -9.1, 0.8],
    [2, -12.8, 1],
    [3.2, -12.2, 0.85],
    [2.2, -10.9, 0.9],
    [1.95, -9, 0.8],
  ],
  rosemary: [
    [3.85, 0.65, 1.05],
    [4.9, -10.2, 1.15],
  ],
  // accompagnano alle due porte laterali, ognuna coi suoi colori; la strada del Portfolio
  // resta senza
  tulipRows: [
    { along: "ciao", colors: ["rosaChiaro", "rosaScuro"], h: 0.84, step: 0.6 },
    { along: "contatti", colors: ["rosso", "giallo"], h: 0.84, step: 0.6 },
  ],
  daisies: { gap: 1, x: [-9, 9], z: [-19, 13] },
  leaves: [
    [-5.45, 1.75, 1.35, "giungla"],
    [-5.4, -9.4, 1.1, "laguna"],
  ],
  reeds: [
    [-4.5, 3.4, 1.05],
    [5.1, 1.75, 1.1],
    [5.9, -11.6, 1.1],
  ],
  spires: [
    [-5.7, -1.7, 1.25, "prugna", 4],
    [4, 1.75, 1.15, "cobalto", 4],
  ],
  dahlias: [
    [-4.6, 6, 0.95, "corallo", 2],
    [3.75, 3.5, 0.8, "limone", 3],
  ],
  cosmos: [[2.95, 2.35, 0.85, "rosa", 3]],
};

export const planFor = (portrait: boolean) => (portrait ? PORTRAIT : LANDSCAPE);

/** Raggio occupato a terra dalle piante a cuscino, per unità di grandezza */
export const FOOT = {
  lavender: 0.5,
  rosemary: 0.55,
  leaves: 0.5,
  reeds: 0.35,
  shrubs: 1.05,
} as const;

/** Impronte: qui non crescono né erba né fiori, così niente si compenetra */
export const footprints = (plan: GardenPlan) =>
  (Object.keys(FOOT) as (keyof typeof FOOT)[]).flatMap((kind) =>
    plan[kind].map(([x, z, size]) => ({ kind, x, z, r: size * FOOT[kind] })),
  );
