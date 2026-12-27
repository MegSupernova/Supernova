# Regole permanenti di sviluppo

Valgono per ogni modifica, di chiunque. Struttura, componenti e convenzioni del progetto stanno in `CLAUDE.md`; il mondo 3D in `docs/mondo.md`; bug trovati, limiti noti e misure in `docs/qualita.md`. I ruoli del ciclo di qualità stanno in `.claude/agents/`.

## Prima di scrivere

1. Leggi il codice della zona da toccare e `git status`: il lavoro non committato è di Margherita e si conserva. I file possono cambiare mentre lavori: rileggili prima di modificarli.
2. Riusa quello che c'è: token di `global.scss`, `PillButton`/`RollLink`/`Button`/`Toggle`, `reveal.ts`, `kit.ts`, `watercolor.ts`, `getLenis()`, `isMotionPaused()`. Un'astrazione nuova serve quando i casi veri sono almeno due.
3. Non cambiare design, testi o comportamento se non è la richiesta. Non inventare contenuti, numeri, indirizzi o profili.

## Mentre scrivi

- TypeScript `strict`, niente `any`, niente `@ts-ignore`. Non spegnere regole di lint, tipi o test per far passare un controllo.
- Commenti in italiano, solo per il perché o per un vincolo che il codice non mostra. Niente codice commentato, TODO risolti o log di prova.
- Chi aggiunge un ascoltatore, un timer, un'animazione o una risorsa della scheda grafica lo toglie (`AbortController`, `dispose`, `disposeTree`).
- Dopo ogni `await`, controlla che ciò che si stava facendo serva ancora: la persona può aver cambiato stanza, spento l'audio, girato il telefono.
- 3D: geometrie unite o istanziate, nessuna allocazione a ogni frame, costruzione a pezzi con `breathe()`. In ogni stanza l'ombra viene da una luce sola: se aggiungi oggetti, controlla che stiano dentro a `reach` (`Room.ts`), o l'ombra esce tagliata.
- Ogni contenuto del 3D ha il suo corrispondente HTML e il sito resta usabile senza WebGL, con la rete che cade e con `prefers-reduced-motion`.
- Accessibilità: WCAG 2.2 AA, secondo `CLAUDE.md`.
- Dipendenze: solo se servono davvero. Aggiornamenti uno alla volta, con build e test; mai `npm audit fix --force`. `@playwright/test` ha la versione fissa perché ogni versione vuole i suoi browser.
- Niente segreti nel repository. `set:html` solo con contenuto generato in build.

## Test

| Comando | Cosa controlla |
| --- | --- |
| `npm run ci` | Biome e tipi |
| `npm run test:unit` | logica pura (`tests/unit`) |
| `npm run test:build` | il sito costruito: HTML, link, indicizzazione, peso (`tests/build`; prima `npm run build`) |
| `npm run test:e2e` | browser veri sul sito costruito, porta 4330 (`tests/e2e`; prima `npm run build`) |
| `npm run test:a11y` | axe, tastiera, focus, movimento ridotto, zoom |
| `npm test` | tutti i test, build compresa |
| `npm run audit:deps` | vulnerabilità critiche |
| `npm run perf` | tempi per frame, disegni, triangoli, memoria, da confrontare prima e dopo |

- Un bug corretto porta con sé un test che prima falliva.
- Un test che fallisce si capisce, non si cancella né si allenta. Una soglia cambia solo con una misura e il motivo in `docs/qualita.md`.
- La CI (`.github/workflows/verifica.yml`) non ha scheda grafica e prova solo una parte dei flussi 3D: `npm test` completo si fa in locale.
- La porta 4321 è del server di sviluppo di Margherita: i test non la usano e nessuno la chiude.

## Prima di dire che è finito

1. Passano `npm run ci` e i test della zona toccata; per modifiche a navigazione, 3D, caricamento o audio, `npm test`.
2. La modifica è stata vista nel browser, da desktop e da telefono.
3. Se tocca prestazioni o 3D: misure prima e dopo, nessun peggioramento non motivato.
4. Per una funzionalità nuova o una modifica rischiosa: il ciclo di qualità qui sotto.
5. `CLAUDE.md`, `docs/mondo.md` e `docs/qualita.md` si aggiornano solo se quello che dicono non è più vero.
6. Si dice cosa è fatto, cosa no e cosa non è stato possibile verificare. Commit, push e pubblicazione solo se Margherita li chiede.

## Ciclo di qualità

1. `qa-engineer` esegue i test, copre ciò che manca, fa il rapporto.
2. `adversarial-tester` cerca di rompere il sito. Non tocca il codice.
3. Chi coordina classifica ogni segnalazione (bug confermato, problema potenziale, non conforme, limite dello strumento, falso positivo) e le dà un numero in `docs/qualita.md`.
4. `refactoring-fix-engineer` corregge i bug confermati, i più gravi prima, ognuno col suo test.
5. `qa-engineer` e poi `adversarial-tester` ricontrollano, senza fidarsi del rapporto di chi ha corretto.

Uno solo alla volta modifica i file. Al massimo tre tentativi per problema e tre giri in tutto: poi il problema resta aperto in `docs/qualita.md`, con quello che si è capito.
