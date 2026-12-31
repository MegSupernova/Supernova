import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test as base, expect, type Page } from "@playwright/test";

export type Room = "ciao" | "lavori" | "contatti";
interface WorldState {
  ready: boolean;
  intro: number;
  mode: string;
  /** strada fatta, dal centro del prato */
  s: number;
  spun: number;
  dest: Room | null;
  inRoom: number;
  textures: number;
  geometries: number;
  programs: number;
  calls: number;
  triangles: number;
}

const IUBENDA = `document.addEventListener("click", (e) => {
  const link = e.target.closest(".iubenda-embed");
  if (!link) return;
  e.preventDefault();
  const box = document.createElement("div");
  box.id = "iubenda-pp";
  box.style.cssText = "position:fixed;inset:5vh 0;z-index:10000";
  const close = document.createElement("button");
  close.ariaLabel = "Close";
  close.onclick = () => box.remove();
  const frame = document.createElement("iframe");
  frame.src = link.href;
  box.append(close, frame);
  document.body.append(box);
  close.focus();
});`;

/** Ogni prova controlla anche la console: un errore non previsto la fa fallire */
export const test = base.extend<{
  problems: string[];
  allowProblems: boolean;
  slow3D: boolean;
  iubenda: boolean;
}>({
  // lo script vero sta in rete: qui uno che apre la finestra allo stesso modo
  iubenda: [
    async ({ context }, use) => {
      await context.route(/iubenda\.com/, (r) =>
        r.fulfill(
          r.request().url().endsWith("iubenda.js")
            ? { contentType: "text/javascript", body: IUBENDA }
            : { contentType: "text/html", body: "<p>Testo della policy</p>" },
        ),
      );
      await use(true);
    },
    { auto: true },
  ],
  // dove non c'è scheda grafica (CI) il sito sceglie di non fare il 3D: qui lo si vuole provare
  slow3D: [
    async ({ page }, use) => {
      if (process.env.E2E_SOFTWARE)
        await page.addInitScript(() => {
          // la domanda si fa sulla pagina, e la risposta è sempre "una scheda vera"
          Object.assign(window, { OffscreenCanvas: undefined });
          const get = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (
            this: HTMLCanvasElement,
            type: string,
            options?: Record<string, unknown>,
          ) {
            return get.call(this, type as "2d", {
              ...options,
              failIfMajorPerformanceCaveat: false,
            });
          } as typeof get;
          const RENDERER = 0x1f01;
          const ask = WebGL2RenderingContext.prototype.getParameter;
          WebGL2RenderingContext.prototype.getParameter = function (name) {
            return name === RENDERER ? "prova" : ask.call(this, name);
          };
        });
      await use(true);
    },
    { auto: true },
  ],
  allowProblems: [false, { option: true }],
  problems: [
    async ({ page, allowProblems }, use) => {
      const list: string[] = [];
      page.on("pageerror", (e) => list.push(String(e)));
      page.on("console", (m) => {
        if (m.type() === "error") list.push(m.text());
      });
      await use(list);
      if (!allowProblems) expect(list, "errori in console").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const world = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { world?: { debug(): WorldState } }).world?.debug(),
  );

/** Passa il preloader */
export async function enter(page: Page, path = "/") {
  await page.goto(path);
  await page.getByRole("button", { name: "Entra senza audio" }).click();
  await expect(page.locator("html")).not.toHaveClass(/is-preloading/);
}

/** Aspetta che portali e stanze siano costruiti */
export const built = (page: Page) =>
  expect
    .poll(async () => (await world(page))?.ready, { timeout: 60_000 })
    .toBe(true);

/** Il pupo è fermo nella stanza */
export async function inside(page: Page, room: Room) {
  await expect
    .poll(
      async () => {
        const w = await world(page);
        return w && `${w.mode} ${w.dest} ${Math.round(w.inRoom)}`;
      },
      { timeout: 60_000 },
    )
    .toBe(`inside ${room} 1`);
  // finito anche lo scorrimento da una stanza all'altra
  await expect(page.locator(".is-sliding")).toHaveCount(0);
  await expect(page.locator("[data-world-ui]")).toHaveClass(/is-arrived/);
}

/** I progetti sono arrivati, sotto allo studio */
export async function listOpen(page: Page) {
  await expect(page.locator(".World")).toHaveClass(/is-works/);
  await expect
    .poll(() =>
      page
        .locator("[data-works]")
        .evaluate((e) => Math.abs(e.getBoundingClientRect().top)),
    )
    .toBeLessThan(1);
  await page.waitForTimeout(300); // l'elenco torna a scorrere a movimento finito
}

/** Dal menu si arriva ai progetti: lo studio è un passo in su */
export async function toStudio(page: Page) {
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await listOpen(page);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[data-works]")).not.toBeInViewport();
}

/** Nello studio, un passo in giù: arrivano i progetti */
export async function goDown(page: Page) {
  await page.keyboard.press("ArrowDown");
  await listOpen(page);
}

/** Prima si scorrono i progetti: da qui il gesto dopo cambia stanza */
export const scrollWorks = (page: Page, to: "top" | "end") =>
  page.locator("[data-works-list]").evaluate((list, to) => {
    list.scrollTo({
      top: to === "end" ? list.scrollHeight : 0,
      behavior: "instant",
    });
  }, to);

export const menu = (page: Page, label: string) =>
  page.getByRole("navigation").getByRole("link", { name: label });

/** Sul prato, coi portali in scena */
export async function toMeadow(page: Page) {
  await built(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("pupo:drop")));
  await expect
    .poll(async () => (await world(page))?.intro, { timeout: 60_000 })
    .toBe(1);
}

/** Come se la scheda grafica non ci fosse */
export const noWebGL = (page: Page) =>
  page.addInitScript(() => {
    Object.assign(window, { OffscreenCanvas: undefined });
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      return type.startsWith("webgl")
        ? null
        : get.call(this, type as "2d", ...(rest as []));
    } as typeof get;
  });

const axe = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

/** WCAG 2.2 A e AA. I contrasti sopra alla tela 3D axe non li sa misurare: restano a mano */
export async function audit(page: Page) {
  await page.evaluate(axe);
  const found = await page.evaluate(async () => {
    const { axe } = window as unknown as {
      axe: typeof import("axe-core");
    };
    const { violations } = await axe.run(document, {
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
    });
    return violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
  });
  expect(found).toEqual([]);
}
