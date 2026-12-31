/*
 * Le cartelle da caricare a mano, senza design system né i file che usava solo lui.
 *   npm run release               →  release/, il sito definitivo: la stessa build provata dai test
 *   npm run release nuova-home    →  anteprima/nuova-home, una copia da mettere in una cartella
 *                                    accanto al sito pubblicato, fuori dai motori di ricerca
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";

const [name] = process.argv.slice(2);
if (name && !/^[a-z0-9-]+$/.test(name)) {
  console.error("Il nome della cartella: solo lettere minuscole, numeri e -");
  process.exit(1);
}
const out = name ? join("anteprima", name) : "release";

if (name) {
  const { status } = spawnSync("npx", ["astro", "build", "--outDir", out], {
    stdio: "inherit",
    env: { ...process.env, SITE_BASE: `/${name}` },
  });
  if (status !== 0) process.exit(status ?? 1);
  for (const file of readdirSync(out))
    if (/^(sitemap|robots)/.test(file)) rmSync(join(out, file));
} else {
  if (!existsSync("dist/index.html")) {
    console.error("Manca dist/: prima `npm run build`");
    process.exit(1);
  }
  rmSync(out, { recursive: true, force: true });
  // il Finder lascia i suoi .DS_Store
  cpSync("dist", out, {
    recursive: true,
    filter: (from) => basename(from) !== ".DS_Store",
  });
}
rmSync(join(out, "design-system"), { recursive: true, force: true });

const list = () =>
  readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name));
const isText = (file) => /\.(html|js|css)$/.test(file);

// togliendo un file possono restare orfani quelli che importava
for (let removed = true; removed; ) {
  removed = false;
  const files = list();
  const texts = files.filter(isText).map((f) => [f, readFileSync(f, "utf8")]);
  for (const file of files) {
    if (!file.includes("_astro")) continue;
    if (texts.some(([f, t]) => f !== file && t.includes(basename(file))))
      continue;
    rmSync(file);
    removed = true;
  }
}
// in _astro ogni nome cambia col contenuto: il browser può tenere i file per un anno
writeFileSync(
  join(out, "_astro", ".htaccess"),
  `<IfModule mod_headers.c>
  Header set Cache-Control "public, max-age=31536000, immutable"
</IfModule>
`,
);
console.log(`${out}: ${list().length} file`);
