import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { describe, expect, it } from "vitest";
import { box } from "../../src/components/World/world/kit";

describe("scatola arrotondata", () => {
  it.each([
    [1, 2, 0.5, 0.06, 3],
    [0.16, 0.42, 20, 0.06, 1],
    [1.5, 0.12, 0.13, 0.5, 2],
  ])("%s × %s × %s è quella di three.js", (w, h, d, r, seg) => {
    const mine = box(w, h, d, r, seg);
    const theirs = new RoundedBoxGeometry(w, h, d, seg, r);
    for (const name of ["position", "normal"]) {
      const a = mine.getAttribute(name).array;
      const b = theirs.getAttribute(name).array;
      expect(a.length).toBe(b.length);
      for (let i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i], 5);
    }
  });
});
