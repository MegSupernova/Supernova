import type { Page } from "@playwright/test";
import {
  built,
  enter,
  expect,
  inside,
  listOpen,
  menu,
  test,
  world,
} from "./site";

const line = (page: Page) =>
  page.evaluate(() => {
    const [top, low] = [...document.querySelectorAll("[data-world-seam]")].map(
      (el) => el.getBoundingClientRect(),
    );
    return { wide: top.width, gap: low.top - top.bottom };
  });
/** La lastra dietro alle voci: quanto si vede e il filo sotto */
const glass = (page: Page) =>
  page.locator(".Header__Inner").evaluate((el) => {
    const { opacity, borderBottomColor } = getComputedStyle(el, "::before");
    const line = !/(rgba\(0, 0, 0, 0\)|\/ 0\))/.test(borderBottomColor);
    return `${opacity} ${line}`;
  });

test("dal menu la linea parte dal centro e si apre sulla pagina nuova @mobile", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  await menu(page, "portfolio").click();
  // prima si allunga, chiusa; poi si apre
  await expect.poll(async () => (await line(page)).wide).toBeGreaterThan(0);
  await expect.poll(async () => (await line(page)).gap).toBeGreaterThan(60);
  // intanto la hero è ancora lì, sopra e sotto
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "1");
  await inside(page, "lavori");
  expect((await line(page)).wide).toBe(0);
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "0");

  await menu(page, "contatti").click();
  await expect.poll(async () => (await line(page)).gap).toBeGreaterThan(60);
  await inside(page, "contatti");

  // il nome riporta alla hero, con la stessa linea
  await page.locator(".Header__Brand").click();
  await expect.poll(async () => (await line(page)).gap).toBeGreaterThan(60);
  await expect(page.locator("html")).not.toHaveClass(/is-past-hero|is-wiping/);
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "1");
  await expect(page.locator(".Pupo canvas")).toHaveCount(1);
});

test("cambiare idea mentre la linea si apre porta all'ultima scelta", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  await menu(page, "portfolio").click();
  await expect.poll(async () => (await line(page)).gap).toBeGreaterThan(20);
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
  await menu(page, "contatti").click();
  await expect.poll(async () => (await line(page)).wide).toBeGreaterThan(0);
  await page.locator(".Header__Brand").click();
  await expect(page.locator("html")).not.toHaveClass(/is-past-hero|is-wiping/, {
    timeout: 8_000,
  });
  // e da lì si riparte
  await menu(page, "ciao!").click();
  await inside(page, "ciao");
});

test("l'header ha lastra e filo solo dove si legge, non sui disegni", async ({
  page,
}) => {
  await enter(page, "/?vai=ciao");
  await inside(page, "ciao");
  await expect.poll(() => glass(page)).toBe("0 false");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => glass(page)).toBe("1 true");
  await menu(page, "portfolio").click();
  await inside(page, "lavori");
  await expect.poll(() => glass(page)).toBe("0 false");
  await page.keyboard.press("ArrowDown");
  await listOpen(page);
  await expect.poll(() => glass(page)).toBe("1 true");
  await menu(page, "contatti").click();
  await inside(page, "contatti");
  await expect.poll(() => glass(page)).toBe("0 false");
});

test("nella hero il nome entra prima di Creative Developer", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const look = () => {
      for (const part of ["Name", "Title"]) {
        const el = document.querySelector(`.Hero__${part}`);
        const letter = el?.querySelector("div div div");
        if (
          letter &&
          !seen.includes(part) &&
          Number(getComputedStyle(letter).opacity) > 0.2
        )
          seen.push(part);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await enter(page);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { seen: string[] }).seen),
    )
    .toEqual(["Name", "Title"]);
});

test("le porte di riserva non si vedono mentre il mondo si costruisce, solo se manca @mobile", async ({
  page,
}) => {
  await enter(page);
  const seen = (classes: { screen: boolean }) =>
    page.evaluate(({ screen }) => {
      document.querySelector("[data-world-ui]")?.classList.remove("is-live");
      document.documentElement.classList.toggle("is-one-screen", screen);
      return document
        .querySelector(".World__Door")
        ?.checkVisibility({ visibilityProperty: true });
    }, classes);
  expect(await seen({ screen: true })).toBe(false);
  expect(await seen({ screen: false })).toBe(true);
});

test("nome e titolo della hero escono come sono entrati, e tornando su rientrano @mobile", async ({
  page,
}) => {
  await enter(page);
  await built(page);
  const whole = page.locator(".Hero :is(.Hero__Name, .Hero__Line) div");
  await expect(whole).toHaveCount(0);
  // a ogni frame: quanto si vedono la prima lettera del nome e l'ultima del titolo
  await page.evaluate(() => {
    const seen: [number, number][] = [];
    Object.assign(window, { seen });
    const alpha = (el?: Element | null) =>
      el ? Number(getComputedStyle(el).opacity) : Number.NaN;
    const look = () => {
      const chars = [...document.querySelectorAll(".Hero div")].filter(
        (e) => !e.children.length,
      );
      if (chars.length) seen.push([alpha(chars[0]), alpha(chars.at(-1))]);
      requestAnimationFrame(look);
    };
    look();
  });
  const seen = () =>
    page.evaluate(() =>
      (window as unknown as { seen: [number, number][] }).seen.splice(0),
    );
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "0");
  await expect(whole).toHaveCount(0);
  const out = await seen();
  expect(out.some(([name, title]) => name === 1 && title < 0.2)).toBe(true);

  await expect.poll(async () => (await world(page))?.intro).toBe(1);
  await page.waitForTimeout(500);
  await page.evaluate(() => dispatchEvent(new CustomEvent("pupo:lift")));
  await expect(page.locator("html")).not.toHaveClass(/is-past-hero/);
  await expect(whole).not.toHaveCount(0);
  await expect(whole).toHaveCount(0);
  const back = await seen();
  expect(back.some(([name, title]) => name > 0.5 && title === 0)).toBe(true);
  await expect(page.locator(".Hero__Name")).toHaveCSS("opacity", "1");
  await expect(page.locator(".Hero__Line").last()).toHaveCSS("opacity", "1");
});
