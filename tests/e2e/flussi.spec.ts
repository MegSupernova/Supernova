import type { Locator } from "@playwright/test";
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
  toStudio,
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
  for (const [label, room, title] of [
    ["ciao!", "ciao", "Ciao splendore!"],
    ["portfolio", "lavori", "Portfolio"],
    ["contatti", "contatti", "Conosciamoci"],
  ] as const) {
    await menu(page, label).click();
    await inside(page, room);
    await expect(menu(page, label)).toHaveAttribute("aria-current", "location");
    // dritto a quello che si legge: il testo di Meg e i progetti, non la stanza
    await expect(page.getByRole("heading", { name: title })).toBeInViewport();
    // e chi usa la tastiera riparte da lì
    await expect(page.getByRole("heading", { name: title })).toBeFocused();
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
  await enter(page, "/?vai=salotto");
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
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  const books = page.getByRole("button", { name: /^Libri/ });
  await books.focus();
  await page.keyboard.press("Enter");
  const card = page.getByRole("dialog", { name: "Top Ten" });
  await expect(card).toBeVisible();
  // il focus è sulla modale, non già sulla X: ci arriva il primo TAB, e lì il bordo si vede
  await expect(card).toBeFocused();
  await expect(card).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  const close = card.getByRole("button", { name: "Chiudi" });
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-style", "solid");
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

test("in basso tutto poggia sulla stessa linea @mobile", async ({ page }) => {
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
  // la pausa è grande come l'audio e non tocca le frecce
  const box = (sel: string) =>
    page.locator(sel).evaluate((e) => {
      const { left, right, width, height } = e.getBoundingClientRect();
      return { left, right, width, height };
    });
  expect((await box(".Header__Motion")).right).toBeLessThan(
    (await box(".World__Keys")).left,
  );
  const icon = await box(".Header__Motion .Toggle__Icon");
  const sound = await box(".Header__Sound .Toggle__Icon");
  expect([icon.width, icon.height]).toEqual([sound.width, sound.height]);
  // al centro c'è "scroll down", con le frecce subito sopra
  expect(Math.abs((await bottom(".ScrollHint")) - motion)).toBeLessThan(3);
  expect(await bottom(".World__Keys")).toBeGreaterThan(
    (await bottom(".ScrollHint")) + 32,
  );
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
  // dal testo alla stanza, senza il focus su "vai avanti"
  await page.keyboard.press("ArrowUp");
  await page
    .locator("[data-world-continue]")
    .first()
    .evaluate((e: HTMLElement) => e.blur());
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
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  for (const thing of ["libri", "quadro"])
    await expect(
      page.locator(`[data-thing="${thing}"] .World__Enter`),
    ).toHaveCSS("opacity", "1");
});

/** Dove si trova un oggetto della stanza, quando l'inquadratura si è fermata */
async function settled(thing: Locator) {
  // finché si apre, il preloader sta davanti e prende lui il mouse
  await expect(thing.page().locator("[data-preloader]")).toBeHidden();
  let box = { x: -1, y: -1, width: 0, height: 0 };
  await expect
    .poll(
      async () => {
        const now = await thing.boundingBox();
        const same = now?.x === box.x && now?.y === box.y;
        if (now) box = now;
        return same;
      },
      { intervals: [300] },
    )
    .toBe(true);
  return box;
}

test("la macchina fotografica per ora non porta da nessuna parte", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  await expect(page.getByRole("button", { name: /^Libri/ })).toBeVisible();
  await expect(page.locator('[data-thing="macchina"]')).toHaveCount(0);
});

test("nello studio la lampada si accende passandoci sopra e dalla tastiera", async ({
  page,
}) => {
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  const lamp = page.getByRole("button", { name: /^Lampada/ });
  await expect(lamp).toHaveAttribute("aria-pressed", "false");
  const box = await settled(lamp);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(box.x - 60, box.y + box.height / 2);
  await expect(lamp).toHaveAttribute("aria-pressed", "false");
  await lamp.press("Enter");
  await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await lamp.press("Enter");
  await expect(lamp).toHaveAttribute("aria-pressed", "false");
});

test("il pinguino si abbassa sotto alla mano e poi torna su", async ({
  page,
}) => {
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  const pet = page.getByRole("button", { name: /^Pinguino/ });
  const box = await settled(pet);
  // sopra alla testa: abbassato, lì si vede il muro
  const clip = {
    x: box.x + box.width * 0.3,
    y: box.y,
    width: box.width * 0.4,
    height: box.height * 0.3,
  };
  const dark = async () => {
    const png = (await page.screenshot({ clip })).toString("base64");
    return page.evaluate(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext("2d");
      if (!g) return 0;
      g.drawImage(img, 0, 0);
      const { data: px } = g.getImageData(0, 0, img.width, img.height);
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] < 110) n++;
      return n / (px.length / 4);
    }, png);
  };
  await page.mouse.move(box.x - 200, box.y - 100);
  await expect.poll(dark).toBeGreaterThan(0.08);
  await page.waitForTimeout(400);
  const up = await dark();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
  await expect.poll(dark).toBeLessThan(up * 0.75);
  await page.mouse.move(box.x - 200, box.y - 100);
  await expect.poll(dark).toBeGreaterThan(up * 0.9);
});

test("la sedia dello studio fa un giro col pupo sopra e si riferma dov'era @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  const spun = async () => (await world(page))?.spun ?? 0;
  const chair = page.getByRole("button", { name: /^Sedia/ });
  const box = await settled(chair);
  expect(await spun()).toBe(0);
  // sul bordo della seduta: in mezzo c'è il pupo
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.8);
  await expect.poll(spun).toBeGreaterThan(3);
  await expect.poll(spun, { timeout: 8000 }).toBe(0);
  await chair.press("Enter");
  await expect.poll(spun).toBeGreaterThan(1);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await world(page))?.dest).toBeNull();
});

test("motion off: la sedia non gira", async ({ page }) => {
  await enter(page, "/?vai=studio");
  await inside(page, "lavori");
  await expect(page.getByRole("button", { name: /^Sedia/ })).toBeVisible();
  await page.getByRole("button", { name: "Motion" }).click();
  await expect(page.getByRole("button", { name: /^Sedia/ })).toBeHidden();
});

test("nello studio il computer porta ai progetti; in ciao! non c'è più @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  const computer = page.getByRole("button", { name: /^Computer/ });
  await expect(page.getByRole("button", { name: /^Libri/ })).toBeVisible();
  await expect(computer).toBeHidden();
  await toStudio(page);
  await expect(page.getByRole("button", { name: /^Libri/ })).toBeHidden();
  await computer.press("Enter");
  await listOpen(page);
  await expect(page.getByRole("heading", { name: "Portfolio" })).toBeFocused();
  // risalendo, il focus torna in un punto che c'è ancora
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[data-world-continue]")).toBeFocused();
});

test("un'àncora scritta nell'indirizzo porta alla stanza, senza spostare la pagina", async ({
  page,
}) => {
  await enter(page, "/?vai=contatti");
  await inside(page, "contatti");
  const top = await page.evaluate(() => scrollY);
  await page.evaluate(() => {
    location.hash = "ciao";
  });
  await inside(page, "ciao");
  expect(await page.evaluate(() => scrollY)).toBe(top);
  await expect(page).toHaveURL(/\/$/);
  // una che non è una stanza non sposta niente
  await page.evaluate(() => {
    location.hash = "mondo";
  });
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => scrollY)).toBe(top);
});

test("in verticale la lampada dello studio non finisce dietro al menu", async ({
  page,
}) => {
  for (const [width, height] of [
    [768, 1024],
    [390, 664],
  ]) {
    await page.setViewportSize({ width, height });
    await enter(page, "/?vai=studio");
    await inside(page, "lavori");
    const lamp = await settled(page.getByRole("button", { name: /^Lampada/ }));
    const bar = await page.locator(".Header__Brand").first().boundingBox();
    expect(lamp.y + lamp.height / 2).toBeGreaterThan(
      (bar?.y ?? 999) + (bar?.height ?? 0),
    );
  }
});

test("la musica è la stessa ovunque: entrando in ciao! non si ferma", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.addEventListener("sound:playing", (e) => {
      document.documentElement.dataset.musica = String(
        (e as CustomEvent<{ playing: boolean }>).detail.playing,
      );
    });
  });
  await page.goto("/?vai=contatti");
  await page.getByRole("button", { name: "Entra con l'audio" }).click();
  await inside(page, "contatti");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-musica", "true");
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
  await page.waitForTimeout(500);
  await expect(html).toHaveAttribute("data-musica", "true");
});

test("privacy e cookie policy stanno in fondo ai contatti @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=contatti");
  await inside(page, "contatti");
  await page.waitForTimeout(1500);
  const legal = page.locator(".World__Contacts > :last-child");
  await legal.scrollIntoViewIfNeeded();
  await expect(legal).toHaveText(/Privacy Policy\s*Cookie Policy/);
  await expect(legal).toBeInViewport({ ratio: 1 });
  const link = legal.getByRole("link", { name: "Privacy Policy" });
  await link.focus();
  await page.keyboard.press("Enter");
  // la finestra è di iubenda: sotto le stanze stanno ferme, Esc chiude lei e basta
  const box = page.getByRole("dialog", { name: "Privacy Policy" });
  await expect(box.getByRole("button", { name: "Chiudi" })).toBeFocused();
  await page.mouse.move(5, 5);
  await page.mouse.wheel(0, 400);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(800);
  await inside(page, "contatti");
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(link).toBeFocused();
  await inside(page, "contatti");
});

test("il mare si sente già dalla hero", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("sound:playing", (e) => {
      document.documentElement.dataset.musica = String(
        (e as CustomEvent<{ playing: boolean }>).detail.playing,
      );
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Entra con l'audio" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-musica", "true");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("dal telefono la scritta del motion esce al tocco e poi se ne va @mobile", async ({
  page,
}) => {
  await enter(page);
  const button = page.locator(".MotionToggle");
  const label = button.locator(".Toggle__Label");
  await button.click();
  await page.mouse.move(200, 200);
  await expect(label).toHaveCSS("opacity", "1");
  await expect(label).toContainText(/off/i);
  await button.evaluate((e: HTMLElement) => e.blur());
  await expect(label).toHaveCSS("opacity", "0", { timeout: 6000 });
});

test("sul prato la porta dei contatti risponde anche dove il ponte le sta dietro @mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 659 });
  await enter(page);
  await toMeadow(page);
  const doorAt = (x: number, y: number) =>
    page.evaluate(
      ([clientX, clientY]) => {
        document.querySelector(".World__Layer canvas")?.dispatchEvent(
          new PointerEvent("pointermove", {
            clientX,
            clientY,
            pointerType: "mouse",
            bubbles: true,
          }),
        );
        return document.querySelector<HTMLElement>(".World__Door.is-selected")
          ?.dataset.worldGo;
      },
      [x, y],
    );
  // l'angolo in alto a sinistra della porta: dietro c'è la sagoma del ponte
  expect(await doorAt(275, 310)).toBe("contatti");
  expect(await doorAt(196, 290)).toBe("lavori");
  expect(await doorAt(60, 330)).toBe("ciao");
});

test("col telefono che allunga lo schermo i pannelli lo coprono tutto @mobile", async ({
  page,
}) => {
  await enter(page, "/?vai=portfolio");
  await listOpen(page);
  // il browser nasconde le barre: lo schermo cresce
  const size = page.viewportSize();
  if (!size) throw new Error("manca lo schermo");
  const height = size.height + 80;
  await page.setViewportSize({ width: size.width, height });
  await expect
    .poll(async () => {
      const box = await page.locator("[data-works]").boundingBox();
      return box && [Math.round(box.y), Math.round(box.height)];
    })
    .toEqual([0, height]);
});

test("arrivando dall'alto il pupo è già seduto", async ({ page }) => {
  await enter(page, "/?vai=contatti");
  await inside(page, "contatti");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".is-sliding")).toHaveCount(1);
  await page.waitForTimeout(100);
  const now = await world(page);
  expect([now?.dest, now?.mode]).toEqual(["ciao", "inside"]);
});

test("la linea del preloader non si ferma e non torna indietro @mobile", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const seen: [number, number][] = [];
    Object.assign(window, { seen });
    const look = () => {
      const line = document.querySelector<HTMLElement>("[data-preloader-line]");
      const digits = document.querySelector("[data-preloader-digits]");
      if (line && digits && !line.closest(".is-leaving"))
        seen.push([
          line.getBoundingClientRect().width / line.offsetWidth,
          -new DOMMatrix(getComputedStyle(digits).transform).f /
            Number.parseFloat(getComputedStyle(digits).fontSize),
        ]);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Entra senza audio" }),
  ).toBeVisible({ timeout: 60_000 });
  const seen = await page.evaluate(
    () => (window as unknown as { seen: [number, number][] }).seen,
  );
  expect(seen.length).toBeGreaterThan(10);
  for (const [i, [line, count]] of seen.entries()) {
    if (i) expect(line).toBeGreaterThanOrEqual(seen[i - 1][0] - 0.001);
    // il numero dice quello che si vede
    expect(Math.abs(line * 100 - count)).toBeLessThan(1.6);
  }
  expect(seen.at(-1)?.[1]).toBeCloseTo(100, 0);
});

test("contatti: il titolo sta tutto nello schermo", async ({ page }) => {
  await enter(page, "/?vai=contatti");
  await inside(page, "contatti");
  for (const [width, height] of [
    [1280, 760],
    [1100, 700],
    [844, 390],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const right = await page.locator("#contatti h3").evaluate((e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      return range.getBoundingClientRect().right;
    });
    expect(right, `${width}×${height}`).toBeLessThanOrEqual(width);
  }
});

test('"indietro" ripercorre le stanze, poi la hero, e solo dopo esce dal sito @browser @mobile', async ({
  page,
}) => {
  await page.goto("/404.html");
  await enter(page);
  await built(page);
  const under = page.getByRole("heading", { name: "Ciao splendore!" });
  const works = page.getByRole("heading", { name: "Portfolio" });
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  // cambiare stanza da dentro a un progetto non lascia voci doppie
  await page.locator('[data-works-list] [data-work="supernova-ui"]').focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/portfolio\/supernova-ui/);
  await page.waitForTimeout(1500);
  await menu(page, "contatti").click();
  await inside(page, "contatti");

  await page.goBack();
  await inside(page, "lavori");
  await expect(works).toBeInViewport();
  await page.goBack();
  await inside(page, "ciao");
  await expect(under).toBeInViewport();
  await page.goForward();
  await inside(page, "lavori");
  await page.goBack();
  await inside(page, "ciao");
  await page.goBack();
  await expect(page.locator("html")).not.toHaveClass(/is-past-hero|is-wiping/);
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "1");
  await page.goBack();
  await expect(page).toHaveURL(/404/);
});

test('"indietro" da una porta riporta sul prato, e due colpi insieme non si perdono', async ({
  page,
}) => {
  await enter(page);
  await toMeadow(page);
  await page.locator('[data-world-go="contatti"]').press("Enter");
  await inside(page, "contatti");
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await page.evaluate(async () => {
    history.back();
    await new Promise((r) => setTimeout(r, 300));
    history.back();
  });
  await inside(page, "contatti");
  await page.goBack();
  await expect
    .poll(async () => (await world(page))?.mode, { timeout: 20_000 })
    .toBe("meadow");
  await expect(page.locator("html")).toHaveClass(/is-past-hero/);
});

test('da un\'altra pagina a una stanza: "indietro" riporta a quella pagina', async ({
  page,
}) => {
  await page.goto("/404.html");
  await enter(page, "/?vai=ciao");
  await inside(page, "ciao");
  await expect(
    page.getByRole("heading", { name: "Ciao splendore!" }),
  ).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL(/404/);
});
