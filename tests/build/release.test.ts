import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * `npm run release` su una copia di dist/, in una cartella temporanea: la release/ già pronta
 * da caricare non si tocca.
 */
const ROOT = join(import.meta.dirname, "../..");
const work = mkdtempSync(join(tmpdir(), "release-"));
const OUT = join(work, "release");
/** L'unico file che la release aggiunge a dist: la cache di `_astro` */
const CACHE = "_astro/.htaccess";
let files: string[] = [];
const read = (file: string) => readFileSync(join(OUT, file), "utf8");
const isText = (f: string) => /\.(html|js|css|xml|svg|txt)$/.test(f);

/** Ogni indirizzo interno di un file, com'è scritto */
function references(file: string, text: string) {
  const found: string[] = [];
  const grab = (re: RegExp) => {
    for (const m of text.matchAll(re)) found.push(m[1]);
  };
  if (/\.(html|svg)$/.test(file)) {
    grab(/\s(?:href|src|poster)="([^"]+)"/g);
    for (const [, set] of text.matchAll(/\ssrcset="([^"]+)"/g))
      found.push(...set.split(",").map((s) => s.trim().split(/\s+/)[0]));
  }
  if (/\.(html|css)$/.test(file)) grab(/url\(["']?([^"')]+)["']?\)/g);
  if (file.endsWith(".js")) {
    grab(/(?:from|import)\s*\(?["'`](\.{0,2}\/[^"'`]+)["'`]/g);
    // file citati per nome: pezzi caricati dopo (`_astro/x.js`), suoni, immagini
    grab(/["'`](\/?_astro\/[^"'`]+)["'`]/g);
  }
  return found.filter((r) => !/^(#|data:|mailto:|https?:)/.test(r));
}

/** Il file a cui porta un indirizzo, visto da chi lo cita */
function target(file: string, ref: string) {
  const from = new URL(file, "https://sito.test/");
  // Vite scrive `_astro/…` senza barra, dalla radice
  const url = new URL(ref.startsWith("_astro/") ? `/${ref}` : ref, from);
  const path = decodeURIComponent(url.pathname);
  return path.endsWith("/") ? `${path}index.html` : path;
}

beforeAll(() => {
  cpSync(join(ROOT, "dist"), join(work, "dist"), { recursive: true });
  const { status, stderr } = spawnSync(
    process.execPath,
    [join(ROOT, "scripts/release.mjs")],
    { cwd: work, encoding: "utf8" },
  );
  expect(status, stderr).toBe(0);
  files = readdirSync(OUT, { recursive: true, encoding: "utf8" }).filter((f) =>
    statSync(join(OUT, f)).isFile(),
  );
});
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("release", () => {
  it("npm run release usa questo script", () => {
    const { scripts } = JSON.parse(
      readFileSync(join(ROOT, "package.json"), "utf8"),
    );
    expect(scripts.release).toBe("node scripts/release.mjs");
  });

  it("ogni indirizzo interno porta a un file che c'è", () => {
    const refs = files
      .filter(isText)
      .flatMap((f) => references(f, read(f)).map((ref) => ({ f, ref })));
    // se le espressioni qui sopra non trovassero più nulla, il controllo sarebbe vuoto
    for (const ext of ["html", "js"])
      expect(refs.filter(({ f }) => f.endsWith(ext)).length).toBeGreaterThan(5);
    // gli stili stanno dentro alle pagine: i font si trovano lì
    const fonts = refs.filter(
      ({ f, ref }) => f === "index.html" && ref.endsWith(".woff2"),
    );
    expect(fonts.length).toBeGreaterThan(5);
    const missing = refs
      .filter(({ f, ref }) => !existsSync(join(OUT, target(f, ref))))
      .map(({ f, ref }) => `${f} → ${ref}`);
    expect(missing).toEqual([]);
  });

  it("c'è tutto dist, tranne il design system", () => {
    const dist = readdirSync(join(ROOT, "dist"), {
      recursive: true,
      encoding: "utf8",
    }).filter((f) => statSync(join(ROOT, "dist", f)).isFile());
    const lost = dist.filter((f) => !files.includes(f));
    // quello che manca non lo cita più nessuno
    const texts = files.filter(isText).map(read).join("\n");
    expect(
      lost.filter(
        (f) => !/^design-system\//.test(f) && texts.includes(basename(f)),
      ),
    ).toEqual([]);
    expect(files.filter((f) => !dist.includes(f))).toEqual([CACHE]);
  });

  it("solo i tipi di file di un sito: niente sorgenti, source map o file nascosti", () => {
    const odd = files.filter(
      (f) =>
        (f !== "robots.txt" &&
          !/\.(html|css|js|xml|svg|png|jpg|webp|woff2|m4a)$/.test(f)) ||
        f.split("/").some((part) => part.startsWith(".")),
    );
    expect(odd).toEqual([CACHE]);
    for (const f of files.filter(isText))
      expect(read(f), f).not.toMatch(/sourceMappingURL=/);
  });

  it("cache di un anno solo per `_astro`, dove i nomi cambiano col contenuto", () => {
    expect(read(CACHE)).toContain("max-age=31536000, immutable");
    const plain = files.filter(
      (f) =>
        f.startsWith("_astro/") &&
        f !== CACHE &&
        !/\.[\w-]{8}(_\w+)?\.\w+$/.test(f),
    );
    expect(plain).toEqual([]);
  });

  it("niente design system, né link che ci portano", () => {
    const inner = /design-system/;
    expect(files.filter((f) => inner.test(f))).toEqual([]);
    for (const f of files.filter(isText)) expect(read(f), f).not.toMatch(inner);
  });

  it("niente segreti, percorsi del computer o indirizzi di sviluppo", () => {
    const secrets =
      /-----BEGIN [A-Z ]*PRIVATE KEY|\b(ghp|gho|github_pat|sk|pk)_[A-Za-z0-9_]{16,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[\w-]{30,}|\bnpm_[A-Za-z0-9]{30,}|\/Users\/|localhost:\d|127\.0\.0\.1/;
    for (const f of files.filter(isText))
      expect(read(f).match(secrets)?.[0], f).toBeUndefined();
  });
});
