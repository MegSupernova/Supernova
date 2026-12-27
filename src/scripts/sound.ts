/*
 * Audio del sito, spento di base. Si accende solo con l'interruttore nella navbar
 * (gesto dell'utente: i browser bloccano l'audio partito da solo) e la scelta
 * resta salvata per le visite successive.
 *
 * - Click: ogni volta che si clicca qualcosa di interattivo suona un tic breve,
 *   lo stesso di meg-supernova-ui (30 ms di rumore filtrato attorno ai 3 kHz).
 *   Generato al volo con Web Audio: nessun file da scaricare.
 * - Uscendo dalla pagina (scheda nascosta) il volume scende e l'audio si ferma;
 *   rientrando riparte e il volume risale.
 *
 * Gli altri moduli ascoltano l'evento "sound:change" su window
 * (detail: { enabled }) e chiedono il contesto con soundContext().
 */

const STORAGE_KEY = "sound";
const FADE = 0.6; // secondi per abbassare / rialzare il volume
const CLICK_TARGETS =
  'a[href], button, [role="button"], summary, label, select';

// tic del click: rumore bianco in una finestra breve, passa-banda morbido
const CLICK_LENGTH = 0.03;
const CLICK_GAIN = 0.25;
const CLICK_FREQ = 3000;
const CLICK_Q = 1.5;

let enabled = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let suspendTimer = 0;
let started = false;

/** Il suono è acceso? */
export function isSoundOn() {
  return enabled;
}

/** Contesto e uscita principale (solo con il suono acceso). */
export function soundContext() {
  return enabled && ctx && master ? { ctx, master } : null;
}

export function setSound(on: boolean) {
  if (on === enabled) {
    // già acceso (scelta salvata): dentro un gesto il contesto si sblocca
    if (on) wake();
    return;
  }
  enabled = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // archiviazione non disponibile (navigazione privata): vale solo per questa visita
  }
  if (on) {
    wake();
    playClick(); // conferma: il primo tic dice che il suono è acceso
  } else {
    fadeTo(0);
  }
  window.dispatchEvent(
    new CustomEvent("sound:change", { detail: { enabled } }),
  );
}

export function toggleSound() {
  setSound(!enabled);
}

/** Il tic del click (solo con il suono acceso). Esce diretto, senza dissolvenza. */
export function playClick() {
  if (!enabled || !ctx) return;
  const ac = ctx;
  const dest = ac.destination;
  noise ??= makeNoise(ac);

  const t = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = CLICK_FREQ;
  filter.Q.value = CLICK_Q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(CLICK_GAIN, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + CLICK_LENGTH);
  src.connect(filter).connect(gain).connect(dest);
  src.start(t);
}

/**
 * Suono d'ingresso nel sito: due note morbide che salgono (sintetizzate,
 * nessun file). Solo con il suono acceso.
 */
export function playEnter() {
  if (!enabled || !ctx) return;
  const ac = ctx;
  const t = ac.currentTime + 0.05;
  const notes = [
    { freq: 523.25, at: 0 }, // do
    { freq: 783.99, at: 0.12 }, // sol
  ];
  for (const { freq, at } of notes) {
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const gain = ac.createGain();
    const start = t + at;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + 1);
  }
}

/** Da chiamare una volta, dal layout. */
export function setupSound() {
  if (started) return;
  started = true;

  try {
    enabled = localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    enabled = false;
  }
  // l'interruttore può essersi disegnato prima di questa lettura: va riallineato, o
  // entrando con l'audio già acceso dalla visita precedente resterebbe spento
  if (enabled)
    window.dispatchEvent(
      new CustomEvent("sound:change", { detail: { enabled } }),
    );

  // il contesto audio nasce (o si sblocca) solo dentro un gesto dell'utente
  const unlock = () => {
    if (enabled) wake();
  };
  document.addEventListener("pointerdown", unlock, { capture: true });
  document.addEventListener("keydown", unlock, { capture: true });

  // click su qualunque elemento interattivo (fase di cattura: arriva anche se
  // il componente ferma la propagazione)
  document.addEventListener(
    "click",
    (event) => {
      if (!enabled || !(event.target instanceof Element)) return;
      const target = event.target.closest(CLICK_TARGETS);
      if (target && !target.matches(":disabled")) playClick();
    },
    { capture: true },
  );

  // fuori dalla pagina il volume scende e l'audio si ferma; dentro riparte
  document.addEventListener("visibilitychange", () => {
    if (!enabled || !ctx) return;
    if (document.hidden) fadeTo(0);
    else wake();
  });
}

/** Crea o riprende il contesto e riporta su il volume. */
function wake() {
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // il contesto nasce al primo gesto: chi aspettava per suonare ora può (ambience.ts)
    window.dispatchEvent(new CustomEvent("sound:ready"));
  }
  window.clearTimeout(suspendTimer);
  const ac = ctx;
  if (ac.state === "suspended")
    ac.resume().then(() => {
      // mentre ripartiva si può aver spento l'audio, o lasciato la scheda
      if (enabled && !document.hidden) fadeTo(1);
      else fadeTo(0);
    });
  else fadeTo(1);
}

/** Porta il volume a `target`; a zero, finita la discesa, ferma il contesto. */
function fadeTo(target: number) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const g = master.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(target, t + FADE);

  window.clearTimeout(suspendTimer);
  if (target === 0) {
    const ac = ctx;
    suspendTimer = window.setTimeout(
      () => {
        if (ac.state === "running") ac.suspend();
      },
      FADE * 1000 + 50,
    );
  }
}

function makeNoise(ac: AudioContext) {
  const length = Math.ceil(ac.sampleRate * CLICK_LENGTH);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
