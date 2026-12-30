import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createScrollDoor,
  type ScrollPlace,
} from "../../src/components/World/world/ScrollDoor";

describe("scroll tra le stanze", () => {
  let win: EventTarget;
  let now = 0;
  let place: ScrollPlace = "room";
  let text: HTMLElement | null = null;
  let holds = false;
  let strict = false;
  let door: ReturnType<typeof createScrollDoor>;
  const onStep = vi.fn((_down: boolean) => true);

  const wheel = (deltaY: number, after = 16, more = {}) => {
    now += after;
    win.dispatchEvent(
      Object.assign(new Event("wheel"), {
        deltaX: 0,
        deltaMode: 0,
        ctrlKey: false,
        deltaY,
        ...more,
      }),
    );
  };

  beforeEach(() => {
    win = new EventTarget();
    now = 10_000;
    place = "room";
    text = null;
    holds = false;
    strict = false;
    vi.stubGlobal("window", win);
    vi.spyOn(performance, "now").mockImplementation(() => now);
    onStep.mockClear();
    door = createScrollDoor({
      text: () => text,
      slack: () => 40,
      holds: () => holds,
      place: () => place,
      onStep,
      steps: () => false,
      strict: () => strict,
    });
  });
  afterEach(() => {
    door.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("una spinta decisa fa un passo solo", () => {
    wheel(60);
    wheel(60);
    expect(onStep).toHaveBeenCalledExactlyOnceWith(true);
  });
  it("l'inerzia che arriva a singhiozzo non è una spinta nuova", () => {
    place = null; // in viaggio
    let d = 200;
    for (let i = 0; i < 20; i++, d *= 0.95) wheel(d);
    place = "under";
    for (let i = 0; i < 20; i++, d *= 0.95) wheel(d, i % 4 ? 16 : 180);
    expect(onStep).not.toHaveBeenCalled();
  });
  it("in su torna indietro", () => {
    wheel(-120);
    expect(onStep).toHaveBeenCalledExactlyOnceWith(false);
  });
  it("lo zoom e lo scorrimento di lato non contano", () => {
    wheel(300, 16, { ctrlKey: true });
    wheel(100, 16, { deltaX: 300 });
    expect(onStep).not.toHaveBeenCalled();
  });
  it("l'inerzia del gesto che ha portato fin qui non fa ripartire", () => {
    place = null; // in viaggio
    wheel(100);
    // l'inerzia di un trackpad cala di qualche punto per cento a ogni evento
    let d = 100;
    for (let i = 0; i < 25; i++, d *= 0.97) wheel(d);
    place = "room";
    for (; d > 2; d *= 0.95) wheel(d);
    expect(onStep).not.toHaveBeenCalled();
    wheel(120, 400); // una spinta nuova invece sì
    expect(onStep).toHaveBeenCalledOnce();
  });
  it("in fondo a un testo lo slancio passa oltre, ma non dove ci si ferma", () => {
    const sheet = { scrollTop: 0, clientHeight: 900, scrollHeight: 1600 };
    text = sheet as HTMLElement;
    const flick = () => {
      sheet.scrollTop = 0;
      for (let d = 90; d > 1; d *= 0.95) {
        wheel(d);
        sheet.scrollTop = Math.min(700, sheet.scrollTop + d);
      }
    };
    flick();
    expect(onStep).toHaveBeenCalled();
    onStep.mockClear();
    now += 2000;
    holds = true;
    flick();
    expect(onStep).not.toHaveBeenCalled();
    wheel(120, 400); // la spinta dopo sì
    expect(onStep).toHaveBeenCalledOnce();
  });
  it("col movimento ridotto la rotella che ha portato sul prato non lo salta", () => {
    strict = true;
    place = null; // ancora nella hero
    wheel(120);
    place = "meadow";
    for (let i = 0; i < 12; i++) wheel(120, i % 3 ? 80 : 180); // a mano non è regolare
    expect(onStep).not.toHaveBeenCalled();
    wheel(120, 400);
    expect(onStep).toHaveBeenCalledExactlyOnceWith(true);
  });
  it("chiusa, non ascolta più", () => {
    door.dispose();
    wheel(500);
    expect(onStep).not.toHaveBeenCalled();
  });
});
