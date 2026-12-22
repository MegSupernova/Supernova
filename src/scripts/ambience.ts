/*
 * Il mare in sottofondo: si sente quando il pupo è sul prato, più piano nelle stanze,
 * niente nella hero. Segue l'interruttore dell'audio (passa dall'uscita principale di
 * sound.ts); il file si scarica solo con l'audio acceso, in anticipo sull'arrivo.
 *
 * Il file è src/assets/audio/mare.m4a; se manca, semplicemente non c'è sottofondo.
 * Viene da "Onades, waves, Mediterranian sea" di helenicglauc (CC0, freesound.org/s/727834):
 * da 71 s in poi, la parte più calma, senza le basse sotto i 150 Hz.
 */
import { soundContext } from "./sound";

const VOLUME = 0.2; // un sottofondo gentile
const GLIDE = 0.35; // secondi: quanto dolcemente il volume segue la scena
const WAVE = 31.5; // secondi: si comincia da un'onda che arriva, non da una pausa tra due
const SEAM = 4; // secondi di dissolvenza tra la fine e l'inizio

const [file] = Object.values(
  import.meta.glob<string>("../assets/audio/mare.m4a", {
    query: "?url",
    import: "default",
    eager: true,
  }),
);

let level = 0;
let sea: AudioBuffer | null = null;
let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let loading = false;

/** Quanto si sente il mare, 0..1. Si può chiamare a ogni frame. */
export function setAmbience(next: number) {
  const v = Math.round(next * 50) / 50;
  if (v === level) return;
  level = v;
  sync();
}

function sync() {
  const out = soundContext();
  if (!out) return;
  // con l'audio acceso il file si prepara subito, già nella hero: all'arrivo è pronto
  if (!sea) {
    if (file && !loading) load(file, out.ctx);
    return;
  }
  const now = out.ctx.currentTime;
  if (level > 0) {
    playing ??= play(sea, out.ctx, out.master);
    playing.gain.gain.setTargetAtTime(level * VOLUME, now, GLIDE);
  } else if (playing) {
    // sfuma e si ferma: la prossima volta riparte dall'onda
    playing.gain.gain.setTargetAtTime(0, now, GLIDE);
    playing.source.stop(now + GLIDE * 6);
    playing = null;
  }
}

function play(buffer: AudioBuffer, ctx: AudioContext, master: GainNode) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(gain).connect(master);
  source.start(0, WAVE);
  return { source, gain };
}

async function load(url: string, ctx: AudioContext) {
  loading = true;
  try {
    const data = await (await fetch(url)).arrayBuffer();
    sea = seamless(ctx, await ctx.decodeAudioData(data));
    sync();
  } catch {
    loading = false; // rete assente: si riprova al prossimo cambio di livello
  }
}

/** La coda si dissolve dentro l'inizio: il giro ricomincia senza stacchi. */
function seamless(ctx: AudioContext, audio: AudioBuffer) {
  const seam = Math.min(
    Math.floor(SEAM * audio.sampleRate),
    Math.floor(audio.length / 3),
  );
  const length = audio.length - seam;
  const loop = ctx.createBuffer(
    audio.numberOfChannels,
    length,
    audio.sampleRate,
  );
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const from = audio.getChannelData(c);
    const to = loop.getChannelData(c);
    to.set(from.subarray(0, length));
    for (let i = 0; i < seam; i++) {
      const a = (i / seam) * (Math.PI / 2);
      to[i] = from[i] * Math.sin(a) + from[length + i] * Math.cos(a);
    }
  }
  return loop;
}

if (typeof window !== "undefined") {
  window.addEventListener("sound:change", sync);
  window.addEventListener("sound:ready", sync);
  sync(); // audio già acceso prima che questo modulo arrivasse
}
