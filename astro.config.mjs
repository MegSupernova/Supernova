// @ts-check

import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  // Serve per sitemap.xml, link canonical e og:url.
  site: "https://www.margheritagregoriferri.it",
  // `npm run build:anteprima` prepara una copia da mettere in una cartella accanto al sito vero
  base: process.env.SITE_BASE ?? "/",
  // Da Astro 7 gli spazi tra elementi in linea su righe diverse sparirebbero (come in JSX),
  // incollando le parole a schermo e per gli screen reader.
  compressHTML: true,
  integrations: [
    sitemap({
      // Prototipi e segnaposto (`soon` in src/data/works.ts), fuori dalla sitemap
      filter: (page) =>
        !/\/(test-|design-system|portfolio\/coming-soon)/.test(page),
    }),
  ],
});
