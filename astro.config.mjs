// @ts-check

import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://www.margheritagregoriferri.it",
  base: process.env.SITE_BASE ?? "/",
  // Da Astro 7 gli spazi tra elementi in linea su righe diverse sparirebbero (come in JSX),
  // incollando le parole a schermo e per gli screen reader.
  compressHTML: true,
  // gli stili viaggiano con la pagina: un giro di rete in meno prima di vedere qualcosa
  build: { inlineStylesheets: "always" },
  vite: {
    build: {
      rolldownOptions: {
        output: {
          // three.js in un file suo: non cambia quando cambia il sito, e resta in memoria
          codeSplitting: { groups: [{ name: "three.core", test: /three\.core/ }] },
        },
      },
    },
  },
  integrations: [
    sitemap({
      filter: (page) => !/\/(design-system|prova-|privacy-policy|cookie-policy|portfolio\/coming-soon)/.test(page),
    }),
  ],
});
