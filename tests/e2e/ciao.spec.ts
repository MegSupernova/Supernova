import type { Page } from "@playwright/test";
import { enter, expect, inside, test } from "./site";

const openAbout = async (page: Page) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Ciao splendore!").first()).toBeInViewport();
  await expect(page.locator("[data-world-under]")).toHaveCSS(
    "translate",
    /^(0px|none)/,
  );
  await page.waitForTimeout(1300); // la sezione è salita del tutto
};
const slides = (page: Page) => page.locator("[data-slides]");
const names = (page: Page) => page.locator("[data-slides-name]");
/** Di quanto è girato il nome di un pannello */
const turn = (page: Page, i: number) =>
  names(page)
    .nth(i)
    .evaluate((n) => {
      const m = new DOMMatrix(getComputedStyle(n).transform);
      return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
    });
/** Il testo è finito: da qui il gesto dopo porta alle skill */
const toEnd = (page: Page) =>
  page.locator("[data-world-scroll]").evaluate((s) => {
    s.scrollTop = s.scrollHeight;
  });
/** Il pannello riempie lo schermo: non è rimasto a metà */
const rests = async (page: Page, i: number) => {
  const panel = page.locator("[data-slides-panel]").nth(i);
  await expect
    .poll(async () => {
      const box = await panel.boundingBox();
      return box && Math.round(Math.abs(box.x) + Math.abs(box.y));
    })
    .toBe(0);
};

test("dopo il testo un gesto porta a una skill intera, e da lì alla prossima @mobile", async ({
  page,
}) => {
  await openAbout(page);
  await expect(slides(page)).toHaveClass(/is-pinned/);
  await toEnd(page);
  await page.keyboard.press("ArrowDown");
  await rests(page, 0);
  await expect(page.getByText("GitHub, Figma")).toBeInViewport({ ratio: 1 });
  expect(await turn(page, 0)).toBe(0);
  await page.waitForTimeout(400);

  await page.keyboard.press("ArrowDown");
  // a metà strada uno si rialza e l'altro si sdraia
  await expect
    .poll(
      async () => {
        const [out, coming] = await Promise.all([turn(page, 0), turn(page, 1)]);
        return out < -20 && coming > 5;
      },
      { intervals: [30] },
    )
    .toBe(true);
  await rests(page, 1);
  await expect.poll(() => turn(page, 1)).toBe(0);
  await expect(names(page).nth(0)).not.toBeInViewport();
  await page.waitForTimeout(500);

  // indietro, un passo alla volta, fino al testo
  await page.keyboard.press("ArrowUp");
  await rests(page, 0);
  await page.waitForTimeout(500);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".About__Text p").last()).toBeInViewport();
  await expect(slides(page)).not.toBeInViewport();
});

test("con un tocco lento di rotella non si resta a metà", async ({ page }) => {
  await openAbout(page);
  await toEnd(page);
  await page.waitForTimeout(400);
  await page.mouse.move(400, 400);
  for (let i = 0; i < 14; i++) {
    await page.mouse.wheel(0, 9);
    await page.waitForTimeout(30);
  }
  await rests(page, 0);
});

test("le voci entrano dopo numero, pallino e linea, e alla fine ci sono tutte @mobile", async ({
  page,
}) => {
  await openAbout(page);
  await toEnd(page);
  await page.keyboard.press("ArrowDown");
  const panel = page.locator("[data-slides-panel]").first();
  const shown = (part: string) =>
    panel
      .locator(`[data-slides-${part}]`)
      .last()
      .evaluate((e) => {
        const { opacity, transform } = getComputedStyle(e);
        return Number(opacity) * (new DOMMatrix(transform).a || 0);
      });
  expect(await shown("dot")).toBeLessThan(0.2);
  expect(await shown("row")).toBeLessThan(0.2);
  await expect.poll(() => shown("dot")).toBeGreaterThan(0.9);
  expect(await shown("row")).toBeLessThan(0.5);
  await expect.poll(() => shown("row")).toBe(1);
  await expect.poll(() => shown("line")).toBe(1);
});

test("l'elenco esce al contrario di come è entrato, e tornando indietro c'è di nuovo @mobile", async ({
  page,
}) => {
  await openAbout(page);
  await toEnd(page);
  await page.keyboard.press("ArrowDown");
  const rows = page
    .locator("[data-slides-panel]")
    .first()
    .locator("[data-slides-row]");
  const opacity = () =>
    rows.evaluateAll((all) =>
      all.map((row) => Number(getComputedStyle(row).opacity)),
    );
  await expect.poll(async () => Math.min(...(await opacity()))).toBe(1);

  await page.keyboard.press("ArrowDown");
  // l'ultima voce se ne va prima della prima
  await expect
    .poll(
      async () => {
        const all = await opacity();
        return all[0] - all[all.length - 1];
      },
      { intervals: [15] },
    )
    .toBeGreaterThan(0.3);
  await rests(page, 1);
  expect(Math.max(...(await opacity()))).toBe(0);
  await page.waitForTimeout(500);

  await page.keyboard.press("ArrowUp");
  await rests(page, 0);
  await expect.poll(async () => Math.min(...(await opacity()))).toBe(1);
});

test("col movimento ridotto le skill sono fasce, una sotto all'altra @mobile", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openAbout(page);
  await expect(slides(page)).not.toHaveClass(/is-pinned/);
  const tops = await page
    .locator("[data-slides-panel]")
    .evaluateAll((all) => all.map((p) => p.getBoundingClientRect().top));
  expect(tops).toHaveLength(2);
  expect(tops[1]).toBeGreaterThan(tops[0]);
  await toEnd(page);
  await expect(
    page.getByText("Adaptability & Continuous Learning"),
  ).toBeInViewport();
});
