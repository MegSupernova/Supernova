import { defineConfig, devices } from "@playwright/test";

/*
 * Sul sito costruito, su una porta tutta sua (la 4321 è del server di sviluppo).
 * Il 3D gira sulla scheda grafica; dove non c'è (CI su Linux) `E2E_SOFTWARE=1` usa il
 * disegno via software, più lento.
 */
const PORT = 4330;
const software = !!process.env.E2E_SOFTWARE;
const gpu = software
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : ["--use-angle=metal", "--ignore-gpu-blocklist"];
const chromium = {
  ...devices["Desktop Chrome"],
  channel: "chromium",
  launchOptions: { args: gpu },
};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: software ? 180_000 : 45_000,
  expect: { timeout: software ? 30_000 : 8_000 },
  // più pagine 3D insieme si rubano la scheda grafica e falsano i tempi
  workers: software ? 1 : 3,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    // su GitHub i test falliti si leggono nella pagina del controllo
    ...(process.env.GITHUB_ACTIONS ? [["github"] as const] : []),
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    // senza `--ignore-lock`, lanciato da un agente Astro va in sottofondo e il server sembra morto
    command: `npx astro preview --port ${PORT} --ignore-lock`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "chromium", use: chromium },
    {
      name: "telefono",
      grep: /@mobile/,
      use: {
        ...chromium,
        ...devices["Pixel 7"],
        channel: "chromium",
        launchOptions: { args: gpu },
      },
    },
    // il Firefox di questa versione di Playwright non parte su macOS 27: gira in CI, su Linux
    ...(process.platform === "linux"
      ? [
          {
            name: "firefox",
            grep: /@browser/,
            use: devices["Desktop Firefox"],
          },
        ]
      : []),
    { name: "webkit", grep: /@browser/, use: devices["Desktop Safari"] },
  ],
});
