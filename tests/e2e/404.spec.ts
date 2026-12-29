import {
  audit,
  built,
  enter,
  expect,
  inside,
  menu,
  noWebGL,
  test,
  world,
} from "./site";

test("un indirizzo che non esiste risponde 404 con la pagina del sito", async ({
  request,
}) => {
  const answer = await request.get("/non/esiste");
  expect(answer.status()).toBe(404);
  expect(await answer.text()).toContain("La pagina che stai cercando");
});

test("404: navbar, testo, bottone e nessuna violazione @mobile @browser", async ({
  page,
}) => {
  await page.goto("/404.html");
  await expect(page.getByRole("heading", { name: "404" })).toHaveCount(1);
  await expect(menu(page, "contatti")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Torna sul prato" }),
  ).toBeVisible();
  await audit(page);
  for (const [width, height] of [
    [320, 568],
    [320, 256], // zoom al 400%
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(wide).toBeLessThanOrEqual(0);
  }
});

test("404: il bottone riporta sul prato @mobile", async ({ page }) => {
  await page.goto("/404.html");
  await page.getByRole("link", { name: "Torna sul prato" }).click();
  await page.getByRole("button", { name: "Entra senza audio" }).click();
  await built(page);
  await expect
    .poll(async () => (await world(page))?.intro, { timeout: 60_000 })
    .toBe(1);
  await expect(page.getByRole("button", { name: "ciao!" })).toBeInViewport();
});

test("senza 3D il bottone della 404 porta lo stesso alla scelta delle stanze", async ({
  page,
}) => {
  await noWebGL(page);
  await enter(page, "/?vai=prato");
  const doors = page.getByRole("group", { name: "Dove andiamo?" });
  await expect(doors.getByRole("button", { name: "ciao!" })).toBeInViewport();
});

test("404: dal menu si va dritti alla stanza", async ({ page }) => {
  await page.goto("/404.html");
  await menu(page, "contatti").click();
  await page.getByRole("button", { name: "Entra senza audio" }).click();
  await inside(page, "contatti");
});
