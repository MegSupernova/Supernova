import { describe, expect, it } from "vitest";
import { namePose } from "../../src/components/SkillSlides/pose";

const room = { width: 1400, top: 100, bottom: 780, gap: 70 };
const [w, h] = [580, 260];

/** Il rettangolo che il nome occupa davvero, da girato */
const box = (x: number) => {
  const pose = namePose(x, w, h, room);
  const a = (Math.abs(pose.angle) * Math.PI) / 180;
  const bw = Math.cos(a) * w + Math.sin(a) * h;
  const bh = Math.sin(a) * w + Math.cos(a) * h;
  const [cx, cy] = [pose.x + w / 2, pose.y + h / 2];
  return {
    angle: pose.angle,
    left: cx - bw / 2,
    right: cx + bw / 2,
    top: cy - bh / 2,
    bottom: cy + bh / 2,
  };
};

describe("il nome gigante dello slideshow", () => {
  it("fermo sta sdraiato in basso a sinistra", () => {
    const b = box(0);
    expect(b.angle).toBeCloseTo(0);
    expect(b.left).toBeCloseTo(room.gap);
    expect(b.bottom).toBeCloseTo(room.bottom);
  });
  it("entra in piedi dall'alto ed esce in piedi sul bordo destro", () => {
    expect(box(0.9).angle).toBeCloseTo(90);
    expect(box(0.9).top).toBeCloseTo(room.top);
    expect(box(-0.9).angle).toBeCloseTo(-90);
    expect(box(-0.9).right).toBeCloseTo(room.width - room.gap);
  });
  it("girando non esce mai dallo spazio che ha", () => {
    for (let x = -1; x <= 1; x += 0.02) {
      const b = box(x);
      expect(b.left).toBeGreaterThanOrEqual(room.gap - 0.01);
      expect(b.right).toBeLessThanOrEqual(room.width - room.gap + 0.01);
      expect(b.top).toBeGreaterThanOrEqual(room.top - 0.01);
      expect(b.bottom).toBeLessThanOrEqual(room.bottom + 0.01);
    }
  });
  it("si gira piano per tutta la strada, senza scatti", () => {
    for (let x = -1; x < 1; x += 0.01)
      expect(Math.abs(box(x + 0.01).angle - box(x).angle)).toBeLessThan(2.2);
  });
});
