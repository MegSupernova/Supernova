# Il mondo del pupo

Il prato è già nella sezione sotto la hero e il pupo ci cade sopra. Quando è a terra compaiono tre portali. Si sceglie una porta, il pupo ci rotola dentro, la camera lo segue. Codice in `src/components/World/`.

## 1. Scena di partenza

- La caduta (`Pupo.fall.ts`) lavora in pixel della pagina: sposta e rimpicciolisce il riquadro del pupo con una trasformazione CSS. A terra il corpo è alto circa il 44% dello schermo, di fronte, col contatto all'84% dell'altezza.
- La camera del pupo ha 26° di campo e guarda un riquadro quadrato. Quattro luci direzionali, una con ombre.
- Pelo, sguardo e schiacciamento a terra sono scritti per un corpo che sta a x = z = 0.

## 2. Spazio

Unità: 1 = raggio del pupo. Origine nel punto di atterraggio, portali a z negativa.

|          | Schermi larghi                  | Verticali              |
| -------- | ------------------------------- | ---------------------- |
| Ciao!   | x −8,2 · z −7,6 · girato di 29° | x −3,55 · z −5,2 · 17° |
| Lavori   | x 0 · z −12,5                   | x 0 · z −15, più alto  |
| Contatti | x 8,2 · z −7,6 · −29°           | x 3,55 · z −5,2 · −17° |

Le misure sono in `world/config.ts`. Sotto il rapporto 1:1 si usa la disposizione verticale.

## 3. Concept

- **Ciao!** Una casetta ad arco, rosa. Dentro: scrivania, pizza Rossini (uovo sodo e maionese), Mac, macchina fotografica, fiori.
- **Lavori** Tre cornici sfalsate, come revisioni dello stesso foglio. Dentro, un limbo da studio con PORTFOLIO in lettere vere (MuseoModerno ExtraBold). Dalla reference Behance viene l'idea dell'oggetto-personaggio al posto della prima o e dei pochi accenti di colore su lettere nere; il pupino è estruso con lo stesso spessore e la stessa linea di base delle lettere.
- **Contatti** Un fumetto con la codina. Dentro, un mare dipinto (capitolo 4).

Linguaggio comune: superfici opache come argilla, spigoli smussati, palette del pupo, luce calda da sinistra.

### Il giardino sul mare

Intorno al prato c'è un paesaggio illustrato: montagne tonde a sinistra, una cala con la spiaggia a destra, un ruscello, nuvole e ogni tanto uno stormo.

- **`Landscape.ts`** Montagne (quattro quinte ad arco, sfumate verso il colore dell'orizzonte), boschetti, mare, ruscello, nuvole, uccelli. La linea di costa è una curva sola, `shoreX`, uguale nel terreno e negli shader (`SHORE_GLSL`): cambiandone una va cambiata l'altra.
- **`gardenPlan.ts`** Il progetto del giardino: solo posti e misure, con il motivo di ogni gruppo, in due versioni (larga e verticale). L'idea: a sinistra, verso le colline, è riparato (alberi, foglie larghe, spighe alte); a destra, verso il mare, è sole e sabbia (rosmarino, un'aiuola di fiori colorati, erbe basse, vista aperta). Il prato al centro resta vuoto per il pupo; le margherite sono sparse in modo uniforme su tutta l'erba (`daisies.gap`), i tulipani seguono le due strade laterali (`tulipRows`: rosa chiaro e scuro alternati verso ciao!, rossi e gialli verso contatti, nessuno verso il Portfolio), la lavanda è sparsa davanti al Portfolio. Per spostare una pianta si cambia qui.
- **`Garden.ts`** Mette a dimora il progetto. Dentro ai gruppi il caso decide solo le piccole differenze. Sotto le piante a cuscino (`footprints`) non crescono né erba né fiori.
- **`flora.ts`** Le forme. `aTint` dice quali vertici prendono il colore dell'istanza. Il vento è lo stesso dell'erba.
- Il cielo azzurro è CSS (`.Landing::before`), acceso da `--sky` quando il pupo è a terra. Un velo chiaro tiene leggibile l'header.
- Movimento ridotto: mare, ruscello, piante e nuvole fermi, niente uccelli. Dispositivi deboli: meno foglie, maglie più larghe, niente ombre dai fiori.
- Costo misurato su M2 Pro a 1440×900, densità 2: circa 1,5 ms a frame in più.

## 4. Contatti: il mondo dipinto

Oltre la porta gialla non c'è una stanza ma un altro mondo, in stile acquerello: colori soffusi che si sciolgono, bordi sfocati, grana fine. Il pupo resta in 3D, con una luce più morbida, e si ferma a sinistra.

`world/contact/PaintedSea.ts` dipinge cielo, acqua e riva in un solo shader: per ogni pixel segue lo sguardo fino al cielo o al piano `y = 0`. L'orizzonte sta quindi all'altezza degli occhi e la riva è la stessa curva del prato (`SHORE_GLSL`), nello stesso punto: guardando dalla porta il mare vero continua in quello dipinto. I colori (`PAINT`) sono già quelli dello schermo, senza luci né tone mapping. L'ombra del pupo è una macchia blu dipinta sulla sabbia.

Il pannello è HTML (`World__Panel--Contact` in `World.astro`), semitrasparente: dietro si vedono il mare e il sole. Dentro ci sono la frase, l'email e i social (`RollLink`, dati in `src/data/contacts.ts`) e "Torna sul prato" (`Button`, variante `Lilac`).

Entrata (`contact/panel.ts`), quando lo schermo è tutto nella stanza (`is-arrived`):

- lo sfondo si scopre da destra verso sinistra in 1,5 s (`clip-path`, `power2.inOut`), dal basso sugli schermi verticali
- il titolo entra a onda, lettera per lettera, da lavanda a inchiostro (`data-title`, `waveTitle`)
- nome ed email salgono una riga dopo l'altra (`data-rise`, `revealLine`), poi i social uno per volta (`data-rise="next"`) e il bottone. Le due entrate sono in `src/scripts/reveal.ts`, riusabili

Il pupo resta sempre intero fuori dal pannello, anche ruotando il telefono: `clearSheet` in `WorldDirector.ts` ne legge le misure e, se serve, sposta e rimpicciolisce la scena. Da telefono "Torna sul prato" è piccolo, solo con la freccia.

All'uscita si richiude.

Il pupo si ferma, salta sulla sdraio (un po' più in là, verso il mare), si gira di tre quarti verso il sole, si appoggia e mette gli occhiali neri; uscendo li toglie, scende e riparte. Misure e forme in `contact/lounge.ts` (`LOUNGE`), tempi in `CharacterController` (`sit`, `shades`). La sdraio usa gli stessi colori, velature e grana del mare (`BRUSH_GLSL` in `PaintedSea.ts`) e la sua ombra è dipinta nella sabbia: si vedono insieme già dalla porta. Con il movimento ridotto compare e basta.

## 5. Navigazione e movimento

- Le frecce, tenute premute, portano il pupo: sinistra verso Ciao!, su verso Lavori, destra verso Contatti. Per strada la freccia opposta (o giù) torna indietro; lasciandole il pupo si ferma dov'è. Passata la soglia entra da solo; nella stanza la freccia giù fa uscire.
- Alternativa senza tenere premuto: TAB sulle porte e INVIO o SPAZIO, un clic o un tocco sulla porta, le voci del menu. I bottoni HTML sono appoggiati sulle aperture.
- Stati del pupo (`CharacterController`): `meadow`, `driving` (frecce), `turning`, `rolling`, `inside`, `leaving`. Confermata la porta va da solo.
- Il rotolamento è strada diviso raggio, con giri interi sul percorso: nessuno slittamento e arrivo dritto.
- Lo scroll continua oltre il prato (`ScrollDoor.ts`): ancora in giù si entra in Lavori, in su da una stanza si esce. Conta un gesto deciso, non lo slancio di quello precedente; chi si ferma sul prato sceglie la porta che vuole.
- Il menu segna la stanza con un pallino lavanda (evento `world:place`, `aria-current`).
- In viaggio e nelle stanze la pagina è ferma. Si esce con "Torna sul prato" o Esc.
- Dal menu, stando nella hero, parte la stessa caduta dello scroll (evento `pupo:drop`).
- Movimento ridotto: le frecce spostano solo il focus tra le porte; niente viaggio, si cambia stanza con una dissolvenza.
- Senza WebGL: tre pillole che aprono il testo della stanza.

## 6. Scelte tecniche

- **Una tela, un pupo.** Appena si lascia la hero la tela passa dal riquadro del pupo a tutto lo schermo, e il pupo resta sullo stesso pixel.
- **Due proiezioni in aria.** Durante la caduta il prato è disegnato come si vedrà all'atterraggio, il pupo con la proiezione del suo riquadro. Il punto di vista è lo stesso, quindi la profondità è comune; a terra le due proiezioni coincidono.
- **Ridimensionare senza lampi.** Cambiare misura svuota la tela: `Pupo.scene.ts` lo fa solo dentro il frame, subito prima di ridisegnare. Se cambia la disposizione (da larga ad alta), il mondo nuovo si prepara da parte e prende il posto del vecchio quando è pronto (`relayout` in `WorldDirector.ts`).
- **Origine mobile.** Il pupo resta a x = z = 0, il mondo gli scorre intorno: pelo, sguardo e contatto non cambiano.
- **Aperture vere.** Due maschere sulla soglia scrivono lo stencil e azzerano la profondità, poi si disegna la stanza. L'interno può essere più grande della facciata.
- **Una `THREE.Scene` per stanza**, solo per avere luci proprie. Stesso spazio, stessa camera. Il numero di luci è uguale ovunque, così il pupo non ricompila gli shader passando.
- **Dettaglio progressivo.** Gli elementi secondari si accendono avvicinandosi. Le ombre delle stanze sono ferme finché il pupo non arriva. Dentro si disegna solo la stanza.
- **Niente modelli da scaricare.** Tutto è procedurale; le lettere vengono da `world/letters.json`, contorni estratti dal font. Per questo GLB, Draco e KTX2 non servono.
- A ogni caricamento si parte dalla hero, quindi il preloader non aspetta il prato: si prepara dietro, subito dopo il pupo. Se non è pronto quando si entra, `html.is-growing` tiene fermo lo scroll fino all'evento `world:grown` (il pupo non cade mai nel vuoto). Portali e stanze si costruiscono dopo l'ingresso, uno per volta.

## 7. Prossimi passi

- Contatti: provare su un telefono vero.
- Lavori: proseguire con lo scroll verso i progetti, a partire da `view` in `RoomPortfolio.ts`.
