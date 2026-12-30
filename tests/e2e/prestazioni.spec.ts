import {
  enter,
  expect,
  goDown,
  inside,
  scrollWorks,
  test,
  toMeadow,
  world,
} from "./site";

/*
 * Limiti su ciò che non dipende dal computer: quanti disegni e quanti triangoli per frame.
 * I fotogrammi al secondo cambiano da una macchina all'altra: si misurano a mano, prima e
 * dopo una modifica (`npm run perf`).
 */

// la traccia di Playwright fotografa la pagina mentre carica, e quel lavoro finisce nei tempi misurati
test.use({ trace: "off" });
const LIMITS = {
  prato: { calls: 140, triangles: 3_100_000 },
  ciao: { calls: 42, triangles: 2_000_000 },
  lavori: { calls: 62, triangles: 950_000 },
  contatti: { calls: 28, triangles: 900_000 },
};

test("disegni e triangoli per frame restano nei limiti", async ({ page }) => {
  const check = async (place: keyof typeof LIMITS) => {
    await page.waitForTimeout(1000);
    // lo specchio si ridisegna a frame alterni: vale il frame più pesante
    let calls = 0;
    let triangles = 0;
    for (let i = 0; i < 12; i++) {
      const w = await world(page);
      calls = Math.max(calls, w?.calls ?? 0);
      triangles = Math.max(triangles, w?.triangles ?? 0);
    }
    expect(calls, `${place}: disegni`).toBeGreaterThan(0);
    expect(calls, `${place}: disegni`).toBeLessThan(LIMITS[place].calls);
    expect(triangles, `${place}: triangoli`).toBeLessThan(
      LIMITS[place].triangles,
    );
  };
  await enter(page);
  await toMeadow(page);
  await check("prato");
  await page.locator('[data-world-go="lavori"]').press("Enter");
  await inside(page, "lavori");
  await check("lavori");
  await goDown(page);
  await scrollWorks(page, "end");
  await page.keyboard.press("ArrowDown");
  await inside(page, "contatti");
  await check("contatti");
  await page.keyboard.press("ArrowDown");
  await inside(page, "ciao");
  await check("ciao");
});

test("dietro al preloader la pagina non si blocca", async ({ page }) => {
  test.skip(!!process.env.E2E_SOFTWARE, "col 3D via software non dice nulla");
  await page.addInitScript(() => {
    const w = window as unknown as { long: number[] };
    w.long = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.long.push(e.duration);
    }).observe({ type: "longtask", buffered: true });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Entra senza audio" }),
  ).toBeVisible();
  await page.waitForTimeout(1000);
  const longest = await page.evaluate(() =>
    Math.max(0, ...(window as unknown as { long: number[] }).long),
  );
  // era 423 ms quando il prato si costruiva in un colpo solo
  expect(longest).toBeLessThan(300);
});

test("dietro al preloader la pagina non salta @mobile", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { jumps: number };
    w.jumps = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        w.jumps += (e as PerformanceEntry & { value: number }).value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/is-one-screen/);
  await expect(
    page.getByRole("button", { name: "Entra senza audio" }),
  ).toBeVisible();
  await page.waitForTimeout(1000);
  // era 1 quando il prato, visibile, si spostava sopra alla hero
  expect(
    await page.evaluate(() => (window as unknown as { jumps: number }).jumps),
  ).toBeLessThan(0.05);
});
