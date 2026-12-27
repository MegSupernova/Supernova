import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Un contesto audio finto: `resume` si compie quando lo decide la prova */
class FakeAudio {
  static last: FakeAudio;
  state = "suspended";
  currentTime = 0;
  sampleRate = 1000;
  destination = {};
  /** il volume verso cui sta andando ogni nodo; il primo è l'uscita principale */
  volumes: number[] = [];
  private woken: (() => void)[] = [];
  constructor() {
    FakeAudio.last = this;
  }
  createGain() {
    const i = this.volumes.push(0) - 1;
    const set = (v: number) => {
      this.volumes[i] = v;
    };
    const gain = {
      value: 0,
      cancelScheduledValues() {},
      setValueAtTime() {},
      linearRampToValueAtTime: set,
      exponentialRampToValueAtTime: set,
    };
    return this.node({ gain });
  }
  createBiquadFilter() {
    return this.node({ frequency: {}, Q: {} });
  }
  createBufferSource() {
    return this.node({ start() {} });
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() {
    return new Promise<void>((done) => this.woken.push(done));
  }
  suspend() {
    this.state = "suspended";
  }
  async wakeUp() {
    this.state = "running";
    for (const done of this.woken.splice(0)) done();
    await Promise.resolve();
  }
  private node<T extends object>(rest: T) {
    return { ...rest, connect: <N>(next: N) => next };
  }
}

describe("audio", () => {
  let doc: EventTarget & { hidden: boolean };
  let sound: typeof import("../../src/scripts/sound");
  const volume = () => FakeAudio.last.volumes[0];
  const hide = (hidden: boolean) => {
    doc.hidden = hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    doc = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal("document", doc);
    vi.stubGlobal(
      "window",
      Object.assign(new EventTarget(), {
        AudioContext: FakeAudio,
        setTimeout,
        clearTimeout,
      }),
    );
    vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
    sound = await import("../../src/scripts/sound");
    sound.setupSound();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("acceso si sente, spento sfuma e poi si ferma", async () => {
    sound.setSound(true);
    await FakeAudio.last.wakeUp();
    expect(volume()).toBe(1);
    sound.setSound(false);
    expect(volume()).toBe(0);
    expect(FakeAudio.last.state).toBe("running");
    vi.runAllTimers();
    expect(FakeAudio.last.state).toBe("suspended");
  });
  it("spento mentre ripartiva: resta muto e si ferma", async () => {
    sound.setSound(true);
    sound.setSound(false);
    await FakeAudio.last.wakeUp();
    expect(volume()).toBe(0);
    vi.runAllTimers();
    expect(FakeAudio.last.state).toBe("suspended");
  });
  it("scheda lasciata mentre ripartiva: muto, e al ritorno si risente", async () => {
    sound.setSound(true);
    hide(true);
    await FakeAudio.last.wakeUp();
    expect(volume()).toBe(0);
    vi.runAllTimers();
    hide(false);
    await FakeAudio.last.wakeUp();
    expect(volume()).toBe(1);
  });
  it("rientrando subito nella scheda l'audio non si ferma in ritardo", async () => {
    sound.setSound(true);
    await FakeAudio.last.wakeUp();
    hide(true);
    hide(false);
    vi.runAllTimers();
    expect(FakeAudio.last.state).toBe("running");
    expect(volume()).toBe(1);
  });
});
