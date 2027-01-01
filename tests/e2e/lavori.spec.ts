import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import {
  audit,
  enter,
  expect,
  goDown,
  inside,
  listOpen,
  menu,
  noWebGL,
  scrollWorks,
  test,
  toMeadow,
} from "./site";

// i progetti cambiano: si leggono dai dati (che importano immagini, qui non si può)
const SLUGS = [
  ...readFileSync("src/data/works.ts", "utf8").matchAll(/slug: "([^"]+)"/g),
].map((m) => m[1]);
const FIRST = "supernova-ui";
const LAST = SLUGS[SLUGS.length - 1];
const sheet = (page: Page, slug: string) =>
  page.locator(`[data-works-page="${slug}"]`);
const band = (page: Page, slug: string) =>
  page.locator(`[data-works-list] [data-work="${slug}"]`);
/** Il progetto è aperto e il movimento è finito */
async function opened(page: Page, slug: string) {
  await expect(page).toHaveURL(new RegExp(`/portfolio/${slug}/$`));
  await expect(sheet(page, slug)).toBeVisible();
  await expect(page.locator("[data-works-list]")).toHaveCSS(
    "visibility",
    "hidden",
  );
}
async function listed(page: Page) {
  await expect(page.locator("[data-works-page]:not([hidden])")).toHaveCount(0);
  await expect(page.locator("[data-works-list]")).toHaveCSS(
    "visibility",
    "visible",
  );
}
const start = async (page: Page) => {
  await enter(page, "/?vai=portfolio");
  await inside(page, "lavori");
  // la stanza è già lì mentre il preloader si apre: finché non è sparito la rotella è sua
  await expect(page.locator(".Preloader")).toHaveCount(0);
};

test("la scritta Portfolio, poi i progetti; un clic ovunque sulla fascia apre @mobile", async ({
  page,
}) => {
  await start(page);
  await expect(page.getByRole("heading", { name: "Portfolio" })).toBeVisible();
  const first = band(page, FIRST);
  await first.scrollIntoViewIfNeeded();
  const box = await first.boundingBox();
  if (!box) throw new Error("manca la fascia");
  // vicino all'angolo: né titolo né immagine
  await first.click({ position: { x: box.width - 30, y: 8 } });
  await opened(page, FIRST);
  await expect(
    sheet(page, FIRST).getByRole("heading", { name: "Supernova UI" }),
  ).toBeFocused();
  await expect(
    sheet(page, FIRST).getByRole("link", { name: /^Apri il sito/ }),
  ).toHaveAttribute("target", "_blank");
});

test("sotto alla scritta Portfolio si affaccia un bel pezzo del primo progetto @mobile", async ({
  page,
}) => {
  await start(page);
  const frame = band(page, FIRST).locator("[data-band-frame]");
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await expect
    .poll(async () => height - ((await frame.boundingBox())?.y ?? height))
    .toBeGreaterThan(height * 0.28);
  const box = await frame.boundingBox();
  const title = await page
    .getByRole("heading", { name: "Portfolio" })
    .boundingBox();
  if (!box || !title) throw new Error("manca un pezzo");
  expect(box.y).toBeGreaterThan(title.y + title.height);
  if (width < 768) {
    // da telefono col suo titolo, e quasi intera
    expect(height - box.y).toBeGreaterThan(height * 0.45);
    const name = band(page, FIRST).locator("[data-band-title]");
    await expect(name).toBeInViewport({ ratio: 1 });
    await expect(band(page, FIRST)).not.toHaveAttribute("data-texts", "off");
  }
  expect(box.width).toBeGreaterThan(
    width < 768 ? width * 0.85 : Math.min(width * 0.4, height * 0.62),
  );
});

test("un clic sul progetto che spunta sotto lo porta al centro, non lo apre al posto dell'altro @mobile", async ({
  page,
}) => {
  await start(page);
  const next = band(page, SLUGS[1]);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => offCentre(page, FIRST)).toBeLessThan(0.005);
  const box = await next.boundingBox();
  const size = page.viewportSize();
  if (!box || !size) throw new Error("manca la fascia");
  expect(box.y).toBeLessThan(size.height - 20);
  await page.waitForTimeout(300);
  await page.mouse.click(size.width / 2, (box.y + size.height) / 2);
  await expect.poll(() => offCentre(page, SLUGS[1])).toBeLessThan(0.005);
  await expect(page).not.toHaveURL(/\/portfolio\//);
  await page.waitForTimeout(300);
  await page.mouse.click(size.width / 2, size.height / 2);
  await opened(page, SLUGS[1]);
});

test("finita l'animazione, immagine e titolo sono al loro posto @mobile", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  const left = () =>
    sheet(page, FIRST).evaluate(
      (el) =>
        [
          ...el.querySelectorAll<HTMLElement>(
            "[data-page-frame], [data-page-title], [data-page-title] *, [data-rise]",
          ),
        ].filter((e) => e.style.transform || e.style.width || e.style.opacity)
          .length,
    );
  await expect.poll(left).toBe(0);
  await expect(sheet(page, FIRST).locator("[data-page-title]")).toHaveText(
    "Supernova UI",
  );
});

test("aperto un progetto l'immagine sta attaccata in cima, sotto restano titolo e testo @mobile", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  const { height = 0, width = 0 } = page.viewportSize() ?? {};
  const el = sheet(page, FIRST);
  const frame = await el.locator("[data-page-frame]").boundingBox();
  const title = await el.locator("[data-page-title]").boundingBox();
  const intro = await el.locator("[data-rise]").first().boundingBox();
  if (!frame || !title || !intro) throw new Error("manca un pezzo");
  expect(frame.y).toBe(0);
  expect(frame.height / height).toBeLessThan(0.8);
  expect(title.y).toBeGreaterThan(frame.y + frame.height);
  expect(title.y + title.height).toBeLessThan(height);
  // affiancati dove c'è spazio, uno sotto all'altro sul telefono
  if (width >= 768) expect(intro.x).toBeGreaterThan(title.x + title.width);
  else expect(intro.y).toBeGreaterThan(title.y + title.height);
});

/** Le lettere del titolo di una fascia, dalla prima all'ultima: quanto si vedono */
const letters = (page: Page, slug: string) =>
  band(page, slug)
    .locator("[data-band-line]")
    .evaluate((title) => {
      const own = Number(getComputedStyle(title).opacity);
      const all = [...title.querySelectorAll("div")].filter(
        (e) => !e.children.length,
      );
      return all.length
        ? all.map((e) => own * Number(getComputedStyle(e).opacity))
        : [own];
    });
/** L'onda al contrario: l'ultima lettera se n'è andata prima della prima */
const wavesOut = (page: Page, slug: string) =>
  expect
    .poll(
      async () => {
        const all = await letters(page, slug);
        return all[0] - all[all.length - 1];
      },
      { intervals: [15] },
    )
    .toBeGreaterThan(0.4);

test("le scritte di un progetto escono come sono entrate: tornando a Portfolio e aprendolo @mobile", async ({
  page,
}) => {
  await start(page);
  await listOpen(page);
  const whole = () =>
    expect.poll(() => letters(page, FIRST), { timeout: 8000 }).toEqual([1]);
  const gone = () => expect.poll(() => letters(page, FIRST)).toEqual([0]);
  await page.keyboard.press("ArrowDown");
  await whole();
  await page.keyboard.press("ArrowUp");
  if ((page.viewportSize()?.width ?? 0) < 768) {
    // da telefono il progetto si vede anche da lì: le scritte restano ferme
    for (let i = 0; i < 12; i++) {
      expect(await letters(page, FIRST)).toEqual([1]);
      await page.waitForTimeout(100);
    }
  } else {
    await wavesOut(page, FIRST);
    await gone();
    // sulla scritta Portfolio non rientrano
    await page.waitForTimeout(900);
    await gone();
  }

  await page.keyboard.press("ArrowDown");
  await whole();
  await band(page, FIRST).click();
  await wavesOut(page, FIRST);
  await opened(page, FIRST);
  await page.goBack();
  await listed(page);
  await whole();
});

test("dalla porta si entra nello studio; scorrendo arriva il Portfolio, scritto per intero @mobile", async ({
  page,
}) => {
  await enter(page);
  await toMeadow(page);
  await page.locator('[data-world-go="lavori"]').press("Enter");
  await inside(page, "lavori");
  const title = page.getByRole("heading", { name: "Portfolio" });
  await expect(title).not.toBeInViewport();
  await goDown(page);
  await expect(title).toBeInViewport({ ratio: 1 });
  // il pupo è rimasto di sopra, e nessun altro 3D parte qui
  await expect(page.locator("[data-works] canvas")).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await expect(title).not.toBeInViewport();
  await inside(page, "lavori");
});

test("entrando in Portfolio entra solo la scritta, a onda come gli altri titoli @mobile", async ({
  page,
}) => {
  const title = page.getByRole("heading", { name: "Portfolio" });
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  // a ogni frame: dove sta la scritta, se le lettere entrano, se si muove anche altro
  await page.evaluate(() => {
    const panel = document.querySelector("[data-works]") as HTMLElement;
    const title = panel.querySelector("h3") as HTMLElement;
    const seen = { tops: new Set<number>(), faded: 0, moving: 0 };
    Object.assign(window, { seen });
    const look = () => {
      const top =
        title.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      seen.tops.add(Math.round(top));
      if (getComputedStyle(title).opacity !== "1") seen.moving++;
      for (const el of title.querySelectorAll("*"))
        if (getComputedStyle(el).opacity !== "1") seen.faded++;
      // onda e righe dividono i testi in pezzi, mentre entrano
      if (panel.querySelector("[data-band-line] div")) seen.moving++;
      requestAnimationFrame(look);
    };
    look();
  });
  await goDown(page);
  // finita l'onda il titolo torna un testo solo
  await expect(title.locator("*")).toHaveCount(0);
  await expect(title).toHaveText("Portfolio");
  const seen = await page.evaluate(() => {
    const { seen } = window as unknown as {
      seen: { tops: Set<number>; faded: number; moving: number };
    };
    return { ...seen, tops: seen.tops.size };
  });
  expect(seen.faded).toBeGreaterThan(0);
  expect(seen.moving).toBe(0);
  expect(seen.tops).toBeLessThanOrEqual(2); // arrotondamenti
});

test("in fondo a un progetto si continua col prossimo; indietro torna all'elenco", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  const next = sheet(page, FIRST).locator(`[data-work="${LAST}"]`);
  await sheet(page, FIRST).evaluate((e) =>
    e.scrollTo({ top: e.scrollHeight, behavior: "instant" }),
  );
  await expect(next).toBeInViewport();
  await expect(next.locator("[data-band-line]")).toBeInViewport({ ratio: 1 });
  await expect(next).not.toHaveAttribute("data-texts", "off");
  await page.keyboard.press("ArrowDown");
  await opened(page, LAST);
  await page.goBack();
  await listed(page);
  await expect(page).toHaveURL(/\?vai=portfolio$/);
  await expect(band(page, LAST)).toBeFocused();
  await expect(band(page, LAST)).toBeInViewport();
  await page.goForward();
  await opened(page, LAST);
});

test("la rotella: elenco, fondo, e solo allora contatti", async ({ page }) => {
  await start(page);
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(1300); // il passo al primo progetto finisce
  await inside(page, "lavori");
  await scrollWorks(page, "end");
  await page.waitForTimeout(1000);
  await page.mouse.wheel(0, 120);
  await inside(page, "contatti");
  // risalendo si riprende dal fondo dell'elenco
  await page.keyboard.press("ArrowUp");
  await inside(page, "lavori");
  await expect(band(page, LAST)).toBeInViewport();
});

test("Esc: dal progetto all'elenco, dall'elenco al prato", async ({ page }) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await expect(
    page.getByRole("button", { name: "Torna al portfolio" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await listed(page);
  await expect(band(page, FIRST)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-world-nav]")).toBeVisible();
  await expect(page.locator('[data-world-go="lavori"]')).toBeFocused();
});

test("doppio clic su Torna al portfolio: ci si ferma all'elenco", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.getByRole("button", { name: "Torna al portfolio" }).dblclick();
  await listed(page);
  await page.waitForTimeout(1500);
  await inside(page, "lavori");
  await expect(page).toHaveURL(/\?vai=portfolio$/);
});

test("tornati all'elenco, un clic su un altro progetto non va perso", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.waitForTimeout(1300); // finita l'apertura
  await page.getByRole("button", { name: "Torna al portfolio" }).click();
  await expect(page).not.toHaveURL(/portfolio\/supernova/);
  await page.waitForTimeout(200); // l'immagine sta ancora tornando al suo posto
  await band(page, LAST).evaluate((b: HTMLElement) => b.click());
  await opened(page, LAST);
  await expect(sheet(page, FIRST)).toBeHidden();
  await page.goBack();
  await listed(page);
});

test("un progetto in attesa si annulla con Esc", async ({ page }) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.waitForTimeout(1300); // finita l'apertura
  await page.getByRole("button", { name: "Torna al portfolio" }).click();
  await expect(page).not.toHaveURL(/portfolio\/supernova/);
  await page.waitForTimeout(200);
  await band(page, LAST).evaluate((b: HTMLElement) => b.click());
  await page.keyboard.press("Escape");
  await page.waitForTimeout(2000);
  await expect(sheet(page, LAST)).toBeHidden();
  await listed(page);
});

test("un'àncora scritta con un progetto aperto porta alla stanza e all'indirizzo del sito", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.waitForTimeout(1300);
  await page.evaluate(() => {
    location.hash = "contatti";
  });
  await inside(page, "contatti");
  await expect(page).not.toHaveURL(/portfolio/);
});

test("riaprendo un progetto si vede tutto, anche dopo un'apertura interrotta @mobile", async ({
  page,
}) => {
  await start(page);
  for (const wait of [1200, 2500]) {
    await band(page, FIRST).click();
    await page.waitForTimeout(wait);
    await page.goBack();
    await listed(page);
  }
  await band(page, FIRST).click();
  await opened(page, FIRST);
  const rest = sheet(page, FIRST).locator(".WorkPage__Text, .WorkPage__Next");
  for (const part of await rest.all())
    await expect(part).toHaveCSS("opacity", "1");
});

/** Quanto è lontano dal centro dello schermo un progetto, in parti di schermo: da telefono sotto all'header */
const offCentre = (page: Page, slug: string) =>
  band(page, slug).evaluate((e) => {
    const r = e.getBoundingClientRect();
    const bar =
      innerWidth < 768
        ? (document.querySelector(".Header__Inner") as HTMLElement).offsetHeight
        : 0;
    return Math.abs((r.top + r.bottom - bar - innerHeight) / 2 / innerHeight);
  });

test("dalla scritta un gesto, piano o forte, porta al primo progetto e lì si ferma", async ({
  page,
}) => {
  const list = page.locator("[data-works-list]");
  // una spintarella, e uno slancio lungo che cala come quello di un trackpad
  const soft = Array.from({ length: 8 }, () => 16);
  const hard = Array.from({ length: 70 }, (_, i) => 220 * 0.94 ** i);
  for (const push of [soft, hard]) {
    await start(page);
    // finché l'elenco sta arrivando, una spintarella non conta
    await listOpen(page);
    await page.mouse.move(640, 400);
    for (const delta of push) {
      await page.mouse.wheel(0, delta);
      await page.waitForTimeout(16);
    }
    await expect.poll(() => offCentre(page, FIRST)).toBeLessThan(0.02);
    await page.waitForTimeout(700);
    expect(await offCentre(page, FIRST)).toBeLessThan(0.02);
    await expect(band(page, FIRST)).not.toHaveAttribute("data-texts", "off");
  }
  // una spinta nuova: il progetto dopo; in su si ripassa dal primo, poi dalla scritta
  await page.mouse.wheel(0, 120);
  await expect.poll(() => offCentre(page, LAST)).toBeLessThan(0.02);
  for (const at of [
    () => offCentre(page, FIRST),
    () => list.evaluate((e) => e.scrollTop),
  ]) {
    await page.waitForTimeout(600);
    await page.mouse.wheel(0, -120);
    await expect.poll(at).toBeLessThan(0.02);
  }
  await inside(page, "lavori");
});

test("anche dai tasti: un progetto per volta, in mezzo allo schermo @mobile", async ({
  page,
}) => {
  await start(page);
  await page.waitForTimeout(600);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => offCentre(page, FIRST)).toBeLessThan(0.02);
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowUp");
  await expect
    .poll(() => page.locator("[data-works-list]").evaluate((e) => e.scrollTop))
    .toBe(0);
});

for (const [width, height] of [
  [390, 665],
  [320, 568],
  [430, 932],
])
  test(`telefono ${width}×${height}: il progetto si ferma tutto sotto all'header, anche col titolo su due righe @mobile`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    await listOpen(page);
    for (const title of [null, "Un titolo lungo che va su due righe"]) {
      if (title)
        await band(page, FIRST)
          .locator("[data-band-title]")
          .evaluate((e, text) => {
            e.textContent = text;
          }, title);
      // la misura si rifà al ridimensionamento
      await page.evaluate(() => window.dispatchEvent(new Event("resize")));
      await page.waitForTimeout(600);
      await page.keyboard.press("ArrowDown");
      await expect.poll(() => offCentre(page, FIRST)).toBeLessThan(0.02);
      await page.waitForTimeout(700);
      const at = await band(page, FIRST).evaluate((e) => {
        const box = (what: string) =>
          (e.querySelector(what) as Element).getBoundingClientRect();
        const bar = document.querySelector(".Header__Inner") as Element;
        const dock = document.querySelector(".ScrollHint") as Element;
        return {
          title: box("[data-band-title]").top,
          image: box("[data-band-frame]").height / innerHeight,
          text: box("[data-band-short]").bottom,
          bar: bar.getBoundingClientRect().bottom,
          dock: dock.getBoundingClientRect().top,
        };
      });
      expect(at.title).toBeGreaterThanOrEqual(at.bar + 8);
      expect(at.text).toBeLessThanOrEqual(at.dock);
      expect(at.image).toBeGreaterThan(0.38);
      await page.keyboard.press("ArrowUp");
      await expect
        .poll(() =>
          page.locator("[data-works-list]").evaluate((e) => e.scrollTop),
        )
        .toBe(0);
    }
  });

test("schermo basso: l'elenco scorre libero, o i progetti non si leggerebbero interi", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await start(page);
  await page.mouse.move(160, 128);
  await page.waitForTimeout(600);
  await page.mouse.wheel(0, 60);
  await expect
    .poll(() => page.locator("[data-works-list]").evaluate((e) => e.scrollTop))
    .toBe(60);
});

test("cambiando idea a metà apertura l'immagine torna indietro da dov'è, senza salti", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await page.waitForTimeout(450);
  // quanto è larga l'immagine, a ogni frame
  await page.evaluate((slug) => {
    const photo = document.querySelector<HTMLElement>(
      `[data-works-page="${slug}"] [data-page-frame] img`,
    );
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const w = photo?.getBoundingClientRect().width;
      if (w) seen.push(w);
      requestAnimationFrame(look);
    };
    look();
  }, FIRST);
  await page.goBack();
  await listed(page);
  const seen = await page.evaluate(
    () => (window as unknown as { seen: number[] }).seen,
  );
  expect(seen.length).toBeGreaterThan(5);
  // tornare indietro vuol dire solo rimpicciolire: prima balzava alla misura piena
  expect(Math.max(...seen)).toBeLessThan(seen[0] * 1.2);
  await expect(page).toHaveURL(/\?vai=portfolio$/);
  await band(page, FIRST).click();
  await opened(page, FIRST);
});

test("finiti i progetti si va a contatti, e l'indirizzo torna quello del sito", async ({
  page,
}) => {
  await start(page);
  await band(page, LAST).click();
  await opened(page, LAST);
  await expect(sheet(page, LAST).locator("[data-work]")).toHaveCount(0);
  await page.keyboard.press("End");
  await page.waitForTimeout(800);
  await page.keyboard.press("ArrowDown");
  await inside(page, "contatti");
  await expect(page).toHaveURL(/\?vai=portfolio$/);
});

test("Coming soon: nell'elenco senza descrizione, nella pagina la spiegazione", async ({
  page,
}) => {
  await start(page);
  const soon = band(page, "coming-soon");
  await expect(soon.locator(".WorkBand__Short")).toHaveCount(0);
  await soon.click();
  await opened(page, "coming-soon");
  await expect(
    sheet(page, "coming-soon").getByText("I progetti futuri arriveranno"),
  ).toBeVisible();
  await expect(
    sheet(page, "coming-soon").getByRole("link", { name: /^Apri il sito/ }),
  ).toHaveCount(0);
});

test("a progetto aperto ogni immagine si allarga come le altre", async ({
  page,
}) => {
  await start(page);
  const wide: number[] = [];
  for (const slug of [FIRST, "coming-soon"]) {
    await band(page, slug).click();
    await opened(page, slug);
    const box = await sheet(page, slug).locator("img").first().boundingBox();
    wide.push(Math.round(box?.width ?? 0));
    await page.goBack();
    await listed(page);
  }
  expect(wide[0]).toBeGreaterThan(1000);
  expect(wide[1]).toBe(wide[0]);
});

test("dentro un progetto si scorre liberi: niente aggancio all'inizio del testo @mobile", async ({
  page,
}) => {
  await start(page);
  for (const slug of [FIRST, "coming-soon"]) {
    await band(page, slug).click();
    await opened(page, slug);
    const el = sheet(page, slug);
    const text = await el.locator(".WorkPage__Text").boundingBox();
    if (!text) throw new Error("manca il testo");
    // poco prima e poco dopo l'inizio del testo: ci si resta
    for (const by of [-60, 60]) {
      const goal = await el.evaluate((e, top) => {
        e.scrollTop = Math.min(top, e.scrollHeight - e.clientHeight);
        return e.scrollTop;
      }, text.y + by);
      await page.waitForTimeout(500);
      expect(
        Math.abs((await el.evaluate((e) => e.scrollTop)) - goal),
      ).toBeLessThan(2);
    }
    await page.goBack();
    await listed(page);
  }
});

test("letta la scritta di Coming soon, un gesto solo porta a contatti", async ({
  page,
}) => {
  await start(page);
  await band(page, "coming-soon").click();
  await opened(page, "coming-soon");
  const el = sheet(page, "coming-soon");
  // l'ultima riga si legge, sotto c'è solo vuoto
  const left = await el.evaluate((e) => {
    const pad = Number.parseFloat(
      getComputedStyle(e.querySelector(".WorkPage__Text") as Element)
        .paddingBottom,
    );
    e.scrollTop = e.scrollHeight - e.clientHeight - pad + 10;
    return e.scrollHeight - e.clientHeight - e.scrollTop;
  });
  expect(left).toBeGreaterThan(40);
  await expect(el.getByText("I progetti futuri arriveranno")).toBeInViewport({
    ratio: 1,
  });
  await page.waitForTimeout(600);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 120);
  await inside(page, "contatti");
});

test("le voci della navbar si leggono anche sopra alle immagini scure @mobile", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  // senza le voci restano solo i pixel su cui stanno scritte
  const bar = await page.locator(".Header__Brand").boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  if (!bar) throw new Error("manca la navbar");
  await page.addStyleTag({
    content: ".Header__Inner > * { visibility: hidden }",
  });
  const lum = (r: number, g: number, b: number) => {
    const [x, y, z] = [r, g, b].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * x + 0.7152 * y + 0.0722 * z;
  };
  const ink = lum(0x1d, 0x17, 0x30);
  for (const part of [0, 0.15, 0.3, 0.45]) {
    await sheet(page, FIRST).evaluate((e, k) => {
      e.scrollTop = e.clientHeight * k;
    }, part);
    await page.waitForTimeout(300);
    const shot = await page.screenshot({
      clip: { x: 0, y: bar.y, width, height: bar.height },
    });
    const { data, info } = await sharp(shot)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let dark = 1;
    for (let i = 0; i < data.length; i += info.channels)
      dark = Math.min(dark, lum(data[i], data[i + 1], data[i + 2]));
    expect((dark + 0.05) / (ink + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

test("il bordino sta tra i progetti, non sopra al primo", async ({ page }) => {
  await start(page);
  const line = (slug: string) =>
    band(page, slug).evaluate((e) => getComputedStyle(e, "::before").display);
  expect(await line(FIRST)).toBe("none");
  expect(await line(LAST)).not.toBe("none");
});

test("sotto alla scritta spunta l'immagine del primo progetto, non tutta", async ({
  page,
}) => {
  await start(page);
  const frame = band(page, FIRST).locator("[data-band-frame]");
  await expect(frame).toBeInViewport();
  await expect(frame).not.toBeInViewport({ ratio: 0.5 });
});

test("in fondo all'elenco l'ultimo progetto si vede per intero, col suo titolo", async ({
  page,
}) => {
  for (const size of [
    { width: 1204, height: 1000 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await start(page);
    await scrollWorks(page, "end");
    const last = band(page, LAST);
    await expect(last).not.toHaveAttribute("data-texts", "off");
    // il foglio può essere ancora in salita: si misura da fermi
    await expect
      .poll(() =>
        page
          .locator("[data-works-list]")
          .evaluate((e) => Math.abs(e.getBoundingClientRect().top)),
      )
      .toBeLessThan(0.5);
    const { middle, bottom } = await last
      .locator("[data-band-frame]")
      .evaluate((e) => {
        const r = e.getBoundingClientRect();
        return {
          middle: (r.top + r.bottom) / 2 / innerHeight,
          bottom: r.bottom / innerHeight,
        };
      });
    expect(middle).toBeCloseTo(0.5, 2);
    expect(bottom).toBeLessThan(0.9);
  }
});

test("i testi di un progetto entrano con la loro animazione, e a metà si può aprire", async ({
  page,
}) => {
  await start(page);
  const first = band(page, FIRST);
  await expect(first).toHaveAttribute("data-texts", "off");
  await page
    .locator("[data-works-list]")
    .evaluate((e) =>
      e.scrollTo({ top: innerHeight * 0.55, behavior: "instant" }),
    );
  await expect(first).not.toHaveAttribute("data-texts", "off");
  // l'onda divide il titolo in lettere
  const pieces = () => first.locator("[data-band-line] div").count();
  expect(await pieces()).toBeGreaterThan(5);
  await first.click();
  await opened(page, FIRST);
  await page.goBack();
  await listed(page);
  // rientra a onda, poi torna un testo solo
  await expect.poll(pieces).toBe(0);
  await expect(first.locator("[data-band-title]")).toHaveText("Supernova UI");
  await expect(first.locator("[data-band-title]")).toBeVisible();
});

test("uscendo e ripensandoci a metà strada si torna ai progetti", async ({
  page,
}) => {
  await start(page);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await listOpen(page);
  await expect(band(page, FIRST)).toBeVisible();
  // dal menu, a progetti già aperti, si torna in cima; dallo studio si scende
  await scrollWorks(page, "end");
  await menu(page, "portfolio").click();
  await expect(
    page.getByRole("heading", { name: "Portfolio" }),
  ).toBeInViewport();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[data-works]")).not.toBeInViewport();
  await menu(page, "portfolio").click();
  await listOpen(page);
});

test("Fine e Inizio arrivano ai bordi del progetto", async ({ page }) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.keyboard.press("End");
  await expect
    .poll(() =>
      sheet(page, FIRST).evaluate(
        (e) => e.scrollHeight - e.clientHeight - e.scrollTop,
      ),
    )
    .toBeLessThan(2);
  await page.keyboard.press("Home");
  await expect
    .poll(() => sheet(page, FIRST).evaluate((e) => e.scrollTop))
    .toBe(0);
});

test("dal menu, a metà apertura: si cambia stanza e l'indirizzo torna a posto", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await page.waitForTimeout(300);
  await menu(page, "contatti").click();
  await inside(page, "contatti");
  await expect(page).toHaveURL(/\?vai=portfolio$/);
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await listOpen(page);
  await listed(page);
});

test("ricaricando dentro a un progetto, indietro riporta davvero al sito @browser", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Supernova UI",
  );
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\?vai=portfolio$/);
  // non basta l'indirizzo: deve cambiare anche la pagina
  await expect(page.locator("[data-works-list]")).toBeAttached();
  await expect(page).toHaveTitle(/^Meg Supernova/);
});

test("dal progetto il nome riporta alla hero, con indirizzo e titolo del sito", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.getByRole("link", { name: "Meg Supernova" }).click();
  await expect(page.locator(".Hero__Name")).toBeInViewport();
  await expect(page).toHaveURL(/\?vai=portfolio$/);
  await expect(page).toHaveTitle(/^Meg Supernova/);
  // e la volta dopo si riparte dall'elenco
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await listOpen(page);
  await listed(page);
});

/** Il contesto non torna più: dopo 5 s restano i testi */
async function loseWebGL(page: Page) {
  await page.evaluate(() =>
    (
      window as unknown as {
        pupo: { stage: { renderer: import("three").WebGLRenderer } };
      }
    ).pupo.stage.renderer.forceContextLoss(),
  );
  await expect(page.locator(".Pupo")).toHaveClass(/is-fallback/, {
    timeout: 10_000,
  });
}

test.describe("3D perso", () => {
  test.use({ allowProblems: true });
  test("con un progetto aperto: resta l'elenco e le fasce sono link", async ({
    page,
  }) => {
    await start(page);
    await band(page, FIRST).click();
    await opened(page, FIRST);
    await loseWebGL(page);
    await listed(page);
    await expect(page).toHaveURL(/\?vai=portfolio$/);
    await band(page, FIRST).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Supernova UI",
    );
  });

  test("3D perso dopo un progetto chiuso: avanti porta ancora al progetto", async ({
    page,
  }) => {
    await start(page);
    await band(page, FIRST).click();
    await opened(page, FIRST);
    await page.goBack();
    await listed(page);
    await loseWebGL(page);
    await page.goForward();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Supernova UI",
    );
  });
});

test("clic a raffica su due fasce: ne resta aperta una", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const all = document.querySelectorAll<HTMLElement>(
      "[data-works-list] [data-work]",
    );
    for (let i = 0; i < 6; i++) all[i % all.length].click();
  });
  await opened(page, FIRST);
  await expect(page.locator("[data-works-page]:not([hidden])")).toHaveCount(1);
});

test("progetto aperto e pagina sua: nessuna violazione @mobile", async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  await opened(page, FIRST);
  await page.waitForTimeout(600);
  await audit(page);
  await page.goto(`/portfolio/${LAST}/`);
  await audit(page);
});

for (const [width, height] of [
  [320, 256],
  [320, 568],
  [844, 390],
] as const)
  test(`${width}×${height}: elenco e progetto non escono di lato`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    const wide = (sel: string) =>
      page.locator(sel).evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(await wide("[data-works-list]")).toBeLessThanOrEqual(0);
    await band(page, LAST).press("Enter");
    await opened(page, LAST);
    expect(await wide(`[data-works-page="${LAST}"]`)).toBeLessThanOrEqual(0);
  });

test.describe("movimento ridotto", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("i testi dei progetti ci sono già", async ({ page }) => {
    await start(page);
    await expect(band(page, FIRST)).not.toHaveAttribute("data-texts", "off");
  });
  test("il progetto si apre subito, senza viaggio", async ({ page }) => {
    await start(page);
    await band(page, FIRST).press("Enter");
    await expect(sheet(page, FIRST)).toBeVisible({ timeout: 300 });
    await page.keyboard.press("Escape");
    await listed(page);
    await expect(band(page, FIRST)).toBeFocused();
  });
});

test.describe("senza WebGL", () => {
  test.use({ allowProblems: true });
  test.beforeEach(({ page }) => noWebGL(page));
  test("le fasce sono link alle pagine dei progetti", async ({ page }) => {
    await enter(page, "/?vai=studio");
    await band(page, FIRST).click();
    await expect(page).toHaveURL(new RegExp(`/portfolio/${FIRST}/$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Supernova UI",
    );
    await page.getByRole("link", { name: "Torna al portfolio" }).click();
    await expect(page).toHaveURL(/\?vai=portfolio$/);
  });

  for (const [width, height] of [
    [320, 256],
    [568, 320],
    [1440, 900],
  ] as const)
    test(`${width}×${height}: i testi di ciao! e contatti si leggono fino in fondo`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await enter(page, "/?vai=salotto");
      // il testo della stanza sta sopra a quelli di Meg, non sotto
      const room = await page
        .locator('[data-world-panel="ciao"]')
        .evaluate((e) => e.getBoundingClientRect().bottom);
      const about = await page
        .locator("#sotto-casa")
        .evaluate((e) => e.getBoundingClientRect().top);
      expect(about).toBeGreaterThanOrEqual(room);
      const scroll = page.locator("[data-world-scroll]");
      expect(
        await scroll.evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(0);
      await menu(page, "contatti").click();
      const last = page.locator(".World__Socials a").last();
      await last.focus();
      await expect(last).toBeInViewport({ ratio: 1 });
    });
});

test('sotto al titolo di Supernova UI c\'è "Role & Tech", che entra ed esce come le skill @mobile', async ({
  page,
}) => {
  await start(page);
  await band(page, FIRST).click();
  const list = sheet(page, FIRST).locator(".WorkPage__Tech");
  const rows = list.locator("[data-slides-row]");
  const alpha = () =>
    rows.last().evaluate((e) => Number(getComputedStyle(e).opacity));
  // le voci arrivano per ultime, dopo la linea
  await expect.poll(alpha).toBe(0);
  await opened(page, FIRST);
  await expect(
    list.getByRole("heading", { name: "Role & Tech" }),
  ).toBeVisible();
  await expect(rows).toHaveText([
    "Idea, creatività e sviluppo",
    "React & TypeScript",
    "GSAP & Lenis",
    "Three.js & MediaPipe",
    "SCSS & Vite",
  ]);
  await expect.poll(alpha).toBe(1);
  // sotto all'elenco il bottone del sito, dello stesso colore del pallino
  const open = sheet(page, FIRST).locator(".WorkPage__Open");
  await expect(open).toHaveCSS("opacity", "1");
  const color = (e: Element) => getComputedStyle(e).backgroundColor;
  expect(await open.locator(".Button__Disc").evaluate(color)).toBe(
    await list.locator("[data-slides-dot]").evaluate(color),
  );
  const above = await list.boundingBox();
  const below = await open.boundingBox();
  if (!above || !below) throw new Error("mancano elenco o bottone");
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height - 1);
  await page.waitForTimeout(1500);
  await audit(page);
  await page.goBack();
  // e sono le prime ad andarsene
  await expect.poll(alpha, { intervals: [30] }).toBeLessThan(0.3);
  await listed(page);
});
