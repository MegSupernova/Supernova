import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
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
  it("la 404 sta dove il server la cerca, fuori dai motori di ricerca", () => {
    expect(read("404.html")).toContain("noindex");
    expect(read("sitemap-0.xml")).not.toContain("404");
    // si apre da indirizzi a qualunque profondità: niente percorsi relativi
    expect(read("404.html")).not.toMatch(
      /\s(?:href|src)="(?!\/|#|mailto:|https:)/,
    );
  });
  it("il design system non si indicizza e non è nella sitemap", () => {
    expect(read("design-system/index.html")).toContain("noindex");
    expect(read("sitemap-0.xml")).not.toContain("design-system");
    expect(read("index.html")).not.toContain("noindex");
  });
  it("condividendo un link si vede l'immagine, della misura giusta e con la sua descrizione", async () => {
    for (const page of pages) {
      const tag = (name: string) =>
        read(page).match(
          new RegExp(`<meta property="og:${name}" content="([^"]+)"`),
        )?.[1];
      const url = new URL(tag("image") ?? "");
      expect(url.protocol).toBe("https:");
      const file = join(DIST, url.pathname);
      const { width, height, format } = await sharp(file).metadata();
      expect([format, width, height]).toEqual(["jpeg", 1200, 630]);
      expect([tag("image:width"), tag("image:height")]).toEqual([
        "1200",
        "630",
      ]);
      // WhatsApp scarta le immagini pesanti
      expect(statSync(file).size).toBeLessThan(300_000);
      expect(tag("image:alt")).toContain("Creative Developer");
      expect(read(page)).toContain('content="summary_large_image"');
    }
  });
  it("robots.txt indica la sitemap del sito e non chiude niente", () => {
    const robots = read("robots.txt");
    const [, home] =
      read("index.html").match(/<link rel="canonical" href="([^"]+)"/) ?? [];
    expect(robots).toContain(`Sitemap: ${home}sitemap-index.xml`);
    expect(files).toContain("sitemap-index.xml");
    expect(robots).not.toMatch(/Disallow/i);
  });
  it("le policy stanno su iubenda: i link ci portano anche senza il suo script", () => {
    const home = read("index.html");
    for (const path of ["538903", "538903/cookie-policy"])
      expect(home).toContain(
        `href="https://www.iubenda.com/privacy-policy/${path}"`,
      );
  });
});

describe("progetti", () => {
  it.each(real)(
    "$slug ha la sua pagina, indicizzabile e nella sitemap",
    ({ slug, title }) => {
      const html = read(`portfolio/${slug}/index.html`);
      expect(html).toContain(`<title>${title}`);
      expect(html).not.toContain("noindex");
      expect(read("sitemap-0.xml")).toContain(`/portfolio/${slug}/`);
      // chi non ha JavaScript o 3D ci arriva dall'elenco della home
      expect(read("index.html")).toContain(`href="/portfolio/${slug}/"`);
    },
  );
  it("il segnaposto ha la sua pagina ma resta fuori dai motori di ricerca", () => {
    expect(read("portfolio/coming-soon/index.html")).toContain("noindex");
    expect(read("sitemap-0.xml")).not.toContain("coming-soon");
  });
});

describe("dati strutturati", () => {
  interface Node {
    "@type": string;
    "@id": string;
    [key: string]: unknown;
  }
  const graph = (page: string): Node[] => {
    const [, json] =
      read(page).match(
        /<script type="application\/ld\+json">(.*?)<\/script>/s,
      ) ?? [];
    return json ? JSON.parse(json)["@graph"] : [];
  };
  const one = (type: string, page = "index.html") =>
    graph(page).find((n) => n["@type"] === type) as Node;
  /** Il testo che si legge nella pagina, senza script, stili e attributi */
  const text = (page: string) =>
    read(page)
      .replace(/<(script|style)\b.*?<\/\1>/gs, "")
      .replace(/<[^>]+>/g, "")
      .replaceAll("&amp;", "&")
      .replaceAll("&#39;", "'")
      .replace(/\s+/g, " ");
  const open = [
    "index.html",
    ...real.map((w) => `portfolio/${w.slug}/index.html`),
  ];

  it("persona, sito e progetti sono gli stessi in ogni pagina, e i rimandi portano a loro", () => {
    for (const page of open) {
      const nodes = graph(page);
      expect(nodes).toEqual(graph("index.html"));
      expect(nodes.map((n) => n["@type"])).toEqual([
        "Person",
        "WebSite",
        ...real.map(() => "CreativeWork"),
      ]);
      const ids = nodes.map((n) => n["@id"]);
      expect(new Set(ids).size).toBe(ids.length);
      const refs = [
        ...JSON.stringify(nodes).matchAll(/\{"@id":"([^"]+)"\}/g),
      ].map((m) => m[1]);
      expect(refs.length).toBeGreaterThan(1);
      for (const ref of refs) expect(ids).toContain(ref);
    }
  });
  it("dicono solo quello che si legge anche nella pagina", () => {
    const home = text("index.html");
    const me = one("Person");
    expect(me.name).toBe("Margherita Gregori Ferri");
    for (const said of [
      me.name,
      me.alternateName,
      ...(me.knowsAbout as string[]),
    ])
      expect(home).toContain(said);
    for (const link of me.sameAs as string[])
      expect(read("index.html")).toContain(`href="${link}"`);
    for (const { slug } of real) {
      const page = `portfolio/${slug}/index.html`;
      const work = graph(page).find((n) =>
        n["@id"].endsWith(`/${slug}/#project`),
      ) as Node;
      const { roleName } = work.creator as { roleName: string };
      for (const said of [
        work.name,
        work.description,
        roleName,
        ...(work.keywords as string[]),
      ])
        expect(text(page)).toContain(said);
      expect(read(page)).toContain(`<link rel="canonical" href="${work.url}"`);
      expect(files).toContain(new URL(work.image as string).pathname.slice(1));
    }
  });
  it("il segnaposto e le pagine fuori dai motori di ricerca non ne hanno", () => {
    expect(JSON.stringify(graph("index.html"))).not.toMatch(/coming.soon/i);
    for (const page of pages.filter((p) => !open.includes(p)))
      expect(read(page), page).not.toContain("ld+json");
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
  it("niente testi segnaposto", () => {
    expect(html).not.toMatch(/lorem\s+ipsum/i);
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
  it.each([
    "three.core",
    "Pupo.scene",
    "WorldDirector",
    "Preloader.astro",
    "World.astro",
    "Pupo.astro",
    "loading",
    "lenis",
    "sound",
  ])("%s è un file a sé, come si aspetta e2e/guasti", (name) => {
    const own = js.filter((f) =>
      /^[._]/.test(f.split(`_astro/${name}`)[1] ?? ""),
    );
    expect(own).toHaveLength(1);
  });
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
