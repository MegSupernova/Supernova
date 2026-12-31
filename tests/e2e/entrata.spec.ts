import type { Object3D, PerspectiveCamera } from "three";
import { built, enter, expect, inside, test, world } from "./site";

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
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  const tilt = () =>
    page.evaluate(() => {
      const { camera } = (window as unknown as { pupo: Pupo }).pupo.stage;
      return Math.abs(camera.matrixWorld.elements[9]);
    });
  await expect.poll(tilt).toBeLessThan(0.002);
});

test("col dito la pagina non si solleva, ma i testi lunghi scorrono @mobile", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "telefono", "serve il tocco");
  await page.addInitScript(() => {
    const w = window as unknown as { held: boolean[] };
    w.held = [];
    addEventListener("touchmove", (e) =>
      setTimeout(() => w.held.push(e.defaultPrevented)),
    );
  });
  await enter(page);
  await built(page);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (from: number, to: number) => {
    await page.evaluate(() => {
      (window as unknown as { held: boolean[] }).held = [];
    });
    const point = (y: number) => [{ x: 200, y }];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: point(from),
    });
    for (let k = 1; k <= 10; k++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point(from + ((to - from) * k) / 10),
      });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    return page.evaluate(() => (window as unknown as { held: boolean[] }).held);
  };

  const held = await swipe(650, 300);
  expect(held.length).toBeGreaterThan(0);
  expect(held).not.toContain(false);
  await expect(page.locator("html")).toHaveClass(/is-past-hero/);
  await expect.poll(async () => (await world(page))?.intro).toBe(1);

  await page.evaluate(() =>
    (
      window as unknown as { world: { goStraight(d: string): void } }
    ).world.goStraight("ciao"),
  );
  await inside(page, "ciao");
  await page.waitForTimeout(1200);
  const text = page.locator("[data-world-scroll]");
  await swipe(650, 300);
  await page.waitForTimeout(1800);
  expect(await swipe(650, 300)).not.toContain(true);
  await expect
    .poll(() => text.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(50);
});

for (const [width, height] of [
  [945, 622],
  [1112, 730],
  [667, 331],
])
  test(`preloader a ${width}×${height}: le scelte non toccano la linea`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator(".Preloader")).toHaveClass(/is-done/);
    await page.waitForTimeout(1000);
    const line = await page.locator(".Preloader__Line").boundingBox();
    const icon = await page.locator(".Preloader__SoundIcon").boundingBox();
    const quiet = await page
      .getByRole("button", { name: "Entra senza audio" })
      .boundingBox();
    if (!line || !icon || !quiet) throw new Error("manca il preloader");
    expect(icon.y - line.y - line.height).toBeGreaterThan(20);
    expect(quiet.y + quiet.height).toBeLessThanOrEqual(height);
  });

for (const [width, height] of [
  [1920, 1080],
  [1440, 832],
  [1280, 680],
  [844, 390],
]) {
  test(`hero a ${width}×${height}: il pupo non copre "Developer"`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await enter(page);
    const gap = await page.evaluate(() => {
      const pupo = document.querySelector(".Stage__Track .Pupo");
      const title = document.querySelector<HTMLElement>(".Hero__Title");
      if (!pupo || !title) throw new Error("manca la hero");
      const box = pupo.getBoundingClientRect();
      const size = Number.parseFloat(getComputedStyle(title).fontSize);
      // il pelo comincia a un ottavo del riquadro; sotto alla riga di base c'è solo la gamba della "p"
      const line = title.getBoundingClientRect().bottom - size * 0.2;
      return box.top + box.height / 8 - line;
    });
    expect(gap).toBeGreaterThan(0);
  });
}
