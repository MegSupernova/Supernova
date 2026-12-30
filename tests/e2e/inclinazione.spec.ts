import type { Page } from "@playwright/test";
import { enter, expect, test } from "./site";

const lean = (page: Page, gamma: number) =>
  page.evaluate((g) => {
    window.dispatchEvent(
      new DeviceOrientationEvent("deviceorientation", {
        alpha: 0,
        beta: 45,
        gamma: g,
      }),
    );
    const { pupo } = window as unknown as {
      pupo: { stage: { model: { head: { rotation: { z: number } } } } };
    };
    return pupo.stage.model.head.rotation.z;
  }, gamma);
const follows = async (page: Page) => {
  await expect.poll(() => lean(page, 30)).toBeLessThan(-0.2);
  await expect.poll(() => lean(page, -30)).toBeGreaterThan(0.2);
};

test("inclinando il telefono il pupo si piega da quella parte @mobile", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "solo dove si tocca");
  await enter(page);
  await follows(page);
});

test("su iPhone il permesso si chiede toccando il pupo, a tocco finito @mobile", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "solo dove si tocca");
  // come Safari: senza un tocco compiuto rifiuta
  await page.addInitScript(() => {
    const asked: boolean[] = [];
    Object.assign(window, { asked });
    Object.assign(DeviceOrientationEvent, {
      requestPermission: async () => {
        const { isActive } = navigator.userActivation;
        asked.push(isActive);
        if (!isActive) throw new DOMException("", "NotAllowedError");
        return "granted";
      },
    });
  });
  await enter(page);
  // il clic d'ingresso non deve contare come tocco sul pupo
  await page.waitForTimeout(5500);
  const box = await page.locator(".Pupo canvas").boundingBox();
  if (!box) throw new Error("manca il pupo");
  await page.touchscreen.tap(
    box.x + box.width / 2,
    Math.min(box.y + box.height / 2, (page.viewportSize()?.height ?? 0) - 90),
  );
  await follows(page);
  expect(
    await page.evaluate(
      () => (window as unknown as { asked: boolean[] }).asked,
    ),
  ).toEqual([true]);
});
