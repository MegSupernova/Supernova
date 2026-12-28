import {
  built,
  enter,
  expect,
  goDown,
  inside,
  listOpen,
  menu,
  scrollWorks,
  test,
  toMeadow,
  world,
} from "./site";

test("il preloader aspetta una scelta, poi mostra il sito @browser @mobile", async ({
  page,
}) => {
  await enter(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(menu(page, "portfolio")).toBeVisible();
});

test("nel preloader il nome è al centro @mobile", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Entra senza audio" }),
  ).toBeVisible();
  const off = await page.locator(".Header__Brand").evaluate((b) => {
    const { left, right } = b.getBoundingClientRect();
    return Math.abs((left + right) / 2 - document.body.clientWidth / 2);
  });
  expect(off).toBeLessThan(2);
});

test("il menu porta alle tre stanze e segna dove si è @mobile", async ({
  page,
}) => {
  await enter(page);
  for (const [label, room] of [
    ["ciao!", "ciao"],
    ["portfolio", "lavori"],
    ["contatti", "contatti"],
  ] as const) {
    await menu(page, label).click();
    await inside(page, room);
    await expect(menu(page, label)).toHaveAttribute("aria-current", "location");
  }
  await expect(page.locator(".World__Mail")).toBeInViewport();
});

test("un link a una stanza la apre direttamente @browser", async ({ page }) => {
  await enter(page, "/?vai=contatti");
  await inside(page, "contatti");
});

test("dal prato una freccia porta alla sua porta, Esc riporta indietro", async ({
  page,
}) => {
  await enter(page);
  await toMeadow(page);
  await page.keyboard.press("ArrowRight");
  await inside(page, "contatti");
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => (await world(page))?.mode, { timeout: 20_000 })
    .toBe("meadow");
  await expect(page.locator('[data-world-go="contatti"]')).toBeVisible();
});

test("in giù si gira tra le stanze, in su si torna indietro", async ({
  page,
}) => {
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  await goDown(page);
  await scrollWorks(page, "end");
  await page.keyboard.press("ArrowDown");
  await inside(page, "contatti");
  await expect(page.locator(".World")).not.toHaveClass(/is-works/);
  await page.keyboard.press("ArrowUp");
  await inside(page, "lavori");
  await listOpen(page);
  // in cima ai progetti si risale nello studio, e da lì in ciao!
  await scrollWorks(page, "top");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[data-works]")).not.toBeInViewport();
  await inside(page, "lavori");
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowUp");
  await inside(page, "ciao");
});

test("il nome nella navbar riporta alla hero senza ricaricare", async ({
  page,
}) => {
  await enter(page, "/?vai=ciao");
  await inside(page, "ciao");
  await page.evaluate(() => {
    (window as unknown as { same: boolean }).same = true;
  });
  await page.getByRole("link", { name: "Meg Supernova" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  expect(
    await page.evaluate(() => (window as unknown as { same: boolean }).same),
  ).toBe(true);
});

test("gli oggetti di ciao! aprono e chiudono la modalina dalla tastiera", async ({
  page,
}) => {
  await enter(page, "/?vai=ciao");
  await inside(page, "ciao");
  const books = page.getByRole("button", { name: /^Libri/ });
  await books.focus();
  await page.keyboard.press("Enter");
  const card = page.getByRole("dialog", { name: "Top Ten" });
  await expect(card).toBeVisible();
  await expect
    .poll(() => card.evaluate((d) => d.contains(document.activeElement)))
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(books).toBeFocused();
});

test("la pausa delle animazioni resta salvata", async ({ page }) => {
  await enter(page);
  await built(page);
  await page.locator(".MotionToggle").click();
  await expect(page.locator("html")).toHaveClass(/is-motion-paused/);
  await enter(page);
  await expect(page.locator("html")).toHaveClass(/is-motion-paused/);
});

test("quando si può scendere sul prato, porte e stanze ci sono già @mobile", async ({
  page,
}) => {
  // al primo momento in cui lo scroll si sblocca
  await page.addInitScript(() => {
    addEventListener("world:grown", () => {
      const w = (window as unknown as { world?: { debug(): object } }).world;
      Object.assign(window, { atGrown: w?.debug() });
    });
  });
  await enter(page);
  await built(page);
  const at = await page.evaluate(
    () => (window as unknown as { atGrown?: { ready: boolean } }).atGrown,
  );
  expect(at?.ready).toBe(true);
});

test("porte e stanze si costruiscono una volta sola", async ({ page }) => {
  // ogni costruzione scatta una fotografia per la finestra dello studio: si contano quelle
  await page.addInitScript(() => {
    const seen = window as unknown as { photos: number };
    seen.photos = 0;
    const read = WebGL2RenderingContext.prototype.readPixels;
    WebGL2RenderingContext.prototype.readPixels = function (
      this: WebGL2RenderingContext,
      ...args: unknown[]
    ) {
      if (args[2] === 768) seen.photos++;
      return Reflect.apply(read, this, args);
    };
  });
  await page.goto("/");
  await page.waitForFunction(
    () =>
      (
        window as unknown as { world?: { debug(): { ready: boolean } } }
      ).world?.debug().ready,
  );
  await page.waitForTimeout(1500);
  expect(
    await page.evaluate(() => (window as unknown as { photos: number }).photos),
  ).toBe(1);
});

test("in basso tutto poggia sulla stessa linea; mail e policy solo sul prato @mobile", async ({
  page,
}) => {
  await enter(page);
  await toMeadow(page);
  const bottom = (sel: string) =>
    page
      .locator(sel)
      .evaluate((e) => innerHeight - e.getBoundingClientRect().bottom);
  const motion = await bottom(".Header__Motion");
  const left = await page
    .locator(".Header__Motion")
    .evaluate((e) => e.getBoundingClientRect().left);
  expect(left).toBeLessThan(100);
  await expect(page.locator(".World__Footer")).toBeInViewport({ ratio: 1 });
  // largo quanto il contenuto della navbar, con le frecce sopra; la pausa è grande come l'audio
  const box = (sel: string) =>
    page.locator(sel).evaluate((e) => {
      const { left, right, top, bottom, width, height } =
        e.getBoundingClientRect();
      const { paddingLeft } = getComputedStyle(e);
      return {
        left,
        right,
        top,
        bottom,
        width,
        height,
        pad: parseFloat(paddingLeft),
      };
    });
  const foot = await box(".World__Footer");
  const inner = await box(".Header__Inner");
  expect(foot.left).toBeCloseTo(inner.left + inner.pad, 0);
  expect(foot.right).toBeCloseTo(inner.right - inner.pad, 0);
  expect((await box(".World__Keys")).bottom).toBeLessThan(foot.top);
  const icon = await box(".Header__Motion .Toggle__Icon");
  const sound = await box(".Header__Sound .Toggle__Icon");
  expect([icon.width, icon.height]).toEqual([sound.width, sound.height]);
  expect(Math.abs((await bottom(".World__Footer")) - motion)).toBeLessThan(3);
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
  await expect(page.locator(".World__Footer")).toBeHidden();
  await page.waitForTimeout(1500);
  expect(Math.abs((await bottom(".World__Back")) - motion)).toBeLessThan(3);
  // "vai avanti" è per chi naviga da tastiera: si vede solo col focus
  const next = page.locator(".World__Next");
  await expect(next).toHaveCSS("opacity", "0");
  await page.keyboard.press("Tab");
  await page.locator("[data-world-continue]").focus();
  await expect(next).toHaveCSS("opacity", "1");
});

test("telefono in orizzontale: le frecce non coprono il pupo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await enter(page);
  await toMeadow(page);
  const keys = await page.locator(".World__Keys").boundingBox();
  expect((keys?.x ?? 999) + (keys?.width ?? 0)).toBeLessThan(844 * 0.35);
});

test("in ciao! il pallino è sempre in vista sugli oggetti con la modalina @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=ciao");
  await inside(page, "ciao");
  for (const name of [/^Libri/, /fotografica/, /Via Lattea/])
    await expect(
      page.getByRole("button", { name }).locator(".World__Enter"),
    ).toHaveCSS("opacity", "1");
});

test("nello studio il computer porta ai progetti; in ciao! non c'è più @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=ciao");
  await inside(page, "ciao");
  const computer = page.getByRole("button", { name: /^Computer/ });
  await expect(page.getByRole("button", { name: /^Libri/ })).toBeVisible();
  await expect(computer).toBeHidden();
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await expect(page.getByRole("button", { name: /^Libri/ })).toBeHidden();
  await computer.press("Enter");
  await listOpen(page);
  await expect(page.getByRole("heading", { name: "Portfolio" })).toBeFocused();
  // risalendo, il focus torna in un punto che c'è ancora
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[data-world-continue]")).toBeFocused();
});
