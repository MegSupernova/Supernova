import type { Page } from "@playwright/test";
import {
  enter,
  expect,
  goDown,
  inside,
  listOpen,
  menu,
  scrollWorks,
  test,
  toMeadow,
} from "./site";

/*
 * Il giro di tutto il sito con la console aperta. Le altre prove guardano solo gli errori:
 * qui contano anche gli avvisi, gli shader e le risposte del server.
 */

/** Avvisi del browser sulla scheda grafica, non del sito: la fotografia per la finestra dello
 *  studio la rilegge apposta (`readPixels`) */
const BROWSER = /GPU stall due to ReadPixels/;

function listen(page: Page) {
  const found: string[] = [];
  page.on("console", (m) => {
    if (/^(warning|error)$/.test(m.type()) && !BROWSER.test(m.text()))
      found.push(`${m.type()}: ${m.text().slice(0, 600)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) found.push(`${r.status()}: ${r.url()}`);
  });
  page.on("requestfailed", (r) =>
    found.push(`${r.failure()?.errorText}: ${r.url()}`),
  );
  return found;
}

const openAndClose = async (page: Page, slug: string) => {
  await page.locator(`[data-works-list] [data-work="${slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/portfolio/${slug}/$`));
  await expect(page.locator(`[data-works-page="${slug}"]`)).toBeVisible();
  await expect(page.locator("[data-works-list]")).toHaveCSS(
    "visibility",
    "hidden",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-works-page]:not([hidden])")).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
};

test("il giro di tutto il sito: né errori né avvisi in console, nessun file mancante @mobile", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const found = listen(page);
  await enter(page);
  await toMeadow(page);

  await page.locator('[data-world-go="ciao"]').press("Enter");
  await inside(page, "ciao");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Ciao splendore!").first()).toBeInViewport();

  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await goDown(page);
  await openAndClose(page, "supernova-ui");
  await openAndClose(page, "coming-soon");
  await listOpen(page);

  await scrollWorks(page, "end");
  await page.keyboard.press("ArrowDown");
  await inside(page, "contatti");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-world-nav]")).toBeVisible();
  await page.getByRole("link", { name: "Meg Supernova" }).click();
  await expect(page.locator(".Hero__Name")).toBeInViewport();
  expect(found).toEqual([]);
});

test("le pagine dei progetti: né errori né avvisi, nessun file mancante @browser @mobile", async ({
  page,
}) => {
  const found = listen(page);
  for (const slug of ["supernova-ui", "coming-soon"]) {
    await page.goto(`/portfolio/${slug}/`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState("networkidle");
  }
  expect(found).toEqual([]);
});

test.describe("la sentinella", () => {
  test.use({ allowProblems: true });
  // se three smettesse di controllare gli shader, il giro qui sopra passerebbe a vuoto
  test("uno shader che non compila si vede in console", async ({ page }) => {
    await page.addInitScript(() => {
      const source = WebGL2RenderingContext.prototype.shaderSource;
      WebGL2RenderingContext.prototype.shaderSource = function (
        this: WebGL2RenderingContext,
        shader: WebGLShader,
        text: string,
      ) {
        // le piante del prato (PaintedPlants.ts)
        const broken = text.includes("varying vec3 vInk;")
          ? text.replace("void main() {", "void main() { nonEsiste();")
          : text;
        source.call(this, shader, broken);
      };
    });
    const found = listen(page);
    await enter(page);
    await expect
      .poll(() => found.filter((f) => f.includes("Shader Error")).length, {
        timeout: 30_000,
      })
      .toBeGreaterThan(0);
  });
});
