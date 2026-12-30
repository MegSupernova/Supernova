import { describe, expect, it } from "vitest";
import { createTilt } from "../../src/components/Pupo/Pupo.tilt";

describe("inclinazione del telefono", () => {
  it("fermo in mano non pende", () => {
    const { x, y } = createTilt()(50, 0, 0);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
  });
  it("pende dal lato che scende", () => {
    expect(createTilt()(40, 20, 0).x).toBeGreaterThan(0.4);
    expect(createTilt()(40, -20, 0).x).toBeLessThan(-0.4);
  });
  it("di traverso vale lo stesso: conta lo schermo, non il telefono", () => {
    // girato in senso antiorario, il lato destro dello schermo è il fondo del telefono
    expect(createTilt()(20, -40, 90).x).toBeGreaterThan(0.4);
    expect(createTilt()(20, 40, -90).x).toBeLessThan(-0.4);
  });
  it("avanti e indietro si misura da come lo si tiene", () => {
    const tilt = createTilt();
    tilt(50, 0, 0);
    expect(tilt(65, 0, 0).y).toBeGreaterThan(0.4);
    expect(tilt(35, 0, 0).y).toBeLessThan(-0.4);
  });
});
