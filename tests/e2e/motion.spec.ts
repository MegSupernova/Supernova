import type { Page } from "@playwright/test";
import sharp from "sharp";
import {
  audit,
  built,
  enter,
  expect,
  inside,
  listOpen,
  menu,
  test,
  toMeadow,
  world,
} from "./site";

/* Motion off spegne tutto, e "scroll down" porta in giro per il sito */

const off = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("motion", "paused"));

/** Da qui in poi segna ogni scritta spezzata in lettere e ogni animazione partita */
const watch = (page: Page) =>
  page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const look = () => {
      for (const a of document.getAnimations())
        if (a.playState === "running" && a instanceof CSSAnimation)
          seen.add(`animazione ${a.animationName}`);
        else if (a.playState === "running" && a instanceof CSSTransition)
          seen.add(`transizione ${a.transitionProperty}`);
      for (const e of document.querySelectorAll(
        ":is(.Hero__Name, .Hero__Line, [data-title], [data-work-title]) div div",
      ))
        seen.add(`lettere di ${e.closest("h1, h2, h3")?.className}`);
      requestAnimationFrame(look);
    };
    look();
  });
const seen = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
/** Il passaggio in corso è finito */
const still = (page: Page) =>
  expect(page.locator(".is-sliding, .is-wiping")).toHaveCount(0);
const next = (page: Page) => page.locator(".ScrollHint").click();

/** Con meno movimento si scorre e si sfuma: nient'altro deve partire */
const MOVES = /animazione|transform|scale|rotate|lettere|grid|dash/;

const CALM = [
  ["motion off", off],
  [
    "movimento ridotto dal sistema",
    (page: Page) => page.emulateMedia({ reducedMotion: "reduce" }),
  ],
] as const;

for (const [how, calm] of CALM)
  test(`${how}: si scorre e si sfuma e basta, in tutto il giro @mobile`, async ({
    page,
  }) => {
    await calm(page);
    await enter(page);
    await built(page);
    await watch(page);
    await next(page);
    await expect.poll(async () => (await world(page))?.intro).toBe(1);
    await still(page);
    await next(page);
    await inside(page, "lavori");
    await still(page);
    await next(page);
    await listOpen(page);
    await menu(page, "ciao!").click();
    await inside(page, "ciao");
    await expect(page.locator(".World")).toHaveClass(/is-under/);
    await still(page);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(600);
    await menu(page, "contatti").click();
    await inside(page, "contatti");
    const all = await seen(page);
    expect(all.filter((what) => MOVES.test(what))).toEqual([]);
    expect(all).toContain("transizione opacity");
  });

/** Quanto è chiaro lo schermo, da 0 a 1, in ogni fotogramma del passaggio */
async function light(
  page: Page,
  act: () => Promise<unknown>,
  done: () => Promise<unknown>,
) {
  const cdp = await page.context().newCDPSession(page);
  const shots: string[] = [];
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    shots.push(data);
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 60,
    maxWidth: 320,
    maxHeight: 320,
  });
  await page.waitForTimeout(150);
  await act();
  await done();
  await still(page);
  await page.waitForTimeout(500);
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  return Promise.all(
    shots.map(async (data) => {
      const { channels } = await sharp(Buffer.from(data, "base64"))
        .greyscale()
        .stats();
      return channels[0].mean / 255;
    }),
  );
}

// WCAG 2.3.1: un lampo è un cambio di luce che va e torna. Tra due schermate la luce deve restare tra
// quella di partenza e quella d'arrivo; il margine è per ciò che scorre (una foto scura che passa)
test("motion off: nessun passaggio lampeggia, si va da una schermata all'altra senza vuoti", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "i fotogrammi si leggono da Chromium");
  test.slow();
  await off(page);
  await enter(page);
  await built(page);
  const list = page.locator("[data-works-list]");
  const project = page.locator('[data-works-page="supernova-ui"]');
  const key = (k: string) => () => page.keyboard.press(k);
  const to = (name: string) => () => menu(page, name).click();
  const trips: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
    [
      "hero, prato",
      key("PageDown"),
      () => expect.poll(async () => (await world(page))?.intro).toBe(1),
    ],
    ["prato, studio", key("PageDown"), () => inside(page, "lavori")],
    ["studio, portfolio", key("PageDown"), () => listOpen(page)],
    [
      "apre il progetto",
      async () => {
        await list.locator('[data-work="supernova-ui"]').focus();
        await page.keyboard.press("Enter");
      },
      () => expect(list).toHaveCSS("visibility", "hidden"),
    ],
    ["chiude il progetto", key("Escape"), () => expect(project).toBeHidden()],
    ["menu, contatti", to("contatti"), () => inside(page, "contatti")],
    ["menu, ciao!", to("ciao!"), () => inside(page, "ciao")],
    [
      "esc, prato",
      key("Escape"),
      () => expect.poll(async () => (await world(page))?.mode).toBe("meadow"),
    ],
  ];
  for (const [name, act, done] of trips) {
    const all = await light(page, act, done);
    const ends = [all[0], all[all.length - 1]];
    expect(all.length, `${name}: fotogrammi`).toBeGreaterThan(8);
    expect(Math.max(...all), `${name}: lampo chiaro`).toBeLessThan(
      Math.max(...ends) + 0.08,
    );
    expect(Math.min(...all), `${name}: lampo scuro`).toBeGreaterThan(
      Math.min(...ends) - 0.08,
    );
  }
});

test("motion off: la scritta accanto al bottone sfuma dov'è, le parole non saltano via @mobile", async ({
  page,
}) => {
  await enter(page);
  const button = page.locator(".MotionToggle");
  await button.click();
  await page.mouse.move(200, 200);
  await button.evaluate((e: HTMLElement) => e.blur());
  await expect(button.locator(".Toggle__Label")).toHaveCSS("opacity", "1");
  // ogni fotogramma, da quando la scritta comincia ad andarsene
  const frames = await button.evaluate(async (e) => {
    const get = (what: string) =>
      getComputedStyle(e.querySelector(what) as Element);
    while (e.classList.contains("is-told"))
      await new Promise(requestAnimationFrame);
    const all: { name: string; opacity: number }[] = [];
    do {
      await new Promise(requestAnimationFrame);
      all.push({
        name: get(".Toggle__Name").translate,
        opacity: Number(get(".Toggle__Label").opacity),
      });
    } while (all.length < 200 && all[all.length - 1].opacity > 0);
    return all;
  });
  expect(new Set(frames.map(({ name }) => name))).toEqual(
    new Set([frames[0].name]),
  );
  expect(frames[0].name).not.toContain("110%");
  expect(
    frames.filter(({ opacity }) => opacity > 0 && opacity < 1).length,
  ).toBeGreaterThan(3);
});

test('toccando il motion o "scroll down" non lampeggia nessun altro bottone, e da telefono "scroll down" resta chiuso @mobile', async ({
  page,
}) => {
  await enter(page, "/?vai=portfolio");
  await listOpen(page);
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  await page.mouse.move(150, 300);
  await expect(page.locator("[data-world-out]")).toHaveCSS("opacity", "1");
  await expect(page.locator(".ScrollHint")).toHaveClass(/is-idle/);
  // la scritta ha finito di chiudersi
  await expect
    .poll(() =>
      page
        .locator(".ScrollHint__Fold")
        .evaluate((e) => e.getBoundingClientRect().width),
    )
    .toBe(0);
  /** Il massimo, fotogramma per fotogramma, di quello che dovrebbe restare nascosto */
  const watching = () =>
    page.evaluate(() => {
      const max = { button: 0, dots: 0, hint: 0 };
      Object.assign(window, { max });
      const seen = (e: Element) => {
        const { opacity, transform, scale } = getComputedStyle(e, "::before");
        const flat = transform.startsWith("matrix(0,") || scale === "0";
        return flat ? 0 : Number(opacity);
      };
      const look = () => {
        for (const e of document.querySelectorAll(
          "[data-world-out] .Button:not([hidden]) .Button__Disc",
        ))
          max.button = Math.max(max.button, seen(e));
        for (const e of document.querySelectorAll(
          ".Header__Link:not([aria-current])",
        ))
          max.dots = Math.max(max.dots, seen(e));
        const fold = document.querySelector(".ScrollHint__Fold") as Element;
        max.hint = Math.max(max.hint, fold.getBoundingClientRect().width);
        requestAnimationFrame(look);
      };
      look();
    });
  const most = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            max: { button: number; dots: number; hint: number };
          }
        ).max,
    );
  await watching();
  const motion = page.locator(".MotionToggle");
  // spento e riacceso
  for (const state of [/is-motion-paused/, /^(?!.*is-motion-paused)/]) {
    if (phone) await motion.dispatchEvent("pointerdown");
    await motion.click();
    await expect(page.locator("html")).toHaveClass(state);
    await page.waitForTimeout(700);
  }
  const { button, dots, hint } = await most();
  expect({ button, dots }).toEqual({ button: 0, dots: 0 });
  if (phone) expect(hint).toBe(0);
  await next(page);
  await page.waitForTimeout(1200);
  expect((await most()).button).toBe(0);
  await inside(page, "lavori");
});

test("motion off: il testo di ciao! sale scorrendo, senza scatti @mobile", async ({
  page,
}) => {
  await off(page);
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  const tops = await page.evaluate(async () => {
    const under = document.querySelector("[data-world-under]") as Element;
    const list: number[] = [];
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    const start = performance.now();
    while (performance.now() - start < 1500) {
      list.push(under.getBoundingClientRect().top / innerHeight);
      await new Promise(requestAnimationFrame);
    }
    return list;
  });
  expect(tops.filter((top) => top > 0.05 && top < 0.95).length).toBeGreaterThan(
    8,
  );
  expect(Math.abs(tops.at(-1) ?? 1)).toBeLessThan(0.01);
});

test("motion off: nel portfolio lo scroll è quello del browser, e titolo e immagine vanno insieme", async ({
  page,
}) => {
  await off(page);
  await enter(page, "/?vai=portfolio");
  await inside(page, "lavori");
  await listOpen(page);
  const list = page.locator("[data-works-list]");
  await expect(list).not.toHaveClass(/is-stepped/);
  const where = () =>
    list.evaluate((el) => {
      const y = (what: string) =>
        el.querySelector(what)?.getBoundingClientRect().top ?? 0;
      return y("[data-band-line]") - y("[data-band-frame]");
    });
  const before = await where();
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(120);
  expect(Math.abs((await where()) - before)).toBeLessThan(1);
  // "pagina giù" porta il progetto in mezzo allo schermo
  await page.keyboard.press("PageDown");
  await expect
    .poll(() =>
      list
        .locator("[data-band-frame]")
        .first()
        .evaluate((el) => {
          const { top, height } = el.getBoundingClientRect();
          return Math.abs(top + height / 2 - innerHeight / 2);
        }),
    )
    .toBeLessThan(3);
});

test("motion off: il pupo non segue il mouse, e riacceso ricomincia", async ({
  page,
}) => {
  await enter(page);
  await page.locator(".MotionToggle").click();
  const turn = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            pupo: {
              stage: { model: { head: { rotation: { y: number } } } };
            };
          }
        ).pupo.stage.model.head.rotation.y,
    );
  await page.mouse.move(1200, 200);
  await page.waitForTimeout(1500);
  expect(Math.abs(await turn())).toBeLessThan(0.03);
  await page.locator(".MotionToggle").click();
  // il pupo guarda anche il bottone col focus: qui conta solo il mouse
  await page.locator(".MotionToggle").evaluate((e: HTMLElement) => e.blur());
  await page.mouse.move(1200, 210);
  await expect.poll(turn).toBeGreaterThan(0.15);
});

test("motion spento a metà strada: il pupo arriva lo stesso", async ({
  page,
}) => {
  await enter(page);
  await toMeadow(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await world(page))?.s).toBeGreaterThan(1);
  await page.locator(".MotionToggle").click();
  await inside(page, "contatti");
});

test("motion off vale anche nelle altre pagine", async ({ page }) => {
  await off(page);
  await page.goto("/portfolio/supernova-ui/");
  await expect(page.locator("html")).toHaveClass(/is-motion-paused/);
  await expect(page.locator(".RollLink__Text").first()).toHaveCSS(
    "transition-property",
    "opacity",
  );
});

test('"scroll down" c\'è sempre e un clic porta avanti @mobile', async ({
  page,
}) => {
  await enter(page);
  await built(page);
  const hint = page.locator(".ScrollHint");
  const free = () =>
    hint.evaluate((e) => {
      const { left, top, width, height } = e.getBoundingClientRect();
      const on = document.elementFromPoint(left + width / 2, top + height / 2);
      return on?.closest(".ScrollHint") === e;
    });
  expect(await free()).toBe(true);
  await next(page);
  await expect.poll(async () => (await world(page))?.intro).toBe(1);
  expect(await free()).toBe(true);
  await next(page);
  await inside(page, "lavori");
  expect(await free()).toBe(true);
  await audit(page);
  await next(page);
  await listOpen(page);
  expect(await free()).toBe(true);
  // le punte si fermano col movimento ridotto, e restano visibili
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of await hint.locator("path").all()) {
    await expect(path).toHaveCSS("animation-name", "none");
    await expect(path).toHaveCSS("opacity", "1");
  }
});

test('fermi per due secondi "scroll down" lascia solo la freccia, e muovendosi torna @mobile', async ({
  page,
}) => {
  await enter(page);
  await built(page);
  const hint = page.locator(".ScrollHint");
  const fold = hint.locator(".ScrollHint__Fold");
  const width = () => fold.evaluate((e) => e.getBoundingClientRect().width);
  const middle = () =>
    hint.evaluate((e) => {
      const { left, width } = e.getBoundingClientRect();
      return Math.abs(left + width / 2 - innerWidth / 2);
    });
  await page.mouse.move(200, 200);
  await expect.poll(width).toBeGreaterThan(60);
  await expect(hint).toHaveClass(/is-idle/);
  await expect.poll(width).toBe(0);
  expect(await middle()).toBeLessThan(10);
  await expect(hint.locator(".ScrollHint__Arrow")).toBeInViewport({ ratio: 1 });
  expect(
    await hint.evaluate((e) => innerHeight - e.getBoundingClientRect().bottom),
  ).toBeLessThan(40);
  await page.mouse.move(230, 220);
  await expect.poll(width).toBeGreaterThan(60);
  // il viaggio dura più di due secondi: all'arrivo la scritta si rilegge
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await world(page))?.intro).toBe(1);
  await expect(hint).not.toHaveClass(/is-idle/);
});

test('lo sfondo di "scroll down" entra ed esce con la stessa animazione', async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  const glass = () =>
    page
      .locator(".ScrollHint")
      .evaluate((e) => Number(getComputedStyle(e, "::before").opacity));
  const steps = (key: string) =>
    page.evaluate(async (key) => {
      const hint = document.querySelector(".ScrollHint") as Element;
      const list: number[] = [];
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
      const start = performance.now();
      while (performance.now() - start < 900) {
        list.push(Number(getComputedStyle(hint, "::before").opacity));
        await new Promise(requestAnimationFrame);
      }
      return list.filter((o) => o > 0.05 && o < 0.95).length;
    }, key);
  expect(await glass()).toBe(0);
  expect(await steps("ArrowDown")).toBeGreaterThan(3);
  expect(await glass()).toBe(1);
  await page.waitForTimeout(600);
  expect(await steps("ArrowUp")).toBeGreaterThan(3);
  expect(await glass()).toBe(0);
});

test('vicino a "scroll down" il pavimento della stanza si solleva, e allontanandosi torna giù', async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  const hint = page.locator(".ScrollHint");
  const lift = page.locator(".ScrollHint__Lift");
  await expect(lift).toBeHidden();
  const box = await hint.boundingBox();
  if (!box) throw new Error('manca "scroll down"');
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y - 20);
  await expect(lift).toBeVisible();
  await expect(lift).toHaveCSS("transform", "none");
  // l'arco sta in mezzo, sopra alla scritta
  const arc = await lift.boundingBox();
  if (!arc) throw new Error("manca l'arco");
  const now = await hint.boundingBox();
  if (!now) throw new Error('manca "scroll down"');
  expect(Math.abs(arc.x + arc.width / 2 - now.x - now.width / 2)).toBeLessThan(
    2,
  );
  await page.mouse.move(x, box.y - 200);
  await expect(lift).toBeHidden();

  // con motion off non si solleva niente
  await page.getByRole("button", { name: "Motion" }).click();
  await page.mouse.move(x, box.y - 20);
  await expect(hint).toHaveClass(/is-near/);
  await expect(lift).toBeHidden();
});
