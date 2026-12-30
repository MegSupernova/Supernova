/*
 * Il 3D si costruisce sulla stessa corsia dei tocchi e dello scroll: qui i lavori lunghi si
 * spezzano, così la pagina risponde anche mentre il mondo nasce.
 */

/** Oltre questo tempo (ms) non si aspetta il disegno: a scheda nascosta non arriva mai */
const NO_FRAME = 60;

let since = 0;

/** Lascia respirare la pagina tra un pezzo di mondo e l'altro: si riparte solo dopo che il
 *  browser ha disegnato, così due pezzi non finiscono mai nello stesso fotogramma */
export const breathe = () =>
  new Promise<void>((done) => {
    const timer = window.setTimeout(done, NO_FRAME);
    requestAnimationFrame(() => {
      window.clearTimeout(timer);
      window.setTimeout(done, 0);
    });
  }).then(() => {
    since = performance.now();
  });

/** Quanto si lavora di fila (ms) prima di lasciare il passo: su un telefono lento, un colpo di
 *  dito aspetta al massimo questo */
const SLICE = 5;
const turns: (() => void)[] = [];
const channel = new MessageChannel();
channel.port1.onmessage = () => turns.shift()?.();

/** Da mettere tra un pezzetto e l'altro: se si è lavorato abbastanza, il resto va in un altro
 *  turno. Non aspetta il disegno, quindi non allunga il caricamento. */
export async function pace() {
  if (performance.now() - since < SLICE) return;
  await new Promise<void>((done) => {
    turns.push(done);
    channel.port2.postMessage(null);
  });
  since = performance.now();
}
