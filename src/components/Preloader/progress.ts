/*
 * L'andamento della linea. Una curva sola, che rallenta senza mai fermarsi mentre si carica, e
 * una seconda che parte dallo stesso punto e alla stessa velocità quando è tutto pronto: niente
 * tratti da ricominciare. Le curve diventano fotogrammi chiave e le porta avanti il compositore,
 * anche quando il 3D tiene occupato il thread principale.
 */
export type Curve = (seconds: number) => number;

/** Dove arriva, da sola, se il caricamento non finisce mai */
const REACH = 0.94;
const PACE = 2.6;

export const creep: Curve = (s) =>
  REACH * (1 - Math.exp(-Math.max(0, s) / PACE));

/** Da dove si è, con la velocità che si ha, fino al 100% */
export function finale(from: number, speed: number) {
  const left = 1 - from;
  const seconds = Math.min(1.5, Math.max(0.5, left * 1.7));
  // oltre 3 la curva supererebbe il traguardo e tornerebbe indietro
  const start = Math.min(3 * left, speed * seconds);
  const curve: Curve = (s) => {
    const u = Math.min(1, Math.max(0, s / seconds));
    const eased = u * u * (3 - 2 * u);
    return from + left * eased + start * u * (1 - u) ** 2;
  };
  return { curve, seconds };
}

/** Quando la curva arriva a `value` (è sempre crescente) */
export function whenAt(curve: Curve, value: number, seconds: number) {
  let lo = 0;
  let hi = seconds;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (curve(mid) < value) lo = mid;
    else hi = mid;
  }
  return hi;
}
