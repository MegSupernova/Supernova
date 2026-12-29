// @ts-check

import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://www.margheritagregoriferri.it",
  base: process.env.SITE_BASE ?? "/",
  // Da Astro 7 gli spazi tra elementi in linea su righe diverse sparirebbero (come in JSX),
  // incollando le parole a schermo e per gli screen reader.
  compressHTML: true,
  integrations: [
    sitemap({
      filter: (page) => !/\/(design-system|portfolio\/coming-soon)/.test(page),
    }),
  ],
});
