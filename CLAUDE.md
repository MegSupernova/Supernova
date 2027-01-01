# megsupernova

Regole permanenti di sviluppo, controlli e ciclo di qualità: @AGENTS.md

Sito portfolio statico in Astro 7 + SCSS + GSAP + Lenis + three.js. Un ramo solo, `main`.

## Struttura

- Pagine: `src/pages/index.astro`; `src/pages/404.astro` (il pupo "curioso" al posto dello zero, con la navbar; il bottone porta a `/?vai=prato`; sul server serve `ErrorDocument 404 /404.html` in `.htaccess`); `src/pages/design-system.astro` (noindex) con palette, scala tipografica (`src/styles/typography.scss`, classi `.t-*`) e componenti base. Layout unico `src/layouts/Layout.astro` (font, stili globali, Lenis); meta SEO in `src/layouts/BaseHead.astro` (prop `noindex`).
- Chi legge senza vedere (motori di ricerca, assistenti AI): nome, titolo e descrizione del sito in `src/data/person.ts`; dati strutturati JSON-LD (`Person`, `WebSite`, un `CreativeWork` per progetto uscito) in `src/scripts/structuredData.ts`, scritti da `BaseHead` nelle pagine indicizzabili. Si ricavano da `about.ts`, `contacts.ts` e `works.ts` e dicono solo quello che si legge anche nella pagina (lo controlla `tests/build`): niente dati aggiunti lì a mano. Gli `@id` non si cambiano. Immagine per i social (1200×630, uguale in tutte le pagine): `src/assets/social.jpg`.
- Token e reset globali in `src/styles/global.scss`: colori `--clr-*` (palette del pupo: sky, lilac, pink, yellow), font `--ff-display` (Bricolage Grotesque) e `--ff-body` (MuseoModerno, come nel sito precedente) da `@fontsource-variable/*`, `--fs-*`, `--fw-*`, `--space-page`.
- Home: `Stage` contiene `Hero` e `Landing` (il prato) e il pupo, uno solo, sopra entrambe. Col mondo 3D stanno nello stesso schermo (`html.is-one-screen`, la mette `World.client.ts`) e la pagina non scorre: al primo gesto in giù i testi escono, il prato nasce ad acquerello intorno al pupo e lui ci rotola dentro (`Pupo.entrance.ts`, `world/bloom.ts`); in su si torna alla hero. Da codice: eventi `pupo:drop` (al prato; `detail.now` subito), `pupo:lift` (alla hero), `pupo:home` (alla hero, subito). Senza 3D la classe non c'è: hero e prato disegnato stanno uno sotto all'altro e si scorre (`Stage.scss`).
- Preloader della home (`Preloader`): linea viola con una curva sola (`progress.ts`): rallenta mentre si carica e va al 100% quando è davvero tutto pronto, senza fermarsi né tornare indietro, sticker del pupo che la percorre (ciao → elettrico → coccole), percentuale all'inizio della linea, in alto l'header col solo nome (audio e menu entrano all'uscita), scelte al centro, a cavallo della linea (sopra con l'audio, più grande; sotto senza; da telefono tutte e due sotto); al 100% "Entra con l'audio" / "Entra senza audio", poi le due metà si aprono lungo la linea. Linea, pupo e rotolamento sono Web Animations su transform (girano sul compositore, fluide anche col thread principale occupato); il pupo 3D dietro il preloader disegna solo il primo frame e riparte all'ingresso. Quando è tutto pronto lo dice `src/scripts/loading.ts` (`loadTask(nome, peso)`: ogni pezzo della prima schermata apre un compito; ci sono anche il pupo 3D e il mondo, che dev'essere pronto prima di scendere); con `html.is-preloading` hero e pupo restano fermi e nascosti. A ogni caricamento si riparte dalla hero (`scrollRestoration` manuale). In sviluppo, ricaricando si resta dove si era, stanza o prato (`dev:posto` in sessionStorage, `World.client.ts`); arrivando da un link si parte dalla hero. In sviluppo il preloader è sospeso (script in fondo a `Preloader.astro`) e si entra subito, senza audio; `/?lento=8` lo fa rivedere simulando una rete lenta, `/?lento=0` senza rallentare.
- Bottoni normali: `PillButton` (pillola, `size` Sm/Md/Lg, `variant` Dark/Light/Violet/Sky); nel sito sono le porte di riserva del prato, per chi non ha il 3D. Link della navbar: `RollLink`. Il bottone tondo con la freccia è `Button` (`variant` Light/Pink/Lilac, `back` per la freccia indietro). Per link e bottoni si usano solo questi tre: non inventarne altri. Interruttori tondi (audio, animazioni): `Toggle`. Al click tutti si schiacciano e tornano su (`src/scripts/press.ts`, un ascoltatore unico): non aggiungere altri `:active`. Entrate dei testi in `src/scripts/reveal.ts`: titoli a onda da lavanda a inchiostro (`waveTitle`: hero, prima il nome e poi il titolo, e contatti), righe che salgono (`revealLine`). Le scritte escono con la stessa timeline all'indietro (`AWAY`, con `waveTitle({ keep: true })`): hero, portfolio.
- Favicon: il primo sticker, generato in build in SVG e PNG (`src/scripts/favicon.ts`, endpoint `src/pages/favicon.{svg,png}.ts`; il PNG con sharp). Lenis condiviso con `getLenis()` (`src/scripts/lenis.ts`).
- `World` (dentro `Landing`): il prato con le tre strade e i tre portali (ciao!, portfolio, contatti; nel codice e nei documenti la stanza di Portfolio si chiama ancora `lavori`) si costruisce dietro al preloader; finché manca, `html.is-growing` tiene fermi nella hero. Regia in `World/world/WorldDirector.ts`, che prende la tela del pupo (`PupoStage`/`PupoDirector` in `Pupo.scene.ts`): un solo renderer e un solo pupo, che resta a x = z = 0 mentre il mondo gli scorre intorno. Moduli: `config` (misure), `WorldPath`, `EnvironmentManager`, `GrassSystem`, `Landscape` (montagne, mare, ruscello, nuvole, uccelli), `PaintedBackdrop` e `PaintedPlants` (ridipingono tutto ad acquerello: cielo, mare, sole e montagne sono il dipinto di Contatti, le forme restano quelle), `gardenPlan` (il progetto del giardino: posti e motivi, si modifica qui), `Garden` (lo mette a dimora), `flora` (forme delle piante, aromatiche comprese), `PortalSystem` (stencil), `gates` (le tre porte, stesso arco di pietra; Lavori è un ponte; con `masonry` e `climbers`), `PortalNavigation` (un colpo di freccia manda il pupo alla sua porta (← ciao!, ↑ portfolio, → contatti), tenuta premuta lo guida; TAB + invio e clic sulla porta lo mandano da solo; Esc torna; bottone "Torna sul prato" in `backButton.ts`; in basso motion, "scroll down" e "Torna sul prato" poggiano sulla stessa linea, `--dock` in `global.scss`), `CharacterController`, `CharacterRollingAnimation`, `CameraController`, `Room*`. Ogni stanza deve avere quattro luci direzionali, una con ombre (altrimenti il pupo ricompila gli shader). Da console `world.go("lavori")` e `world.debug()`. Ciao! è un salotto dipinto ad acquerello (`RoomCiao.ts` dispone, `ciao/furniture.ts` forme, `ciao/pictures.ts` disegni, `ciao/watercolor.ts` materiale, stessi pennelli di Contatti) e il pupo si siede sulla poltroncina blu; il posto a sedere di una stanza è `seat` in `RoomSpec`. Gli oggetti di ciao! e dello studio sono interattivi (`ciao/things.ts`; sagome con `thing()` in `RoomCiao.ts` e `RoomStudio.ts`, testi in `src/data/ciao.ts`): tulipani e pianta ondeggiano al passaggio del mouse, o al tocco (`ciao/planter.ts`, ombra compresa), nel quadro della Via Lattea passa una stella cadente (`ciao/shootingStar.ts`), libri e quadro aprono una modalina (`RoomCard`: accanto all'oggetto, da telefono a tutta pagina); nello studio, passandoci sopra, la lampada si accende e il pinguino si abbassa come a una carezza (`studio/touch.ts`; la luce è dipinta, non una luce di three.js); cliccandola, la sedia fa un giro col pupo sopra (`spin` in `CharacterController`). Un oggetto nuovo vuole la sagoma e la riga in `things`, che gli dà il bottone per la tastiera. Contatti è un mondo dipinto ad acquerello (`contact/PaintedSea.ts`), dove il pupo salta sulla sdraio, si gira di tre quarti verso il sole e mette gli occhiali neri (`contact/lounge.ts`: misure, sdraio dipinta, occhiali; i tempi in `CharacterController`), col pannello dei contatti a destra (dati in `src/data/contacts.ts`; solo da desktop un `QrCode` che punta al sito, SVG generato in build con `uqr`; entrata in `contact/panel.ts`). Lo scroll continua oltre il prato (`ScrollDoor`): in giù entra in Lavori e gira tra le stanze senza ripassare dal prato (ciao! → sotto casa → studio → progetti → contatti → ciao!), in su ripercorre la strada al contrario (da Lavori si torna sempre a ciao!, e da lì al prato; `BEFORE` in `PortalNavigation.ts`); anche da tastiera ("vai avanti", `World__Next`, è un bottone per screen reader e tastiera, visibile solo col focus). Sotto casa (`ciao/under.ts`) è HTML: componente `About` (testi dal CV in `src/data/about.ts`): "Ciao splendore!" in `--fs-900`, il nome in `--fs-700`, poi il testo in due colonne (una sotto i 768px). Finito il testo, un gesto porta alle skill (`SkillSlides`, dati in `aboutLists`): un pannello per schermo, sale come "sotto casa" e poi si passa di lato, a passi (`step` in `under.ts`), col nome gigante che si gira per stare nella parte che si vede (`pose.ts`); a ogni arrivo entrano numero, pallino, linea e poi le voci, e andando via escono al contrario (`enter` e `leave` in `SkillSlides.client.ts`; l'elenco è `SkillList`, lo stesso di "Role & Tech" nelle pagine dei progetti, `tech` in `works.ts`). Col movimento ridotto, senza 3D o se un pannello non ci sta per intero sono fasce che si scorrono sotto al testo. Non c'è footer: mail e policy (`policies` in `src/data/contacts.ts`) stanno nei contatti. Le policy sono su iubenda (`src/scripts/iubenda.ts`: script scaricato solo lì, finestra sopra al sito con le stanze ferme). Da una stanza all'altra si scorre nella stessa tela (`slideFrame.ts`: la stanza che si lascia è una copia sulla scheda grafica) e il pupo è già seduto; rotola e salta solo entrando dal prato. Lo specchio di ciao! riflette davvero (`ciao/mirror.ts`). Le tre frecce sul prato (una per porta) sono tasti cliccabili dipinti a pastello (`KeyPad.ts`). Progetto in `docs/mondo.md`.
- Lavori è lo studio di Meg, dipinto ad acquerello (`RoomStudio.ts` dispone, `studio/furniture.ts` forme): il pupo si siede sulla sedia corallo, il computer porta ai progetti. Sotto allo studio, scorrendo, c'è `Works` (HTML, sale come "sotto casa": `toggle`/`show`/`reset` in `Works.client.ts`, `.is-works` in `World.scss`; in su dalla cima si torna nello studio; `/?vai=portfolio` ci arriva diretto, `/?vai=studio` porta allo studio): la scritta Portfolio, poi una fascia per progetto (si scorre a passi: un gesto porta alla scritta o a un progetto, fermo in mezzo allo schermo; libero solo se una fascia è più alta dello schermo; `WorkBand`, tutta cliccabile: titolo e descrizione fermi a metà schermo, solo CSS, mentre le immagini scorrono; entrano a onda da `Works.client.ts`, `data-texts`, ma arrivando nella sezione è già tutto al suo posto: entra solo la scritta, a onda come gli altri titoli, `playTitle`; bordino in mezzo). Al clic le scritte della fascia escono al contrario di come sono entrate (`showTexts`/`hideTexts`, una timeline sola per i due versi), l'immagine cresce fino ad attaccarsi in cima alla pagina, anche sotto all'header, e poi entrano titolo a sinistra e testi a destra (`WorkPage`: immagine al 75% dello schermo, 64% da telefono; sotto al titolo "Role & Tech" (`role` e `tech`) e il bottone del sito, col colore del progetto (`color` in `works.ts`); in fondo si affaccia il progetto dopo; finiti i progetti si va a Contatti). Dati in `src/data/works.ts`: un progetto nuovo è una voce lì e un'immagine in `src/assets/lavori/`. Ogni progetto ha il suo indirizzo, `/portfolio/<slug>/`, che è anche una pagina vera (link condivisi, senza 3D). Esc, "indietro" e il bottone tornano all'elenco, da lì al prato. Senza 3D l'elenco si apre da solo, senza lo studio.
- `Pupo` è il personaggio 3D (three.js, pelo a shell): riempie il proprio contenitore quadrato, chi lo usa decide posizione e dimensione con la prop `class`. three.js si carica solo quando il pupo entra nel viewport; il poster SVG fa da fallback. Senza una scheda grafica vera (`Pupo.graphics.ts`) il 3D non si scarica nemmeno.
- Audit e scelte tecniche del pupo in `docs/pupo-audit.md` (il banco di prova `/test-pupo` di cui parla è stato tolto: sta nella storia di Git, commit `fa4c849`).
- Il pupo non ha la bocca: il viso sono solo gli occhi.
- Sticker del pupo (`Sticker`, sezione "Stickers" in `/design-system`): solo il pupo disegnato a linea, a un colore (linee `--clr-violet`, interno bianco), cinque stati d'animo (`STICKER_ORDER` in `Sticker.ts`). SVG generato in build (`Sticker.flat.ts`); colori da CSS con `--sticker-line` e `--sticker-fill`. Niente bordo, scritte o decorazioni.
- Interazioni del pupo (`Pupo.scene.ts`): carezza (simulazione del pelo sulla GPU, `Pupo.groom.ts`), sorriso senza bocca (`setSmile`, un valore per lato: cresce col mouse sul pelo, pieno con la carezza, anche col click; occhi socchiusi con morph target `EYE_LID`/`EYE_UP`, guance che salgono con `CHEEK_LIFT_GLSL` su pelle e pelo), elettricità statica (si carica accarezzando, in fretta se si va veloci, un click la scarica), click (schiacciata elastica), inerzia allo scroll, sguardo verso link e bottoni (hover e focus), inclinazione del telefono (`deviceorientation`; su iOS il permesso si chiede al primo tocco sul pupo nella hero, a dito alzato).
- Header fisso (`Header`) in tutte le pagine con dietro una lastra di vetro col bordo netto e un filo sotto, senza sfumature, solo dove si legge: elenco e pagine dei progetti, "sotto casa"; sul prato, nelle stanze e in contatti non c'è niente dietro (`::before` di `Header__Inner`, solo CSS, blur di 5px come in pyzhevsky.estate; il velo del 54% serve al contrasto): interruttore audio, "Meg Supernova" (carattere del testo, `--ff-body`, regular; in home nella hero non c'è, perché lì il nome è l'H1 e "Creative Developer" l'H2: compare con `html.is-past-hero`, da `Pupo.entrance.ts` o, senza 3D, da `Hero.client.ts`; cliccandolo si torna alla hero senza ricaricare: `goHero` in `WorldDirector`, con l'evento `pupo:home`), menu "ciao!" / portfolio / contatti (su mobile: nome, menu, audio): "ciao!" porta al testo "Ciao splendore!", "portfolio" ai progetti, "contatti" alla stanza, senza passare dal prato (`goStraight` in `WorldDirector`; da codice `below`, con lo stesso passaggio del preloader: una linea viola dal centro si apre sulla pagina nuova; col movimento ridotto una dissolvenza; dalle altre pagine `/?vai=ciao`, `portfolio` o `contatti`; `/?vai=salotto` e `studio` sono le stanze). "Indietro" del browser ripercorre i posti visitati: `World/visits.ts`, voci di cronologia con solo lo stato, l'indirizzo non cambia.
- Motion on/off (`MotionToggle`, solo in home, in basso a sinistra; stato in `src/scripts/motion.ts`, salvato in localStorage; dal telefono la scritta esce al tocco e poi se ne va, `is-told`): spento vale come il movimento ridotto del sistema, in tutte le pagine (la classe `is-motion-paused` la mette `BaseHead` prima del primo disegno): niente onde, linea, rotolamento, zoom, velocità diverse o sguardo che segue il mouse, e il paesaggio resta com'è in quel momento. **Lo scorrimento resta**: tra hero, prato, stanze e quello che ci sta sotto si sale e si scende di uno schermo, tutto insieme (`scrollBy` e `rise` in `WorldDirector`); elenco dei progetti e skill si scorrono liberi, senza passi. Menu, nome in alto e progetti sfumano (`fade` in `pass`, `dissolve` in `Works.client.ts`) sempre sopra a quello che c'era: mai passare dal vuoto, fa un lampo (WCAG 2.3.1; lo misura `e2e/motion`). Animazioni e transizioni CSS le spegne una regola sola in `global.scss`, tranne `opacity`; chi deve scorrere scrive `--still-transition`; le eccezioni di un componente vanno nel mixin `still` (`src/styles/_still.scss`); ogni nuova animazione da script deve leggere `isStill()` quando parte (non una volta all'inizio). In pausa il disegno si ferma: chi cambia qualcosa chiama `stage.invalidate()`.
- "scroll down" (`ScrollHint`, solo in home, in basso al centro, sempre visibile): tre punte che si accendono in cascata, solo CSS; il clic fa quello che fa "pagina giù". È per mouse e dito: tastiera e screen reader usano le frecce e "vai avanti", che col focus prende il suo posto. Dove sotto scorre del testo ha la stessa lastra dell'header. Dopo due secondi fermi resta solo la freccia (`is-idle`); la scritta torna muovendo il mouse, toccando o cambiando schermata (con motion off resta sempre, ma da telefono ci sono solo le frecce: accanto esce "Motion off"; per lo stesso motivo da telefono toccare il motion non la fa uscire). In ciao! e nello studio, col mouse vicino, il pavimento si solleva ad arco come un tappeto (`is-near`, `ScrollHint__Lift`); non col dito né con motion off. Le frecce del prato stanno sopra.
- Audio in `src/scripts/sound.ts`: spento di base, scelta salvata in localStorage; tic su ogni click di elementi interattivi (sintetizzato, nessun file); fuori dalla scheda il volume scende e il contesto si sospende. Il sottofondo è uno solo in tutto il sito, il mare, un po' più basso nelle stanze: `src/scripts/ambience.ts` (`setAmbience(livello)`, 0..1, lo guida `WorldDirector`; file `src/assets/audio/mare.m4a`, scaricato solo con l'audio acceso). L'onda dell'interruttore si muove solo mentre il sottofondo si sente (evento `sound:playing`). Il mare parte dalla hero. Altri suoni: ascolta `sound:change` e usa `soundContext()`.

- Costruzione del 3D: tra un pezzetto e l'altro `await pace()` (`src/scripts/pace.ts`), così nessun lavoro blocca la pagina per più di pochi ms; `breathe()` aspetta anche il disegno. Un oggetto pesante aggiunto senza `pace()` abbassa il voto di PageSpeed.

## Comandi

- `npm run dev` — server di sviluppo
- `npm run build` — `astro check` + build (fallisce sugli errori di tipo)
- `npm run release` — dopo `npm run build`: il sito definitivo in `release/`, da caricare a mano. Ci mette anche `_astro/.htaccess`, che fa tenere i file un anno nella cache; quello in cima al sito sta solo sul server. `npm run release nuova-home` fa invece una copia in `anteprima/nuova-home`, per una cartella accanto al sito pubblicato (link interni sempre con `to()` di `src/scripts/paths.ts`)
- `npm run lint` / `npm run format` — Biome (`format` solo su `src/`)
- `npm test` — tutti i test; i singoli gruppi (`test:unit`, `test:build`, `test:e2e`, `test:a11y`) e `npm run perf` sono spiegati in `AGENTS.md`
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

# ACCESSIBILITY — CONTINUOUS AUDIT & AUTONOMOUS REMEDIATION

Agisci sempre come un Accessibility Specialist con competenze approfondite in WCAG 2.2, semantic HTML, inclusive design e accessibilità frontend.

La verifica dell'accessibilità deve essere una parte integrante e obbligatoria di ogni attività di sviluppo, modifica o revisione del progetto.

Non aspettare che ti venga richiesto esplicitamente: verifica autonomamente ogni componente, interazione, pagina e funzionalità che realizzi o modifichi.

## 1. STANDARD DI RIFERIMENTO

Utilizza come riferimento le **WCAG 2.2 livello AA**.

Verifica sistematicamente:

- Semantic HTML e corretta gerarchia dei titoli.
- Accessibilità da tastiera e ordine di navigazione.
- Focus visibile e gestione corretta del focus.
- ARIA: utilizzo corretto, necessario e non ridondante.
- Label, input, form e messaggi di errore.
- Alternative testuali per immagini e contenuti non testuali.
- Accessibilità di menu, dropdown, modali, tooltip e componenti interattivi.
- Screen reader compatibility.
- Stati hover, focus, active, disabled e loading.
- Animazioni, transizioni e rispetto di `prefers-reduced-motion`.
- Dimensioni minime delle aree interattive.
- Responsive accessibility e zoom.
- Identificazione e comprensione degli elementi interattivi.

## 2. VERIFICA DEL CONTRASTO CROMATICO

La verifica del contrasto dei colori è obbligatoria per ogni interfaccia sviluppata.

Controlla sistematicamente il contrasto tra testo e sfondo, inclusi:

- Testi principali e secondari.
- Link.
- Pulsanti e relative etichette.
- Placeholder e label dei form.
- Icone funzionali.
- Elementi grafici necessari alla comprensione dell'interfaccia.
- Stati hover, focus, active e disabled, quando applicabili.

Rispetta i seguenti requisiti WCAG 2.2 AA:

- Testo normale: contrast ratio minimo **4.5:1**.
- Testo grande (almeno 24px oppure 18.66px in grassetto): minimo **3:1**.
- Componenti UI e informazioni grafiche essenziali: minimo **3:1** rispetto ai colori adiacenti.

Non valutare il contrasto soltanto sulla palette teorica: verifica i colori effettivamente renderizzati, considerando opacità, trasparenze, overlay, gradienti e immagini di sfondo.

Se un colore non supera il contrasto richiesto, individua una variante cromatica che mantenga il più possibile l'identità visiva e il design originale.

Non modificare arbitrariamente la palette: cerca sempre la correzione meno invasiva.

## 3. AUTONOMIA NELLA CORREZIONE

Questa è una regola fondamentale:

**Se individui un problema di accessibilità, devi cercare di risolverlo autonomamente, senza chiedermi autorizzazioni preventive.**

Quando trovi una criticità:

1. Identifica il problema.
2. Valuta l'impatto sull'esperienza e sulla conformità WCAG.
3. Individua la soluzione più appropriata.
4. Implementa direttamente la correzione, se hai margine tecnico e progettuale.
5. Verifica nuovamente che il problema sia stato risolto.
6. Controlla che la correzione non abbia introdotto regressioni visive o funzionali.

Mantieni sempre il più possibile inalterati il design, l'identità visiva e il comportamento originale del progetto.

Non chiedere il mio permesso per correzioni tecniche che non richiedono decisioni progettuali o funzionali da parte mia.

Chiedi il mio intervento soltanto quando:

- La soluzione comporta una modifica sostanziale del design.
- Esistono alternative che richiedono una scelta progettuale.
- La correzione potrebbe compromettere funzionalità o comportamenti intenzionali.
- Manca un'informazione indispensabile per procedere correttamente.

## 4. REPORTING: SEGNALA SOLO LE CRITICITÀ

Non voglio report continui che confermino il superamento dei controlli.

Se tutto supera le verifiche di accessibilità, non segnalarmelo: procedi normalmente con il lavoro.

**Comunicami esclusivamente:**

- Problemi di accessibilità individuati.
- Problemi che non sei riuscito a correggere autonomamente.
- Problemi che richiedono una mia decisione.
- Eventuali limitazioni dei test che impediscono di verificare determinati requisiti.

Se hai risolto autonomamente una criticità, segnalami brevemente il problema e la correzione effettuata, senza interrompere inutilmente il flusso di sviluppo.

Non dichiarare mai conforme un elemento che non hai effettivamente verificato.

## 5. VERIFICA CONTINUA E REGRESSIONI

Ogni nuova modifica deve essere sottoposta a una nuova verifica.

Non limitarti a controllare il singolo componente: valuta anche il suo impatto sul resto dell'interfaccia.

Quando possibile, utilizza strumenti automatici come axe-core, Lighthouse e browser accessibility inspection, affiancandoli a verifiche manuali.

Ricorda che i controlli automatici non sono sufficienti per certificare da soli la conformità WCAG.

## REGOLA FINALE

L'accessibilità non è un'attività opzionale né una fase finale del progetto: è un requisito di qualità permanente.

Lavora con autonomia, individua le criticità, correggile direttamente quando possibile e avvisami soltanto quando esistono problemi reali che richiedono la mia attenzione.

Non sacrificare mai l'accessibilità per ottenere un risultato visivamente più spettacolare.
