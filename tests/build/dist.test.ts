import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

// gli indirizzi si leggono dai dati, senza passare dalle immagini
const works = [
  ...readFileSync(
    join(import.meta.dirname, "../../src/data/works.ts"),
    "utf8",
  ).matchAll(/slug: "([^"]+)",\s*title: "([^"]+)"/g),
].map(([, slug, title]) => ({ slug, title }));
const real = works.filter((w) => w.slug !== "coming-soon");

const DIST = join(import.meta.dirname, "../../dist");
const read = (file: string) => readFileSync(join(DIST, file), "utf8");
const files = readdirSync(DIST, { recursive: true, encoding: "utf8" });
const pages = files.filter((f) => f.endsWith(".html"));
const kb = (file: string) =>
  gzipSync(readFileSync(join(DIST, file))).length / 1024;

describe("pagine", () => {
  it.each(pages)("%s: lingua, titolo, un solo H1", (page) => {
    const html = read(page);
    expect(html).toContain('<html lang="it"');
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html.match(/<h1[\s>]/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
  it("le pagine di prova non si indicizzano e non sono nella sitemap", () => {
    for (const p of [
      "design-system",
      "test-pupo",
      "test-prato",
      "test-poster",
    ]) {
      expect(read(`${p}/index.html`)).toContain("noindex");
      expect(read("sitemap-0.xml")).not.toContain(p);
    }
    expect(read("index.html")).not.toContain("noindex");
  });
});

describe("progetti", () => {
  it.each(real)(
    "$slug ha la sua pagina, indicizzabile e nella sitemap",
    ({ slug, title }) => {
      const html = read(`lavori/${slug}/index.html`);
      expect(html).toContain(`<title>${title}`);
      expect(html).not.toContain("noindex");
      expect(read("sitemap-0.xml")).toContain(`/lavori/${slug}/`);
      // chi non ha JavaScript o 3D ci arriva dall'elenco della home
      expect(read("index.html")).toContain(`href="/lavori/${slug}/"`);
    },
  );
  it("il segnaposto ha la sua pagina ma resta fuori dai motori di ricerca", () => {
    expect(read("lavori/coming-soon/index.html")).toContain("noindex");
    expect(read("sitemap-0.xml")).not.toContain("coming-soon");
  });
});

describe("sicurezza", () => {
  const html = pages.map(read).join("\n");
  it("i link in una nuova scheda hanno rel noopener", () => {
    const links = html.match(/<a\b[^>]*target="_blank"[^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(a).toMatch(/rel="[^"]*noopener/);
  });
  it("niente indirizzi javascript:, http:// o numeri di telefono", () => {
    expect(html).not.toMatch(/href="(javascript:|http:|tel:)/);
    expect(html).not.toMatch(/\+39/);
  });
  it("niente source map pubblicate", () => {
    expect(files.filter((f) => f.endsWith(".map"))).toEqual([]);
  });
});

/** Misure del 24 dicembre 2026 (gzip), con circa il 15% di margine: chi le supera lo motiva */
describe("peso", () => {
  const js = files.filter((f) => f.endsWith(".js"));
  const sum = (list: string[]) => list.reduce((a, f) => a + kb(f), 0);
  it("three.js e il mondo non sono tra gli script di partenza", () => {
    const first = [...read("index.html").matchAll(/src="\/([^"]+\.js)"/g)].map(
      (m) => m[1],
    );
    expect(first.join()).not.toMatch(/three|WorldDirector|Pupo\.(scene|model)/);
  });
  // se il bundler cambia questi nomi, i test che bloccano i file passerebbero a vuoto
  it.each(["three.core", "Pupo.scene", "WorldDirector"])(
    "%s è un file a sé, come si aspetta e2e/guasti",
    (name) => {
      expect(js.filter((f) => f.includes(`${name}.`))).toHaveLength(1);
    },
  );
  it("JavaScript in tutto sotto i 310 KB", () => {
    expect(sum(js)).toBeLessThan(310);
  });
  it("il mondo (WorldDirector) sotto i 68 KB", () => {
    expect(sum(js.filter((f) => f.includes("WorldDirector")))).toBeLessThan(68);
  });
  it("gli stili sotto i 38 KB", () => {
    expect(sum(files.filter((f) => f.endsWith(".css")))).toBeLessThan(38);
  });
});
