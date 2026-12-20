// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  // Serve per sitemap.xml, link canonical e og:url.
  site: 'https://www.margheritagregoriferri.it',
  integrations: [
    sitemap({
      // Le pagine test-* sono prototipi, fuori dalla sitemap
      filter: (page) => !page.includes('/test-') && !page.includes('/design-system'),
    }),
  ],
});
