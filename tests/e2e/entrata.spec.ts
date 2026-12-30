import type { Object3D, PerspectiveCamera } from "three";
import { built, enter, expect, inside, menu, test, world } from "./site";

/* Dalla hero al prato, che nasce intorno al pupo, e lo studio visto dritto */

type Pupo = {
  stage: { camera: PerspectiveCamera; model: { head: Object3D } };
};

test("nella hero le porte senza 3D non si vedono, nemmeno se il mondo non arriva @mobile", async ({
  page,
}) => {
  await page.route(/WorldDirector.*\.js/, () => {});
  await page.goto("/");
  await expect(page.locator(".World__Ui")).not.toHaveClass(/is-live/);
  await expect(page.locator(".World__Door").first()).not.toBeInViewport();
});

test("rotella in giù: il prato nasce senza scorrere la pagina; in su si torna alla hero", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  const html = page.locator("html");
  await expect(html).toHaveClass(/is-one-screen/);
  await expect(page.locator(".Preloader")).toHaveCount(0);
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, 120);
  await expect(html).toHaveClass(/is-past-hero/);
  await expect.poll(async () => (await world(page))?.intro).toBe(1);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.waitForTimeout(1000);
  await page.mouse.wheel(0, -120);
  await expect(html).not.toHaveClass(/is-past-hero/);
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "1");
});

test("entrando nel prato il pupo rotola in avanti: la faccia sale @mobile", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  const heights = page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const { head } = (window as unknown as { pupo: Pupo }).pupo.stage.model;
        const seen: number[] = [];
        const start = performance.now();
        const look = () => {
          // quanto guarda in su: la y dell'asse z della testa
          const e = head.matrixWorld.elements;
          seen.push(e[9] / Math.hypot(e[8], e[9], e[10]));
          if (performance.now() - start < 4500) requestAnimationFrame(look);
          else done(seen);
        };
        look();
      }),
  );
  await page.keyboard.press("ArrowDown");
  const turned = (await heights).find((y) => Math.abs(y) > 0.6);
  expect(turned, "il pupo non ha rotolato").toBeDefined();
  expect(turned).toBeGreaterThan(0);
});

test("nello studio lo sguardo è orizzontale: la finestra resta a piombo @mobile", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  const tilt = () =>
    page.evaluate(() => {
      const { camera } = (window as unknown as { pupo: Pupo }).pupo.stage;
      return Math.abs(camera.matrixWorld.elements[9]);
    });
  await expect.poll(tilt).toBeLessThan(0.002);
});
