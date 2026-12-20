# megsupernova

Sito portfolio statico in Astro 5 + SCSS + GSAP + Lenis. Pagine: `src/pages/index.astro`, `src/pages/about.astro`; pagine di lavoro (noindex): `test-pupi.astro`, `n2.astro`.

## Home n2 (nuova direzione, in parallelo al sito attuale)
- `src/pages/n2.astro` con `src/layouts/LayoutN2.astro`: non carica `app.scss` né Header/Footer vecchi.
- Stili globali e token in `src/styles/n2.scss` (`--n2-*`); font Bricolage Grotesque (titoli) e Figtree (testi) da `@fontsource-variable/*`.
- Componenti `N2*`: importano il proprio `.scss` nel `.astro` (non vanno registrati in `app.scss`). Comparsa allo scroll con `data-reveal` + `src/scripts/reveal.ts`.
- Il pupo 3D (`PupoRosa`) con la prop `split` mette il contenuto dello slot accanto alla scena.
- I meta SEO comuni stanno in `src/layouts/BaseHead.astro`, usato da entrambi i layout.

## Comandi
- `npm run dev` — server di sviluppo
- `npm run build` — `astro check` + build (fallisce sugli errori di tipo)
- `npm run lint` / `npm run format` — Biome (solo `src/`)
- Usa **npm**, non yarn: il lockfile è `package-lock.json`.

## Componenti
- Crea i componenti con `npm run create:component NomeComponente`. Genera `src/components/Nome/` con:
  - `Nome.astro` — markup + `<script>` che importa e chiama `setupClientNome()`
  - `Nome.client.ts` — solo `export function setupClient...()`, nessun effetto all'import
  - `Nome.scss` — stili, classe radice `.Nome`, figli in BEM `.Nome__Elemento`
  - `Nome.ts` — interfaccia `NomeProps`
- Registra ogni nuovo `Nome.scss` in `src/styles/app.scss` (gli stili non sono importati dal componente).
- Il JS di un componente vive nel suo `<script>`: non reintrodurre un entry point globale che importa tutti i componenti, altrimenti ogni pagina scarica tutte le animazioni.

## Convenzioni
- Immagini in `src/assets/` con `<Image>` di `astro:assets`, mai `src="../../src/..."` (non finiscono nella build). Solo i file statici che non servono ottimizzati vanno in `public/`.
- Font: Google Fonts tramite `@fontsource/*` importati in `Layout.astro`; font custom in `src/styles/fonts/` in formato `.woff2` con `font-display: swap`.
- Usa i token CSS di `src/styles/global.scss` (`--clr-*`, `--fs-*`, `--fw-*`, `--ff-*`) invece di valori hardcoded.
- Plugin GSAP: `gsap.registerPlugin(...)` nel file `.client.ts` che li usa.
- Lenis usa `autoRaf: true`: non aggiungere un loop `requestAnimationFrame` manuale.
- Testi dell'interfaccia e commenti in italiano.
