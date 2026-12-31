import {
  audit,
  built,
  enter,
  expect,
  goDown,
  inside,
  scrollWorks,
  test,
  toMeadow,
  world,
} from "./site";

test("preloader senza violazioni", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Entra senza audio" }),
  ).toBeVisible();
  // le scelte hanno finito di comparire: a metà il contrasto è ancora basso, e via software dura di più
  await expect(page.locator(".Preloader__Actions")).toHaveCSS("opacity", "1");
  await page.waitForTimeout(1500);
  await audit(page);
});

test("hero e prato senza violazioni @mobile", async ({ page }) => {
  await enter(page);
  await page.waitForTimeout(2500); // il titolo ha finito di entrare
  await audit(page);
  await toMeadow(page);
  await audit(page);
});

for (const room of ["ciao", "lavori", "contatti"] as const)
  test(`${room}: nessuna violazione @mobile`, async ({ page }) => {
    await enter(page, `/?vai=${room === "ciao" ? "salotto" : room}`);
    await inside(page, room);
    await page.waitForTimeout(1500); // i testi hanno finito di entrare
    await audit(page);
  });

test("i progetti sotto allo studio: nessuna violazione @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=portfolio");
  await inside(page, "lavori");
  await page.waitForTimeout(1500);
  await audit(page);
  await scrollWorks(page, "end");
  await page.waitForTimeout(1200);
  await audit(page);
});

test("sotto casa e modaline senza violazioni", async ({ page }) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  for (const name of [/^Libri/, /^Quadro/]) {
    // i bottoni sono per tastiera e screen reader: col mouse si clicca il disegno sotto
    await page.getByRole("button", { name }).press("Enter");
    await expect(page.locator("dialog[open]")).toBeVisible();
    await page.waitForTimeout(900);
    await audit(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Ciao splendore!").first()).toBeInViewport();
  await page.waitForTimeout(1500);
  await audit(page);
});

test("col TAB si raggiungono le porte e il focus si vede", async ({ page }) => {
  await enter(page);
  await toMeadow(page);
  const door = page.locator('[data-world-go="lavori"]');
  for (let i = 0; i < 20; i++) {
    if (await door.evaluate((b) => b === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(door).toBeFocused();
  const marks = await door.evaluate((b) => {
    const all = [b, ...b.querySelectorAll("*")].map((e) => getComputedStyle(e));
    return all.some(
      (s) =>
        (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
        s.boxShadow !== "none",
    );
  });
  expect(marks).toBe(true);
  await page.keyboard.press("Enter");
  await inside(page, "lavori");
});

test.describe("movimento ridotto", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("si gira tra le stanze senza viaggi", async ({ page }) => {
    await enter(page, "/?vai=studio");
    await inside(page, "lavori");
    await goDown(page);
    await scrollWorks(page, "end");
    await page.keyboard.press("ArrowDown");
    await inside(page, "contatti");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-world-nav]")).toBeVisible();
  });
  test("una rotella che non smette si ferma sul prato", async ({ page }) => {
    await enter(page);
    await built(page);
    await page.mouse.move(600, 400);
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(1500);
    const { mode, intro } = (await world(page)) ?? {};
    expect({ mode, intro }).toEqual({ mode: "meadow", intro: 1 });
    await page.mouse.wheel(0, 120); // una spinta nuova invece passa
    await inside(page, "lavori");
  });
});

for (const [width, height] of [
  [640, 400],
  [768, 500],
  [1024, 560],
] as const)
  test(`preloader a ${width}×${height}: la linea non taglia le scelte`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const go = page.getByRole("button", { name: "Entra con l'audio" });
    await expect(go).toBeVisible();
    await page.waitForTimeout(1200); // le scelte sono arrivate al loro posto
    const line = await page.locator("[data-preloader-line]").boundingBox();
    const icon = await page.locator(".Preloader__SoundIcon").boundingBox();
    const silent = await page
      .getByRole("button", { name: "Entra senza audio" })
      .boundingBox();
    if (!line || !icon || !silent) throw new Error("manca il preloader");
    expect(icon.y).toBeGreaterThan(line.y + line.height);
    expect(silent.y + silent.height).toBeLessThanOrEqual(height);
  });

for (const [width, height] of [
  [320, 568],
  [720, 450], // zoom al 200% su 1440
  [360, 225], // zoom al 400%
] as const)
  test(`${width}×${height}: niente scorrimento orizzontale`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await enter(page, "/?vai=contatti");
    await inside(page, "contatti");
    const over = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
  });

for (const [width, height] of [
  [320, 256], // zoom al 400% su 1280×1024
  [360, 225],
  [480, 320],
  [568, 320],
  [320, 568],
  [320, 480],
  [320, 640],
  [360, 640],
] as const)
  test(`contatti a ${width}×${height}: si legge tutto e niente copre i link`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await enter(page, "/?vai=contatti");
    await inside(page, "contatti");
    await page.waitForTimeout(2500); // testi e bottoni hanno finito di entrare
    const panel = page.locator(".World__Panel--Contact");
    const size = await panel.evaluate((p) => ({
      over: p.scrollWidth - p.clientWidth,
      width: p.clientWidth,
    }));
    expect(size.over).toBeLessThanOrEqual(0);
    expect(size.width).toBe(width);
    const covered = await panel.evaluate((p) => {
      const covers = [
        ...document.querySelectorAll(
          ".Header button, .Header a, [data-world-back]",
        ),
      ].map((e) => e.getBoundingClientRect());
      const bad: string[] = [];
      for (const el of p.querySelectorAll("a, [data-title], [data-rise]")) {
        // ci si arriva da sopra e da sotto, come col TAB e con maiuscole+TAB
        for (const from of [0, p.scrollHeight]) {
          p.scrollTop = from;
          el.scrollIntoView({ block: "nearest", behavior: "instant" });
          const r = el.getBoundingClientRect();
          if (!r.width) continue; // il QR code c'è solo da desktop
          const box = p.getBoundingClientRect();
          const top = Math.max(r.top, box.top + p.clientTop);
          const bottom = Math.min(
            r.bottom,
            box.top + p.clientTop + p.clientHeight,
          );
          if (
            bottom - top < Math.min(r.height, 20) - 1 || // (mezzi pixel)
            covers.some(
              (c) =>
                c.left < r.right &&
                c.right > r.left &&
                c.top < bottom &&
                c.bottom > top,
            )
          )
            bad.push(`${el.textContent?.trim().slice(0, 20)} (da ${from})`);
        }
      }
      return bad;
    });
    expect(covered).toEqual([]);
  });

test("Esc da sotto casa: il focus torna alla porta di ciao!", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  await page.locator("[data-world-continue]").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sotto-casa")).toBeFocused();
  await page.waitForTimeout(1300); // è arrivato in fondo
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => (await world(page))?.mode, { timeout: 20_000 })
    .toBe("meadow");
  await expect(page.locator('[data-world-go="ciao"]')).toBeFocused();
});

test('Esc da "vai avanti": il focus torna alla porta della stanza', async ({
  page,
}) => {
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  await page.locator("[data-world-continue]").focus();
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => (await world(page))?.mode, { timeout: 20_000 })
    .toBe("meadow");
  await expect(page.locator('[data-world-go="lavori"]')).toBeFocused();
});

test("il testo che rotola si legge una volta sola", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Entra senza audio", exact: true }),
  ).toBeVisible();
  await enter(page);
  for (const name of ["ciao!", "portfolio", "contatti"])
    await expect(
      page.getByRole("navigation").getByRole("link", { name, exact: true }),
    ).toHaveCount(1);
});

test('"vai avanti" nelle skill porta il focus sul titolo di quella che arriva', async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".World")).toHaveClass(/is-under/);
  const next = page.locator("[data-world-continue]");
  await expect
    .poll(
      async () => {
        await next.focus();
        await page.keyboard.press("Enter");
        await page.waitForTimeout(400);
        return page.evaluate(() => document.activeElement?.textContent);
      },
      { intervals: [1500] },
    )
    .toMatch(/Skill\s*tecniche/);
});

test("nella pagina di un progetto Esc è annunciato giusto e il focus non finisce coperto", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await enter(page);
  await expect(page.locator(".World__Hint")).toHaveCSS("visibility", "hidden");
  await built(page);
  await page.evaluate(() => {
    const link = document.querySelector<HTMLElement>(
      '[data-world-link="lavori"]',
    );
    link?.click();
  });
  await inside(page, "lavori");
  await goDown(page);
  await page.locator('[data-work="supernova-ui"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-world-status]")).toHaveText(
    "Esc per tornare ai progetti.",
  );
  const open = page.locator(".WorkPage__Open a").first();
  await page.waitForTimeout(1500);
  await page.keyboard.press("Tab");
  await expect(open).toBeFocused();
  const low = await open.evaluate((e) => e.getBoundingClientRect().bottom);
  const hint = await page
    .locator(".ScrollHint")
    .evaluate((e) => e.getBoundingClientRect().top);
  expect(low).toBeLessThanOrEqual(hint);
});
