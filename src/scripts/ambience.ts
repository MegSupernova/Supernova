import file from "../assets/audio/mare.m4a?url";
import { soundContext } from "./sound";

const GLIDE = 0.35;

interface TrackOptions {
  volume: number;
  from: number;
  seam: number;
}

function createTrack(file: string, { volume, from, seam }: TrackOptions) {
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
      loading = false;
    }
  };

  const sync = () => {
    const out = soundContext();
    if (!out) return;
    if (!audio) {
      if (!loading) load(out.ctx);
      return;
    }
    const now = out.ctx.currentTime;
    if (level > 0) {
      playing ??= play(audio, out.ctx, out.master);
      playing.gain.gain.setTargetAtTime(level * volume, now, GLIDE);
    } else if (playing) {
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

const sea = createTrack(file, {
  volume: 0.3,
  from: 31.5,
  seam: 4,
});

export const setAmbience = (level: number) => sea.set(level);

const sync = () => {
  sea.sync();
  announce();
};

let announced = false;
function announce() {
  const playing = sea.playing;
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
  sync();
}
