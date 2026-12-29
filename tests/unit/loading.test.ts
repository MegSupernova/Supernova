import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  expectTask,
  loadProgress,
  loadTask,
  onLoadProgress,
  withLimit,
} from "../../src/scripts/loading";

describe("avanzamento del caricamento", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { setTimeout, clearTimeout });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("è la media pesata dei compiti", () => {
    const pupo = loadTask("pupo", 3);
    loadTask("font", 1);
    pupo.done();
    expect(loadProgress()).toBe(0.75);
  });
  it("non torna mai indietro e non supera 1", () => {
    const t = loadTask("a");
    t.progress(0.6);
    t.progress(0.2);
    expect(loadProgress()).toBe(0.6);
    t.progress(4);
    expect(loadProgress()).toBe(1);
  });
  it("un compito bloccato si chiude da solo", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    loadTask("bloccato", 1, 1000);
    vi.advanceTimersByTime(1000);
    expect(loadProgress()).toBe(1);
    expect(warn).toHaveBeenCalledOnce();
  });
  it("chi tiene il posto non azzera un compito già aperto", () => {
    loadTask("pupo", 5).progress(0.5);
    expectTask("pupo", 5);
    expect(loadProgress()).toBe(0.5);
  });
  it("a pagina letta, un posto che nessuno ha preso non si aspetta più", () => {
    const page = new EventTarget();
    vi.stubGlobal("document", page);
    expectTask("mondo", 5);
    expectTask("pupo", 5);
    const pupo = loadTask("pupo", 5);
    page.dispatchEvent(new Event("DOMContentLoaded"));
    expect(loadProgress()).toBe(0.5);
    pupo.done();
    expect(loadProgress()).toBe(1);
  });
  it("si può smettere di ascoltare", () => {
    const heard = vi.fn();
    const stop = onLoadProgress(heard);
    const t = loadTask("a");
    const before = heard.mock.calls.length;
    stop();
    t.done();
    expect(heard).toHaveBeenCalledTimes(before);
  });
  it("un file appeso vale come non arrivato, anche se poi arriva", async () => {
    let arrive = (_: string) => {};
    const file = new Promise<string>((r) => {
      arrive = r;
    });
    const got = vi.fn();
    const missed = vi.fn();
    withLimit(file, "prova", 1000).then(got, missed);
    await vi.advanceTimersByTimeAsync(999);
    expect(missed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(missed).toHaveBeenCalledOnce();
    arrive("tardi");
    await vi.runAllTimersAsync();
    expect(got).not.toHaveBeenCalled();
  });
  it("un file arrivato in tempo ferma il limite", async () => {
    await expect(withLimit(Promise.resolve(1), "prova", 1000)).resolves.toBe(1);
    await vi.runAllTimersAsync();
    expect(vi.getTimerCount()).toBe(0);
  });
});
