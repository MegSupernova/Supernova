/** Indirizzo interno, da qualunque cartella venga servito il sito (`SITE_BASE` in astro.config.mjs) */
export const to = (path: string) =>
  import.meta.env.BASE_URL.replace(/\/$/, "") + path;
