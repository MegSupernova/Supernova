const RAD = Math.PI / 180;
/** Gradi d'inclinazione a cui il pupo è girato del tutto */
const FULL = 25;
const clamp = (v: number) => Math.min(1, Math.max(-1, v));

/**
 * Da che parte pende il telefono, da -1 a 1: x positivo se scende il lato destro dello schermo, y se
 * lo schermo si alza verso chi guarda. Si parte dalla direzione della gravità e non dagli angoli:
 * a telefono dritto quelli saltano. In y conta come lo si tiene di solito, quindi lo zero si sposta.
 */
export function createTilt() {
  let rest: number | null = null;
  let turned = 0;
  return (beta: number, gamma: number, screenAngle: number) => {
    const [b, g, s] = [beta * RAD, gamma * RAD, screenAngle * RAD];
    const up = [-Math.cos(b) * Math.sin(g), Math.sin(b)];
    const right = up[0] * Math.cos(s) - up[1] * Math.sin(s);
    const top = up[0] * Math.sin(s) + up[1] * Math.cos(s);
    const pitch = Math.atan2(top, Math.cos(b) * Math.cos(g)) / RAD;
    if (rest === null || turned !== screenAngle) rest = pitch;
    turned = screenAngle;
    // da -180 a 180: a testa in giù l'angolo fa il giro
    const away = ((((pitch - rest + 180) % 360) + 360) % 360) - 180;
    rest += away * 0.004;
    return { x: clamp(-Math.asin(right) / RAD / FULL), y: clamp(away / FULL) };
  };
}
