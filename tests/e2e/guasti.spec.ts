import type { Page } from "@playwright/test";
import {
  built,
  enter,
  expect,
  inside,
  menu,
  noWebGL,
  test,
  world,
} from "./site";

/** Il sito deve restare usabile quando qualcosa non arriva o si rompe */
test.use({ allowProblems: true });

test("senza WebGL ci sono i testi delle stanze @mobile", async ({ page }) => {
  await noWebGL(page);
  await enter(page);
  for (const [label, name] of [
    ["portfolio", "Portfolio"],
    ["contatti", "Conosciamoci"],
    ["ciao!", "ciao!"],
  ]) {
    await menu(page, label).click();
    await expect(
      page.getByRole("heading", { level: 3, name, exact: true }),
    ).toBeAttached();
  }
  await page.getByRole("button", { name: "Torna sul prato" }).click();
  await expect(page.locator("[data-world-nav]")).toBeVisible();
});

test("se il mondo 3D non si scarica il menu apre i testi", async ({ page }) => {
  await page.route(/WorldDirector.*\.js/, (r) => r.abort());
  await enter(page);
  await page.waitForTimeout(1500);
  await menu(page, "contatti").click();
  await expect(page.locator('[data-world-panel="contatti"]')).toBeVisible();
  await expect(page.locator(".World__Mail")).toBeInViewport();
});

test("se le stanze non si costruiscono restano i testi", async ({ page }) => {
  // il prato c'è già: si rompe quello che viene dopo
  await page.addInitScript(() => {
    let made: { openPortals: () => Promise<void> };
    Object.defineProperty(window, "world", {
      get: () => made,
      set(world: typeof made) {
        made = world;
        const real = world.openPortals;
        world.openPortals = () => {
          CanvasRenderingContext2D.prototype.createRadialGradient = () => {
            throw new Error("prova: memoria finita");
          };
          return real();
        };
      },
    });
  });
  await enter(page, "/?vai=contatti");
  await page.waitForTimeout(3000);
  const failed = !(await world(page))?.ready;
  expect(failed, "le stanze dovevano rompersi").toBe(true);
  await menu(page, "contatti").click();
  await expect(page.locator(".World__Mail")).toBeInViewport();
});

test("se three.js non si scarica si entra lo stesso", async ({ page }) => {
  await page.route(/three\.core.*\.js/, (r) => r.abort());
  await enter(page);
  await menu(page, "portfolio").click();
  await expect(page.locator("[data-works]")).toBeVisible();
});

test("il contesto WebGL perso e ritrovato: il mondo riparte", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  await page.evaluate(async () => {
    const { renderer } = (
      window as unknown as {
        pupo: { stage: { renderer: import("three").WebGLRenderer } };
      }
    ).pupo.stage;
    renderer.forceContextLoss();
    await new Promise((r) => setTimeout(r, 500));
    renderer.forceContextRestore();
  });
  await page.waitForTimeout(1500);
  expect((await world(page))?.calls).toBeGreaterThan(0);
  await menu(page, "contatti").click();
  await inside(page, "contatti");
});

test("clic a raffica sul menu: si finisce nell'ultima scelta", async ({
  page,
}) => {
  await enter(page);
  for (const l of ["ciao!", "portfolio", "contatti", "ciao!", "portfolio"])
    await menu(page, l).click({ delay: 0 });
  await inside(page, "lavori");
});

test("girando a lungo tra le stanze la memoria video non cresce", async ({
  page,
}) => {
  test.slow();
  await enter(page, "/?vai=salotto");
  const tour = async () => {
    for (const [l, d] of [
      ["portfolio", "lavori"],
      ["contatti", "contatti"],
      ["ciao!", "ciao"],
    ] as const) {
      await menu(page, l).click();
      await inside(page, d);
    }
    const w = await world(page);
    return [w?.textures, w?.geometries, w?.programs];
  };
  await inside(page, "ciao");
  await tour();
  const before = await tour();
  for (let i = 0; i < 4; i++) await tour();
  expect(await tour()).toEqual(before);
});

test("ruotando lo schermo più volte non restano pezzi vecchi", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  const turn = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    await built(page);
    await page.waitForTimeout(2500);
    return (await world(page))?.geometries ?? 0;
  };
  await turn(500, 900);
  const first = await turn(1200, 800);
  await turn(500, 900);
  await turn(1200, 800);
  await turn(500, 900);
  expect(await turn(1200, 800)).toBeLessThanOrEqual(first);
});

test("girando il telefono mentre il mondo si costruisce si ottiene quello giusto", async ({
  page,
}) => {
  test.slow();
  // ogni pausa della costruzione dura di più: c'è il tempo di girarlo a metà lavoro
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((fn: () => void, ms?: number) =>
      real(fn, ms || 60)) as typeof setTimeout;
  });
  const wide = { width: 1200, height: 800 };
  const tall = { width: 500, height: 900 };
  /** la strada fino alla stanza è lunga diversa: dice quale disposizione è in scena */
  const arrive = async () => {
    await inside(page, "contatti");
    const w = await world(page);
    return { road: w?.s, geometries: w?.geometries ?? 0 };
  };
  /** Le geometrie si contano dal primo disegno: possono essere meno (prato mai visto), non di più */
  const sameAs = (
    now: Awaited<ReturnType<typeof arrive>>,
    straight: typeof now,
  ) => {
    expect(now.road).toBe(straight.road);
    expect(now.geometries).toBeLessThanOrEqual(straight.geometries);
  };
  /** sul prato e poi di nuovo nella stanza */
  const backAndForth = async () => {
    await page.keyboard.press("Escape");
    await expect
      .poll(async () => (await world(page))?.mode, { timeout: 20_000 })
      .toBe("meadow");
    await page.waitForTimeout(3000); // il mondo nuovo si prepara da parte
    await menu(page, "contatti").click();
    return arrive();
  };
  const link = "/?vai=contatti";
  await page.setViewportSize(wide);
  await enter(page, link);
  const onWide = await arrive();
  await page.setViewportSize(tall);
  await enter(page, link);
  const onTall = await arrive();
  expect(onTall.road).not.toBe(onWide.road);
  const returned = await backAndForth();

  // durante il prato
  await page.setViewportSize(wide);
  await page.goto(link);
  await page.waitForFunction(() => "world" in window);
  expect(await page.evaluate(() => document.documentElement.className)).toMatch(
    /is-growing/,
  );
  await page.setViewportSize(tall);
  await page.getByRole("button", { name: "Entra senza audio" }).click();
  sameAs(await arrive(), onTall);

  // durante portali e stanze: se fa in tempo a entrare, la disposizione cambia al ritorno sul prato
  await page.setViewportSize(wide);
  await page.goto(link);
  await expect.poll(async () => (await world(page))?.geometries).toBeDefined();
  await page.waitForTimeout(700);
  expect((await world(page))?.ready).toBe(false);
  await page.setViewportSize(tall);
  await page.getByRole("button", { name: "Entra senza audio" }).click();
  await inside(page, "contatti");
  sameAs(await backAndForth(), returned);
});

test("audio acceso e spento in fretta resta spento", async ({ page }) => {
  // il contesto audio ci mette un attimo a ripartire
  await page.addInitScript(() => {
    const real = AudioContext.prototype.resume;
    const all: AudioContext[] = [];
    (window as unknown as { audio: AudioContext[] }).audio = all;
    const make = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function (this: AudioContext) {
      if (!all.includes(this)) all.push(this);
      const g = make.call(this);
      (this as unknown as { master?: GainNode }).master ??= g;
      return g;
    };
    AudioContext.prototype.resume = function () {
      return new Promise((r) => setTimeout(() => r(real.call(this)), 400));
    };
  });
  await enter(page);
  const sound = page.locator(".SoundToggle");
  await sound.click();
  await page.waitForTimeout(200);
  await sound.click(); // spento
  await page.waitForTimeout(1200);
  // riacceso (resume() lento) e spento prima che finisca: un clic di Playwright aspetta che il
  // bottone sia fermo, e arriverebbe tardi
  await sound.evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await page.waitForTimeout(1500);
  const volume = await page.evaluate(() =>
    (
      window as unknown as { audio: (AudioContext & { master: GainNode })[] }
    ).audio.map((a) => a.master.gain.value),
  );
  expect(volume.length, "nessun contesto audio da controllare").toBeGreaterThan(
    0,
  );
  expect(Math.max(...volume)).toBeLessThan(0.01);
});

/** Le attese di sicurezza (15 s) passano in 3: il resto del tempo scorre normale */
const shortLimit = (page: Page) =>
  page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((fn: () => void, ms?: number) =>
      real(fn, ms === 15_000 ? 3000 : ms)) as typeof setTimeout;
  });
/** Un file che resta appeso: né errore né risposta, finché non lo si lascia andare */
async function hang(page: Page, url: RegExp) {
  let release = () => {};
  const free = new Promise<void>((r) => {
    release = r;
  });
  await page.route(url, async (r) => {
    await free;
    await r.continue().catch(() => {}); // la pagina può essersi già chiusa
  });
  return release;
}
const contacts = (page: Page) =>
  page.locator('[data-world-panel="contatti"].World__Panel--Contact');

test("un link a una stanza senza WebGL apre il testo dopo l'ingresso", async ({
  page,
}) => {
  await noWebGL(page);
  await page.goto("/?vai=contatti");
  const go = page.getByRole("button", { name: "Entra senza audio" });
  await expect(go).toBeVisible();
  await expect(contacts(page)).toBeHidden();
  await go.click();
  await expect(contacts(page)).toBeVisible();
  await expect(page.locator(".World__Mail")).toBeInViewport();
  await expect(menu(page, "contatti")).toHaveAttribute(
    "aria-current",
    "location",
  );
});

test("un link a una stanza, se il mondo non si scarica, apre il testo", async ({
  page,
}) => {
  await page.route(/WorldDirector.*\.js/, (r) => r.abort());
  await enter(page, "/?vai=contatti");
  await expect(contacts(page)).toBeVisible();
  await expect(page.locator(".World__Mail")).toBeInViewport();
});

test("un errore a stanze costruite lascia il menu funzionante", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  // si rompe il primo passaggio verso una stanza, col mondo già pronto
  await page.evaluate(() => {
    const { world } = window as unknown as {
      world: { goStraight: () => void };
    };
    world.goStraight = () => {
      throw new Error("prova: passaggio rotto");
    };
  });
  await menu(page, "contatti").click();
  await expect(contacts(page)).toBeVisible({ timeout: 20_000 });
  await menu(page, "portfolio").click();
  await expect(page.locator("[data-works]")).toBeVisible();
  await expect(contacts(page)).toBeHidden();
});

test("il mondo resta appeso: dopo il limite ci sono i testi, e se arriva tardi si scarta", async ({
  page,
}) => {
  await shortLimit(page);
  const release = await hang(page, /WorldDirector.*\.js/);
  await enter(page);
  await menu(page, "contatti").click();
  await expect(contacts(page)).toBeVisible();
  const late = page.waitForResponse(/WorldDirector.*\.js/);
  release();
  await (await late).finished();
  await page.waitForTimeout(1500);
  expect(await world(page)).toBeUndefined();
  await menu(page, "portfolio").click();
  await expect(page.locator("[data-works]")).toBeVisible();
});

for (const [name, url] of [
  ["il pupo 3D", /Pupo\.scene.*\.js/],
  ["three.js", /three\.core.*\.js/],
] as const)
  test(`${name} resta appeso: si passa al disegno e ai testi`, async ({
    page,
  }) => {
    await shortLimit(page);
    const release = await hang(page, url);
    await enter(page, "/?vai=contatti");
    await expect(contacts(page)).toBeVisible();
    release();
    await page.waitForTimeout(1500);
    await expect(page.locator(".Pupo")).toHaveClass(/is-fallback/);
    expect(await page.evaluate(() => "pupo" in window)).toBe(false);
    expect(await world(page)).toBeUndefined();
  });

test("se il mondo è solo lento a costruirsi non si rinuncia", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((fn: () => void, ms?: number) =>
      real(fn, ms === 15_000 ? 3000 : ms || 1200)) as typeof setTimeout;
  });
  await enter(page, "/?vai=contatti");
  await page.waitForTimeout(3500);
  expect((await world(page))?.ready, "la prova vuole un mondo lento").toBe(
    false,
  );
  await inside(page, "contatti");
});

test("una scelta fatta mentre si torna alla hero viene servita", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  await page.getByRole("link", { name: "Meg Supernova" }).click();
  await menu(page, "portfolio").click();
  await menu(page, "contatti").click();
  await inside(page, "contatti");
});

test("il nome cliccato di nuovo annulla la scelta: si resta nella hero", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
  const brand = page.getByRole("link", { name: "Meg Supernova" });
  await brand.click();
  await menu(page, "portfolio").click();
  await brand.click();
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator("[data-world-link][aria-current]")).toHaveCount(0);
});

test.describe("col disegno fermo", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("tornati alla hero il menu risponde ancora", async ({ page }) => {
    await enter(page);
    await built(page);
    await page.waitForTimeout(3000); // il disegno si ferma da solo
    // clic senza mouse: passando sui link il pupo li guarda, e il disegno riparte
    await page
      .locator(".Header__Brand")
      .evaluate((b: HTMLElement) => b.click());
    await page.waitForTimeout(3500);
    await menu(page, "portfolio").evaluate((b: HTMLElement) => b.click());
    await inside(page, "lavori");
  });
});

test("il contesto WebGL perso per sempre: restano il disegno e i testi", async ({
  page,
}) => {
  await enter(page, "/?vai=salotto");
  await inside(page, "ciao");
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
  // si resta dove si era, coi testi al posto della stanza
  await expect(page.locator('[data-world-panel="ciao"]')).toBeVisible();
  await expect(page.getByText("Ciao splendore!").first()).toBeVisible();
  expect(
    await page.locator("[data-world-under]").evaluate((u: HTMLElement) => {
      return u.inert;
    }),
  ).toBe(false);
  await menu(page, "contatti").click();
  await expect(page.locator(".World__Mail")).toBeInViewport();
  // le porte tornano pillole normali, in fila sotto alla navbar
  await page.getByRole("button", { name: "Torna sul prato" }).click();
  for (const door of await page.locator("[data-world-go]").all()) {
    await expect(door).toBeVisible();
    expect(await door.getAttribute("style")).toBeFalsy();
  }
});

/** Senza muovere il mouse: chi guarda non deve toccare nulla perché la scena torni */
const loseAndRestore = (page: Page) =>
  page.evaluate(async () => {
    const { renderer } = (
      window as unknown as {
        pupo: { stage: { renderer: import("three").WebGLRenderer } };
      }
    ).pupo.stage;
    renderer.forceContextLoss();
    await new Promise((r) => setTimeout(r, 500));
    renderer.forceContextRestore();
  });
/** Quanto sono diverse due schermate nel quadretto che è cambiato di più, da 0 a 1 */
const difference = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async (shots) => {
      const [one, two] = await Promise.all(
        shots.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes]));
          const g = new OffscreenCanvas(image.width, image.height).getContext(
            "2d",
          );
          g?.drawImage(image, 0, 0);
          return g?.getImageData(0, 0, image.width, image.height).data ?? [];
        }),
      );
      const SIDE = 40;
      const width = window.innerWidth;
      const sums = new Map<number, number>();
      for (let i = 0; i < one.length; i++) {
        const x = Math.floor(((i >> 2) % width) / SIDE);
        const y = Math.floor((i >> 2) / width / SIDE);
        const box = y * 1000 + x;
        sums.set(box, (sums.get(box) ?? 0) + Math.abs(one[i] - two[i]));
      }
      return Math.max(...sums.values()) / (SIDE * SIDE * 4) / 255;
    },
    [a, b].map((shot) => shot.toString("base64")),
  );

// col movimento ridotto le schermate si possono confrontare: non si muove nulla da solo
test.describe("il contesto WebGL perso e ritrovato, a scena ferma", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  for (const [place, path, room] of [
    ["nella hero", "/", null],
    ["in ciao!", "/?vai=salotto", "ciao"],
    ["nello studio", "/?vai=studio", "lavori"],
  ] as const) {
    test(`${place}: il pelo e le luci tornano com'erano`, async ({ page }) => {
      await enter(page, path);
      await built(page);
      if (room) await inside(page, room);
      const redraw = async () => {
        await page.evaluate(() => window.dispatchEvent(new Event("resize")));
        await page.waitForTimeout(3000); // il disegno si è fermato
        return page.screenshot();
      };
      // il pupo sta ancora girando lo sguardo dal bottone appena premuto, e a scena ferma
      // avanza solo quando si ridisegna: si parte da due schermate uguali
      let before = await redraw();
      await expect
        .poll(
          async () => {
            const last = before;
            before = await redraw();
            return difference(page, last, before);
          },
          { timeout: 30_000 },
        )
        .toBeLessThan(0.002);
      await loseAndRestore(page);
      const after = await redraw();
      expect(await difference(page, before, after)).toBeLessThan(0.01);
    });
    test(`${place}: la scena torna senza toccare nulla`, async ({ page }) => {
      await enter(page, path);
      await built(page);
      if (room) await inside(page, room);
      await page.waitForTimeout(3500);
      const drawn = () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                pupo: { stage: { renderer: import("three").WebGLRenderer } };
              }
            ).pupo.stage.renderer.info.memory.geometries,
        );
      await loseAndRestore(page);
      // le geometrie si ricaricano sulla scheda solo disegnando
      await expect.poll(drawn).toBeGreaterThan(0);
    });
  }
});

test("una scelta appena fatta non viene superata da quella prima", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  await page.evaluate(() => {
    const choose = (d: string) =>
      document
        .querySelector<HTMLElement>(`.Header [data-world-link="${d}"]`)
        ?.click();
    // il velo ha appena lasciato il posto alla prima stanza, la seconda scelta è ancora in coda
    window.addEventListener("world:place", function once(e) {
      if ((e as CustomEvent).detail !== "contatti") return;
      window.removeEventListener("world:place", once);
      queueMicrotask(() => choose("lavori"));
    });
    choose("contatti");
    choose("ciao");
  });
  await inside(page, "lavori");
  await page.waitForTimeout(1500);
  await inside(page, "lavori");
});

/** Il menu porta a testi che si leggono, e la pagina scorre */
async function readable(page: Page) {
  await page.mouse.move(400, 400);
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 200);
      return page.evaluate(() => window.scrollY);
    })
    .toBeGreaterThan(0);
  await page.waitForTimeout(1300); // finita l'inerzia di Lenis, che altrimenti ha l'ultima parola
  const choose = (label: string) =>
    page.getByRole("navigation").getByText(label).click();
  await choose("contatti");
  await expect(page.locator(".World__Mail")).toBeInViewport();
  await choose("portfolio");
  await expect(
    page.getByRole("heading", { name: "Portfolio", exact: true }),
  ).toBeInViewport();
  await choose("ciao!");
  await expect(page.locator("#sotto-casa")).toBeInViewport();
  await choose("contatti");
  await expect(page.locator(".World__Mail")).toBeInViewport();
}

for (const file of [
  "Preloader.astro",
  "World.astro",
  "Pupo.astro",
  "loading",
  "lenis",
  "sound",
])
  test(`lo script di partenza ${file} non si scarica: si scorre e il menu porta ai testi`, async ({
    page,
  }) => {
    await page.route(
      (url) => url.pathname.includes(`/_astro/${file}`),
      (r) => r.abort(),
    );
    await page.goto("/");
    const go = page.getByRole("button", { name: "Entra senza audio" });
    const free = page.locator("html:not(.is-preloading)");
    await expect(go.or(free).first()).toBeVisible();
    if (await go.isVisible()) await go.click();
    await expect(free).toBeAttached();
    await page.waitForTimeout(1500); // il preloader si è aperto
    if (file === "Preloader.astro") {
      // il resto c'è tutto: il menu porta alle stanze vere. Via software costruirle prende minuti,
      // e il clic fatto prima resta in attesa: lì si parte a mondo pronto
      if (process.env.E2E_SOFTWARE) await built(page);
      await menu(page, "contatti").click();
      await inside(page, "contatti");
      await menu(page, "portfolio").click();
      await inside(page, "lavori");
    } else await readable(page);
  });

test.describe("senza JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("il menu porta ai testi", async ({ page }) => {
    await page.goto("/");
    for (const [label, what] of [
      ["contatti", ".World__Mail"],
      ["portfolio", ".Works__Title"],
      ["ciao!", "#sotto-casa"],
    ]) {
      await page.getByRole("navigation").getByText(label).click();
      await expect(page.locator(what)).toBeInViewport();
    }
    // senza script non farebbero niente
    for (const idle of [".ScrollHint", ".MotionToggle", ".SoundToggle"])
      await expect(page.locator(idle)).toBeHidden();
  });
});

test("senza scheda grafica il 3D non parte: il sito resta quello leggero, e i contatti si leggono interi @mobile", async ({
  page,
}) => {
  // il 3D ci sarebbe, ma a disegnarlo è il processore
  await page.addInitScript(() => {
    Object.assign(window, { OffscreenCanvas: undefined });
    const ask = WebGL2RenderingContext.prototype.getParameter;
    const RENDERER = 0x1f01;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === RENDERER ? "Google SwiftShader" : ask.call(this, name);
    };
  });
  const files: string[] = [];
  page.on("request", (r) => files.push(r.url()));
  await enter(page);
  await expect(page.locator(".Pupo")).toHaveClass(/is-fallback/);
  expect(
    files.filter((f) => /three|WorldDirector|Pupo\.scene/.test(f)),
  ).toEqual([]);
  await menu(page, "contatti").click();
  const title = page.getByRole("heading", { name: "Conosciamoci" });
  await expect(title).toBeVisible();
  expect(
    await title.evaluate((e) => {
      const text = document.createRange();
      text.selectNodeContents(e);
      const panel = e.closest("[data-world-panel]") as HTMLElement;
      return (
        panel.getBoundingClientRect().right - text.getBoundingClientRect().right
      );
    }),
  ).toBeGreaterThan(8);
});
