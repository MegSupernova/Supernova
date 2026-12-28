# Qualità: bug, limiti, misure

Registro del ciclo descritto in `AGENTS.md`. Una riga per problema, con il test che lo tiene chiuso.

## Problemi

| N. | Trovato da | Problema | Gravità | Stato | Test |
| --- | --- | --- | --- | --- | --- |
| 1 | Margherita | ciao!: l'ombra del quadro finiva a metà. La mappa d'ombra copriva ±8 unità e il quadro era sul bordo; ora si misura sulla stanza (`reach`) | media | corretto | `unit/world`: riquadro delle ombre |
| 2 | audit | Se il mondo 3D non si scaricava o non si costruiva, il menu non rispondeva più | alta | corretto | `e2e/guasti`: "non si scarica", "non si costruiscono" |
| 3 | audit | Audio spento mentre il contesto stava ripartendo: il sottofondo tornava a sentirsi | media | corretto | `e2e/guasti`: "audio acceso e spento" |
| 4 | qa-engineer | `/?vai=stanza` senza 3D restava nella hero | media | corretto | `e2e/guasti`: "un link a una stanza…" (due casi) |
| 5 | qa-engineer | Errore dopo la costruzione delle stanze: `open` restava vero e il menu parlava a un mondo smontato (letto nel codice) | media | corretto | `e2e/guasti`: "un errore a stanze costruite" |
| 6 | adversarial-tester | Contatti a zoom 400% (320×256): pannello a metà schermo, testi tagliati e sotto ai bottoni (WCAG 1.4.10) | alta | corretto: sotto i 600 px, in orizzontale, il pannello prende tutto lo schermo | `e2e/accessibilita`: "contatti a …" (quattro misure) |
| 7 | adversarial-tester | Esc da sotto casa: il focus si perdeva su `body` (WCAG 2.4.3) | media | corretto, anche per "vai avanti" nelle altre stanze | `e2e/accessibilita`: "Esc da sotto casa", "Esc da vai avanti" |
| 8 | adversarial-tester | File del 3D appeso, né errore né risposta: menu muto | media | corretto: dopo 15 s senza risposta (`withLimit`) si passa ai testi, e ciò che arriva tardi si scarta | `e2e/guasti`: "resta appeso" (tre file), "solo lento"; `unit/loading` |
| 9 | adversarial-tester | `closing` poteva restare vero col disegno fermo (movimento ridotto, pausa): menu morto | bassa | corretto | `e2e/guasti`: "tornati alla hero il menu risponde ancora" |
| 10 | adversarial-tester | Menu cliccato durante il ritorno alla hero: scelta persa | bassa | corretto | `e2e/guasti`: "una scelta fatta mentre si torna alla hero" |
| 11 | refactoring-fix-engineer | Contesto WebGL perso e mai ritrovato: tela vuota, nessun testo | media | corretto: dopo 5 s (a scheda visibile) restano il disegno del pupo e i testi | `e2e/guasti`: "perso per sempre" |
| 12 | refactoring-fix-engineer | Senza 3D i riquadri dei testi si tagliavano: in ciao! il testo della stanza finiva sotto a "Ciao splendore!", e su finestre basse il fondo non si raggiungeva (WCAG 1.4.10) | media | corretto: i testi di ciao! scorrono in un solo foglio a tutto schermo, Contatti dentro al suo riquadro | `e2e/lavori`: "i testi di ciao! e contatti si leggono fino in fondo" (3) |
| 13 | refactoring-fix-engineer | Se il 3D si rompeva a metà di un passaggio dal menu si apriva il testo della stanza lasciata | bassa | corretto (`here` in `World.client.ts`) | nessuno: 220 ms, non si riproduce in modo stabile |
| 14 | sviluppo Lavori | `Button` azzurro: freccia bianca a 1,8:1 sul fondo (WCAG 1.4.11) | media | corretto: freccia scura, come rosa e lavanda | a vista |
| 15 | qa-engineer | Ricaricando dentro a un progetto, "indietro" cambiava l'indirizzo ma non la pagina | alta | corretto: la pagina del progetto ricarica al `popstate` | `e2e/lavori`: "ricaricando dentro a un progetto…" |
| 16 | qa-engineer | Doppio clic (o due Esc) su "Torna ai lavori": si finiva sul prato, o fuori dal sito | bassa | corretto | `e2e/lavori`: "doppio clic su Torna ai lavori…" |
| 17 | adversarial-tester | Riaprendo un progetto già chiuso, i testi e la fascia del progetto dopo restavano invisibili | alta | corretto (`settle` in `Works.client.ts`) | `e2e/lavori`: "riaprendo un progetto si vede tutto…" |
| 18 | adversarial-tester | 3D perso dopo aver chiuso un progetto: "avanti" cambiava solo l'indirizzo | bassa | corretto | `e2e/lavori`: "3D perso dopo un progetto…" |
| 19 | adversarial-tester | Home e Fine senza effetto nei testi a tutto schermo | bassa | corretto | `e2e/lavori`: "Fine e Inizio…" |
| 20 | test | Col mondo pronto prima dell'ingresso, un errore al primo passaggio verso una stanza lasciava il menu muto (il guasto n. 5, per un'altra strada) | media | corretto: `go` in `World.client.ts` chiama il mondo direttamente e, se si rompe, passa ai testi | `e2e/guasti`: "un errore a stanze costruite" |
| 21 | test | Contatti a zoom 400%: il bottone con la freccia, ora più grande, copriva mail e link (WCAG 2.4.11) | media | corretto: la riga in basso è alta quanto il bottone | `e2e/accessibilita`: "contatti a …" |
| 22 | sviluppo Lavori | Dal menu si tornava in Lavori mentre il pupo ne stava uscendo: a fine passaggio la stanza restava vuota | media | corretto (`slide` in `PortalNavigation.ts`, `show` in `Works.client.ts`) | `e2e/lavori`: "uscendo e ripensandoci a metà strada…" |
| 23 | controllo a mano | In fondo a un progetto, da desktop, il titolo del progetto dopo non si vedeva | media | corretto: i testi stanno in cima alla fascia (`WorkBand--Next`) | `e2e/lavori`: "in fondo a un progetto si continua col prossimo" |
| 24 | controllo a mano | Telefono in orizzontale: le frecce coprivano il pupo | bassa | corretto: stanno a sinistra | `e2e/flussi`: "telefono in orizzontale" |
| 25 | Margherita | Il ruscello spariva sotto terra dietro al ponte: il letto si scavava solo oltre i 17 m dal centro. Si vedeva dalla finestra dello studio | bassa | corretto (`height` in `EnvironmentManager.ts`) | `unit/world`: "scorre scoperto, anche dietro al ponte" |
| 26 | controllo a mano | L'inerzia di uno scroll forte, arrivata a singhiozzo, valeva una seconda spinta: si saltava un progetto | bassa | corretto: una spinta che cala è nuova solo dopo 300 ms (`ScrollDoor.ts`) | `unit/scrollDoor`: "l'inerzia che arriva a singhiozzo…" |

## Limiti noti

- **Dipendenze**: Astro 7 (24 dicembre 2026), `npm audit` senza avvisi. Vuole Node 22.23.4 o più recente.
  - `overrides` in `package.json`: `svgo` 4.1 chiede ancora versioni vulnerabili di `css-select` e `css-what`, qui portate a quelle corrette (stesso risultato sugli SVG del sito). Si toglie quando `svgo` si aggiorna.
  - `compressHTML: true` in `astro.config.mjs`: il valore nuovo di Astro 7 toglie gli spazi tra elementi in linea su righe diverse.
  - `--ignore-lock` in `playwright.config.ts`: lanciato da un agente, `astro preview` va in sottofondo e i test non partono.
  - I pezzi di JavaScript hanno nomi nuovi (`three.core` al posto di `three.module`): `tests/build` controlla quelli che `e2e/guasti` blocca.
  - Fermi di proposito: `typescript` 5 (`@astrojs/check` arriva alla 6), `sass` 1, `@playwright/test`.
- **Intestazioni di sicurezza** (CSP, HSTS…): dipendono da dove si pubblica il sito, e nel repository non c'è una configurazione.
- **Firefox** di Playwright 1.62 non parte su macOS 27: è previsto solo in CI, su Linux.
- **CI**: senza scheda grafica, prova un gruppo ridotto di flussi.
- **axe** non misura il contrasto dei testi sopra alla tela 3D: si guarda a mano.
- Mai provato qui: telefoni veri, Safari vero, screen reader.
- **Lavori**: lasciando dal menu un progetto aperto resta una voce doppia nella cronologia, e un "indietro" va a vuoto.

## Misure del 24 dicembre 2026

Stesso computer, sito costruito. Lighthouse sulla home: "prima" una prova sola, "dopo" la mediana di tre.

| | Prima | Dopo |
| --- | --- | --- |
| Lighthouse desktop, prestazioni | 70 | 100 |
| Lighthouse telefono, prestazioni | 68 | 88 |
| Blocco del thread (TBT), desktop / telefono | 1290 / 1200 ms | 50 / 470 ms |
| Contenuto principale (LCP), telefono | 3,0 s | 0,9 s |
| JavaScript in tutto (gzip) | 265,9 KB | 265,7 KB |

Per frame (`npm run perf`), 24 dicembre: hero 4,6 ms, prato 3,8 (2,4 milioni di triangoli), ciao! 2,8, contatti 2,5.

26 dicembre, con porte e stanze costruite prima della caduta e il pupo nella O: hero 3,9 ms, prato 4,2 (2,6 milioni), ciao! 2,8, lavori 2,6, contatti 2,7. Lavori ora disegna il pupo finché si vede la scritta; scorsa via, la tela è ferma.
