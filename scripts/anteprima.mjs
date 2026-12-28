/*
 * Una copia del sito da far vedere online senza toccare quello pubblicato: tutti i link restano
 * dentro alla cartella, i motori di ricerca non la leggono, le pagine di prova non ci sono.
 *   npm run build:anteprima   →  anteprima/nuova-home, da caricare così com'è accanto al sito
 */
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";

const NAME = "nuova-home";
const OUT = `anteprima/${NAME}`;

const { status } = spawnSync("npx", ["astro", "build", "--outDir", OUT], {
  stdio: "inherit",
  env: { ...process.env, SITE_BASE: `/${NAME}` },
});
if (status) process.exit(status);
for (const page of readdirSync(OUT))
  if (/^(test-|design-system|sitemap)/.test(page))
    rmSync(`${OUT}/${page}`, { recursive: true });
