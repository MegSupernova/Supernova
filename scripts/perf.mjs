/*
 * Misura il 3D senza il limite dello schermo: tempo per frame, disegni, triangoli, memoria.
 * Serve per confrontare prima e dopo sulla stessa macchina, con niente altro in corso:
 *   npm run build && npx astro preview --port 4330
 *   npm run perf -- http://localhost:4330
 */
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:4330";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--use-angle=metal",
    "--ignore-gpu-blocklist",
    "--disable-frame-rate-limit",
    "--disable-gpu-vsync",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const rows = [];

async function measure(place) {
  await page.waitForTimeout(2000);
  const frames = await page.evaluate(
    () =>
      new Promise((done) => {
        const list = [];
        let last = performance.now();
        const end = last + 3000;
        requestAnimationFrame(function next() {
          const now = performance.now();
          list.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(next);
          else done(list);
        });
      }),
  );
  frames.sort((a, b) => a - b);
  await cdp.send("HeapProfiler.collectGarbage");
  const { world, pupo, heap } = await page.evaluate(() => ({
    world: window.world.debug(),
    pupo: window.pupo.stats(),
    heap: performance.memory.usedJSHeapSize,
  }));
  rows.push({
    place,
    "ms (mediana)": +frames[frames.length >> 1].toFixed(2),
    "ms (95%)": +frames[Math.floor(frames.length * 0.95)].toFixed(2),
    disegni: world.calls || pupo.calls,
    triangoli: world.triangles,
    texture: world.textures,
    geometrie: world.geometries,
    "heap MB": +(heap / 1e6).toFixed(1),
    dpr: pupo.dpr,
  });
}

try {
  await page.goto(url);
  await page.getByRole("button", { name: "Entra senza audio" }).click();
  await page.waitForFunction(() => window.world?.debug().ready);
  await measure("hero");
  await page.evaluate(() => dispatchEvent(new CustomEvent("pupo:drop")));
  await page.waitForFunction(() => window.world.debug().intro === 1);
  await measure("prato");
  for (const room of ["ciao", "lavori", "contatti"]) {
    await page.evaluate((d) => window.world.goStraight(d), room);
    await page.waitForFunction((d) => {
      const w = window.world.debug();
      return w.dest === d && w.mode === "inside";
    }, room);
    await measure(room);
  }
  console.table(rows);
} finally {
  await browser.close();
}
