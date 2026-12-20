# megsupernova

Sito portfolio statico in Astro 5 + SCSS + GSAP + Lenis + three.js. Branch `new-site`: riscrittura da zero (il sito precedente è su `main`).

## Struttura
- Pagine: `src/pages/index.astro`; `src/pages/design-system.astro` (noindex) con palette, scala tipografica (`src/styles/typography.scss`, classi `.t-*`) e componenti base. Layout unico `src/layouts/Layout.astro` (font, stili globali, Lenis); meta SEO in `src/layouts/BaseHead.astro` (prop `noindex` per le pagine di prova).
- Token e reset globali in `src/styles/global.scss`: colori `--clr-*` (palette del pupo: sky, lilac, pink, yellow), font `--ff-display` (Bricolage Grotesque) e `--ff-body` (Unbounded) da `@fontsource-variable/*`, `--fs-*`, `--fw-*`, `--space-page`.
- `Pupo` è il personaggio 3D (three.js, pelo a shell): riempie il proprio contenitore quadrato, chi lo usa decide posizione e dimensione con la prop `class`. three.js si carica solo quando il pupo entra nel viewport; il poster SVG fa da fallback.
- Banco di prova del pupo: `/test-pupo` (noindex), stesse luci del sito (`Pupo.lighting.ts`); da console `bench.set({ yaw, pitch, mode: "beauty|nofur|clay|wire|normals", zoom, target, low })` e `bench.stats()`. Audit e scelte tecniche in `docs/pupo-audit.md`.
- Il pupo non ha la bocca: il viso sono solo gli occhi.
- Interazioni del pupo (`Pupo.scene.ts`): carezza (simulazione del pelo sulla GPU, `Pupo.groom.ts`), elettricità statica (si carica accarezzando, un click la scarica), click (schiacciata elastica), inerzia allo scroll, sguardo verso link e bottoni (hover e focus), inclinazione del telefono (`deviceorientation`; su iOS il permesso si chiede al primo tocco).
- Header fisso (`Header`) in tutte le pagine tranne `/test-pupo` (prop `header` del Layout): interruttore audio, "Meg Supernova", menu me/work/contact (su mobile: nome, menu, audio) (per ora senza destinazione).
- Audio in `src/scripts/sound.ts`: spento di base, scelta salvata in localStorage; tic su ogni click di elementi interattivi (sintetizzato, nessun file); fuori dalla scheda il volume scende e il contesto si sospende. Altri suoni: ascolta `sound:change` e usa `soundContext()`.

## Comandi
- `npm run dev` — server di sviluppo
- `npm run build` — `astro check` + build (fallisce sugli errori di tipo)
- `npm run lint` / `npm run format` — Biome (solo `src/`)
- Usa **npm**, non yarn: il lockfile è `package-lock.json`.

## Componenti
- Crea i componenti con `npm run create:component NomeComponente`. Genera `src/components/Nome/` con:
  - `Nome.astro` — markup, `import "./Nome.scss"` e `<script>` che chiama `setupClientNome()`
  - `Nome.client.ts` — solo `export function setupClient...()`, nessun effetto all'import (se il componente non ha JS, elimina il file e lo `<script>`)
  - `Nome.scss` — stili, classe radice `.Nome`, figli in BEM `.Nome__Elemento`
  - `Nome.ts` — interfaccia `NomeProps`
- Il JS di un componente vive nel suo `<script>`: niente entry point globale che importa tutti i componenti.

## Convenzioni
- Immagini in `src/assets/` con `<Image>` di `astro:assets`; in `public/` solo file statici che non servono ottimizzati.
- Usa i token di `global.scss` invece di valori hardcoded.
- Plugin GSAP: `gsap.registerPlugin(...)` nel file `.client.ts` che li usa.
- Lenis usa `autoRaf: true`: non aggiungere un loop `requestAnimationFrame` manuale.
- Testi dell'interfaccia e commenti in italiano.
