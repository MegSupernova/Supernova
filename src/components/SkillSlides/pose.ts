export interface Room {
  /** larghezza dello schermo */
  width: number;
  /** spazio in altezza per il nome, dall'alto */
  top: number;
  bottom: number;
  /** distanza dai bordi */
  gap: number;
}

// parte e arriva piano, senza cambi di velocità bruschi
const soft = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * t * (t * (6 * t - 15) + 10);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Dove sta il nome gigante nel suo pannello. `x` è la posizione del pannello in schermi: 1 deve ancora
 * entrare da destra, 0 riempie lo schermo, -1 è uscito a sinistra. Entra in piedi, appeso in alto a
 * sinistra, si sdraia in basso, e uscendo si rialza sul bordo destro: sta sempre nella parte che si vede.
 */
export function namePose(x: number, w: number, h: number, room: Room) {
  const leaving = x < 0;
  const seen = 1 - Math.abs(x);
  const up = 1 - (leaving ? soft(0.1, 0.95, seen) : soft(0.15, 1, seen));
  const angle = (leaving ? -90 : 90) * up;
  const rad = (Math.abs(angle) * Math.PI) / 180;
  const halfW = (Math.cos(rad) * w + Math.sin(rad) * h) / 2;
  const halfH = (Math.sin(rad) * w + Math.cos(rad) * h) / 2;
  const left = room.gap + halfW;
  const low = room.bottom - halfH;
  return {
    angle,
    x: (leaving ? mix(left, room.width - room.gap - halfW, up) : left) - w / 2,
    y: (leaving ? low : mix(low, room.top + halfH, up)) - h / 2,
  };
}
