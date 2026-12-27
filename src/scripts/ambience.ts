/*
 * I sottofondi: il mare dal prato in poi (più piano nelle stanze, niente nella hero) e la musica di
 * casa nella stanza ciao!. Seguono l'interruttore dell'audio (passano dall'uscita principale di
 * sound.ts) e si scaricano solo con l'audio acceso: il mare in anticipo sull'arrivo, la musica
 * la prima volta che si entra in casa.
 *
 * Quando un sottofondo comincia o smette di sentirsi parte "sound:playing" su window
 * (detail: { playing }): l'onda dell'interruttore si muove solo allora.
 *
 * I file sono src/assets/audio/{mare,casa}.m4a; se uno manca, semplicemente non si sente.
 * mare: da "Onades, waves, Mediterranian sea" di helenicglauc (CC0, freesound.org/s/727834):
 * da 71 s in poi, la parte più calma, senza le basse sotto i 150 Hz.
 */
import { soundContext } from "./sound";

const GLIDE = 0.35; // secondi: quanto dolcemente il volume segue la scena

const files = import.meta.glob<string>("../assets/audio/{mare,casa}.m4a", {
  query: "?url",
  import: "default",
  eager: true,
});

interface TrackOptions {
  volume: number;
  /** secondi: da dove si comincia */
  from: number;
  /** secondi di dissolvenza tra la fine e l'inizio */
  seam: number;
  /** si scarica appena l'audio è acceso, prima che serva */
  early: boolean;
}

function createTrack(
  name: string,
  { volume, from, seam, early }: TrackOptions,
) {
  const file = files[`../assets/audio/${name}.m4a`];
  let level = 0;
  let audio: AudioBuffer | null = null;
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let loading = false;

  const play = (buffer: AudioBuffer, ctx: AudioContext, master: GainNode) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(master);
    source.start(0, from);
    return { source, gain };
  };

  const load = async (ctx: AudioContext) => {
    loading = true;
    try {
      const data = await (await fetch(file)).arrayBuffer();
      audio = seamless(ctx, await ctx.decodeAudioData(data), seam);
      sync();
      announce();
    } catch {
      loading = false; // rete assente: si riprova al prossimo cambio di livello
    }
  };

  const sync = () => {
    const out = soundContext();
    if (!out) return;
    if (!audio) {
      if (file && !loading && (early || level > 0)) load(out.ctx);
      return;
    }
    const now = out.ctx.currentTime;
    if (level > 0) {
      playing ??= play(audio, out.ctx, out.master);
      playing.gain.gain.setTargetAtTime(level * volume, now, GLIDE);
    } else if (playing) {
      // sfuma e si ferma: la prossima volta riparte dall'inizio
      playing.gain.gain.setTargetAtTime(0, now, GLIDE);
      playing.source.stop(now + GLIDE * 6);
      playing = null;
    }
  };

  return {
    sync,
    get playing() {
      return !!playing;
    },
    set(next: number) {
      const v = Math.round(next * 50) / 50;
      if (v === level) return;
      level = v;
      sync();
      announce();
    },
  };
}

// si comincia da un'onda che arriva, non da una pausa tra due
const sea = createTrack("mare", {
  volume: 0.3,
  from: 31.5,
  seam: 4,
  early: true,
});
// un giro di musica è già tagliato a tempo: basta un soffio di dissolvenza
const home = createTrack("casa", {
  volume: 0.16,
  from: 0,
  seam: 0.03,
  early: false,
});

/** Quanto si sentono il mare e la musica di casa, 0..1. Si può chiamare a ogni frame. */
export function setAmbience(seaLevel: number, homeLevel = 0) {
  sea.set(seaLevel);
  home.set(homeLevel);
}

const sync = () => {
  sea.sync();
  home.sync();
  announce();
};

let announced = false;
function announce() {
  const playing = sea.playing || home.playing;
  if (playing === announced) return;
  announced = playing;
  window.dispatchEvent(
    new CustomEvent("sound:playing", { detail: { playing } }),
  );
}

/** La coda si dissolve dentro l'inizio: il giro ricomincia senza stacchi. */
function seamless(ctx: AudioContext, audio: AudioBuffer, seconds: number) {
  const seam = Math.min(
    Math.floor(seconds * audio.sampleRate),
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
