import { describe, expect, it } from "vitest";
import { creep, finale, whenAt } from "../../src/components/Preloader/progress";

const speedAt = (curve: (s: number) => number, s: number) =>
  (curve(s + 0.001) - curve(s)) / 0.001;

describe("andamento del preloader", () => {
  it("da solo cresce sempre e non arriva in fondo", () => {
    for (let s = 0; s < 20; s += 0.1)
      expect(creep(s + 0.1)).toBeGreaterThan(creep(s));
    expect(creep(60)).toBeLessThan(0.95);
  });

  it.each([0, 0.05, 0.3, 1, 4, 20])(
    "pronto dopo %s s: stesso punto, stessa velocità, fino al 100% senza tornare indietro",
    (s) => {
      const from = creep(s);
      const speed = speedAt(creep, s);
      const { curve, seconds } = finale(from, speed);
      expect(curve(0)).toBeCloseTo(from, 6);
      expect(speedAt(curve, 0)).toBeCloseTo(speed, 1);
      expect(curve(seconds)).toBe(1);
      for (let i = 0; i < 200; i++)
        expect(curve((seconds * (i + 1)) / 200)).toBeGreaterThanOrEqual(
          curve((seconds * i) / 200) - 1e-9,
        );
    },
  );

  it("sa quando la curva arriva a un valore", () => {
    expect(creep(whenAt(creep, 0.5, 30))).toBeCloseTo(0.5, 5);
  });
});
