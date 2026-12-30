# Il mondo del pupo

Hero e prato stanno nello stesso schermo. Scendendo il prato nasce intorno al pupo come una macchia di acquerello, con le tre porte, e il pupo ci rotola dentro. Si sceglie una porta, il pupo ci entra, la camera lo segue. Codice in `src/components/World/`.

## 1. Scena di partenza

- L'entrata (`Pupo.entrance.ts`) non scorre la pagina: dà un numero da 0 (hero) a 1 (prato), che guida la macchia (`world/bloom.ts`), la strada del pupo (`approach` in `CharacterController.ts`, un giro intero) e la camera, dal riquadro del pupo a tutto lo schermo.
- La camera del pupo ha 26° di campo e guarda un riquadro quadrato. Quattro luci direzionali, una con ombre.
- Pelo, sguardo e schiacciamento a terra sono scritti per un corpo che sta a x = z = 0.

## 2. Spazio

Unità: 1 = raggio del pupo. Origine nel punto in cui il pupo si ferma sul prato, portali a z negativa.

|          | Schermi larghi                  | Verticali              |
| -------- | ------------------------------- | ---------------------- |
| Ciao!    | x −8,2 · z −7,6 · girato di 29° | x −3,55 · z −5,2 · 17° |
| Lavori   | x 0 · z −12,5                   | x 0 · z −15, più alto  |
| Contatti | x 8,2 · z −7,6 · −29°           | x 3,55 · z −5,2 · −17° |

Le misure sono in `world/config.ts`. Sotto il rapporto 1:1 si usa la disposizione verticale.

## 3. Concept

Il prato è dipinto ad acquerello, come le stanze: terreno, erba, fiori, alberi, porte e ruscello tengono forme e movimenti, e `PaintedPlants.ts` ne cambia i colori; cielo, mare, sole e montagne sono il dipinto di Contatti visto da qui (`PaintedBackdrop.ts`). Per chi visita la stanza Lavori si chiama "portfolio" (menu, bottoni, indirizzi).

Le tre porte sono la stessa architettura (`arcade` in `world/gates.ts`): due colonne, un giro di conci grandi bordato da uno sottile, pietra chiara ed edera. Il corpo di malta arriva fin sotto al giro sottile, così tra le pietre non si vede mai il fondo. Pietre in `masonry.ts`, foglie e fiori in `climbers.ts`, mossi dallo stesso vento del prato. In hover le porte non si ingrandiscono.

- **Ciao!** L'arco di pietra, coi fiori bianchi. Dentro, il salotto di Meg dipinto ad acquerello (sezione qui sotto).
- **Lavori** Lo stesso arco, più largo, dentro a un ponte con due staccionate: si passa sotto. Dentro, lo studio di Meg (sezione qui sotto); scorrendo, sotto, ci sono i progetti (`Works`).
- **Contatti** L'arco di pietra, con la buganvillea. Dentro, un mare dipinto (capitolo 4).

Linguaggio comune: superfici opache come argilla, spigoli smussati, palette del pupo, luce calda da sinistra.

### Ciao!: il salotto dipinto

Poltroncina blu di palle schiacciate una sull'altra, con dietro lo specchio ondulato, cubo giallo con vaso e tulipani, finestra sulle montagne, pianta nel vaso, quadro della Via Lattea, cassapanca rosa (lampada a fungo, lumino, macchina fotografica, foto di famiglia, palla da discoteca), due mensole di libri sulla parete di destra (sempre in vista, anche su tablet), tavolino a scacchi lavanda col piattino, tappeto a macchie. Il pupo rotola dentro e salta sul divanetto.

- **`RoomCiao.ts`** Dispone i mobili: `WIDE` per gli schermi larghi, `TALL` per quelli verticali. Per spostare qualcosa si cambia lì.
- **`ciao/furniture.ts`** Le forme, un oggetto per funzione. **`ciao/pictures.ts`** Tappeto, foto, quadri, vista dalla finestra e scacchi, disegnati su canvas.
- **`ciao/watercolor.ts`** Il materiale: colori, velature e grana sono quelli del mare di Contatti (`BRUSH_GLSL` in `PaintedSea.ts`), più le ombre portate della stanza stese come velature lilla. Le velature si adattano alla misura di ogni pezzo. Per i disegni, `bleed` dice quanto si sciolgono i bordi.
- Lo specchio riflette davvero (`ciao/mirror.ts`): prima della stanza si ridisegna la stessa scena da una camera capovolta, solo nel riquadro dello specchio. Un oggetto nuovo si riflette da solo. A camera ferma si aggiorna un fotogramma su tre e il pelo ha meno gusci, perché costa. Fuori dalla stanza il vetro mostra solo cielo. Ciò che esiste solo di là (la parete dietro alla camera) sta nel livello `BEYOND`.
- Gli oggetti che rispondono al clic sono in `ciao/things.ts` (vedi CLAUDE.md); testi in `src/data/ciao.ts`, modalina `RoomCard`.
- Il salto è una parabola a passo costante: col divanetto resta staccata dalle palle davanti fino all'ultimo. Cambiando misure al divanetto va ricontrollata l'altezza (`hop`).
- Il posto a sedere è `seat` in `RoomSpec` (punto, altezza, verso, salto, occhiali): lo usano sia il divanetto sia la sdraio di Contatti.

### Lavori: lo studio dipinto

Libreria viola ad angolo (due moduli da due colonne) con pochi oggetti, accanto la scrivania con portatile e schermo, il mobile di pino sul muro di destra (pinguino di peluche, candela, scatole, anelli) con sopra una mensola ad arco verde salvia (un pothos che scende e una pianta grassa), la finestra, che mostra una fotografia del paesaggio vero scattata quando si costruiscono le stanze (`studio/outlook.ts`), il globo a righe appeso al soffitto e la sedia corallo su cui salta il pupo.

- **`RoomStudio.ts`** Dispone, come `RoomCiao.ts`: `WIDE` e `TALL`. Sui telefoni la finestra sta sopra alla scrivania.
- **`studio/furniture.ts`** Le forme. Il materiale è quello di ciao!.

### Il giardino sul mare

Intorno al prato c'è un paesaggio illustrato: montagne tonde a sinistra, una cala con la spiaggia a destra, un ruscello e ogni tanto uno stormo.

- **`Landscape.ts`** Montagne (quattro quinte ad arco, sfumate verso il colore dell'orizzonte; neve sulle due più alte, nello shader), mare, ruscello, nuvole, uccelli. Montagne, mare e nuvole non si vedono più: il dipinto prende da qui il profilo delle cime e ne nasconde le forme. La linea di costa è una curva sola, `shoreX`, uguale nel terreno e negli shader (`SHORE_GLSL`): cambiandone una va cambiata l'altra.
- **`gardenPlan.ts`** Il progetto del giardino: solo posti e misure, con il motivo di ogni gruppo, in due versioni (larga e verticale). L'idea: pochi elementi. Margherite e tulipani sparsi insieme, in modo uniforme, su tutta l'erba (`meadow`: `gap` la distanza, `tulips` quanti sono tulipani, un po' meno della metà), un rosmarino per lato davanti al ponte, cespugli ai fianchi, due alberi a sinistra e un pino sulla spiaggia. Nessuna pianta sta in acqua (lo controlla `tests/unit/world.test.ts`). Per spostare una pianta si cambia qui.
- **`Garden.ts`** Mette a dimora il progetto. Dentro ai gruppi il caso decide solo le piccole differenze. Sotto le piante a cuscino (`footprints`) non crescono né erba né fiori.
- **`flora.ts`** Le forme. `aTint` dice quali vertici prendono il colore dell'istanza. Il vento è lo stesso dell'erba.
- Il cielo dipinto in alto sfuma in una carta crema.
- Movimento ridotto: mare, ruscello, piante e nuvole fermi, niente uccelli. Dispositivi deboli: meno foglie, maglie più larghe, niente ombre dai fiori.
- Costo misurato su M2 Pro a 1440×900, densità 2: circa 1,5 ms a frame in più.

## 4. Contatti: il mondo dipinto

Oltre la porta gialla non c'è una stanza ma un altro mondo, in stile acquerello: colori soffusi che si sciolgono, bordi sfocati, grana fine. Il pupo resta in 3D, con una luce più morbida, e si ferma a sinistra.

`world/contact/PaintedSea.ts` dipinge cielo, acqua e riva in un solo shader: per ogni pixel segue lo sguardo fino al cielo o al piano `y = 0`. L'orizzonte sta quindi all'altezza degli occhi e la riva è la stessa curva del prato (`SHORE_GLSL`), nello stesso punto: guardando dalla porta il mare vero continua in quello dipinto. I colori (`PAINT`) sono già quelli dello schermo, senza luci né tone mapping. L'ombra del pupo è una macchia blu dipinta sulla sabbia.

Il pannello è HTML (`World__Panel--Contact` in `World.astro`), semitrasparente: dietro si vedono il mare e il sole. Dentro ci sono la frase, l'email e i social (`RollLink`, dati in `src/data/contacts.ts`), più il QR code da desktop.

Entrata (`contact/panel.ts`), quando lo schermo è tutto nella stanza (`is-arrived`):

- lo sfondo si scopre da destra verso sinistra in 1,5 s (`clip-path`, `power2.inOut`), dal basso sugli schermi verticali
- il titolo entra a onda, lettera per lettera, da lavanda a inchiostro (`data-title`, `waveTitle`)
- nome ed email salgono una riga dopo l'altra (`data-rise`, `revealLine`), poi i social uno per volta (`data-rise="next"`) e il bottone. Le due entrate sono in `src/scripts/reveal.ts`, riusabili

Il pupo resta sempre intero fuori dal pannello, anche ruotando il telefono: `clearSheet` in `WorldDirector.ts` ne legge le misure e, se serve, sposta e rimpicciolisce la scena. Fanno eccezione le finestre orizzontali più strette di 600 px (zoom al 400%): lì il pannello copre tutto. Da telefono "Torna sul prato" è piccolo, solo con la freccia.

All'uscita si richiude.

Il pupo si ferma, salta sulla sdraio (un po' più in là, verso il mare), si gira di tre quarti verso il sole, si appoggia e mette gli occhiali neri; uscendo li toglie, scende e riparte. Arrivando da un'altra stanza o dal menu è già lì, seduto, come sulla poltroncina di ciao! (`place` in `CharacterController.ts`); il salto resta per chi entra dalla porta. Misure e forme in `contact/lounge.ts` (`LOUNGE`), tempi in `CharacterController` (`sit`, `shades`). La sdraio usa gli stessi colori, velature e grana del mare (`BRUSH_GLSL` in `PaintedSea.ts`) e la sua ombra è dipinta nella sabbia: si vedono insieme già dalla porta. Con il movimento ridotto compare e basta.

## 5. Navigazione e movimento

- Le frecce portano alle porte: sinistra Ciao!, su Lavori, destra Contatti. Un colpo solo (meno di `TAP`) e il pupo ci va da solo; tenute premute lo guidano e lasciandole si ferma dov'è. Per strada un'altra freccia riporta indietro e poi prende la sua strada. Vincono sulla porta scelta col TAB, e premute prima che le porte siano arrivate partono appena pronte. Passata la soglia entra da solo; nella stanza le frecce su e giù fanno quello che fa lo scroll.
- Le frecce sul prato sono tre tasti, uno per porta, dipinti a pastello (`KeyPad.ts`), piccoli, disegnati sopra ai bottoni veri `[data-world-keys]`: un clic manda il pupo fino in fondo, tenute premute lo guidano, e si abbassano anche con la tastiera. Sono `aria-hidden` perché per tastiera e screen reader ci sono già le porte.
- Alternativa senza tenere premuto: TAB sulle porte e INVIO o SPAZIO, un clic o un tocco sulla porta. I bottoni HTML sono appoggiati sulle aperture.
- Stati del pupo (`CharacterController`): `meadow`, `driving` (frecce), `turning`, `rolling`, `inside`, `leaving`. Confermata la porta va da solo.
- Il rotolamento è strada diviso raggio, con giri interi sul percorso: nessuno slittamento e arrivo dritto.
- Lo scroll continua oltre il prato (`ScrollDoor.ts`): ancora in giù si entra in Lavori e poi si gira tra le stanze senza ripassare dal prato (ciao! → sotto casa → studio → progetti → contatti → ciao!); in su si ripercorre la stessa strada al contrario (`trail` in `WorldDirector`) e solo alla fine si torna sul prato. Chi è entrato da una porta o dal menu, in su va alla stanza prima (`BEFORE`: contatti → lavori → ciao!) e da ciao! al prato. L'ordine è in `AFTER` (`PortalNavigation.ts`). Lo stesso fanno frecce, Pag su/giù e spazio; "vai avanti" è lo stesso passo come bottone, per screen reader e tastiera: si vede solo col focus. Ogni spinta vale un passo: l'inerzia del trackpad non conta, una spinta nuova si riconosce perché riaccelera, cambia verso o riprende dopo una pausa. Un testo va prima scorso fino in fondo, poi si passa oltre con lo stesso gesto (`OVER`); in Lavori invece ci si ferma ai bordi e serve una spinta nuova (`holds`), perché l'elenco è corto e lo slancio lo attraverserebbe tutto.
- Da una stanza all'altra (`slideTo`): la tela è una sola, quindi della stanza lasciata resta un fermo immagine che scorre via; quella nuova sale col pupo già al suo posto. Il fermo immagine è una copia sulla scheda grafica e si disegna nella stessa tela (`slideFrame.ts`): copiarlo in un'altra tela costringeva il telefono a rileggerlo. Dal menu e dal nome in alto (`goStraight`, `goHero`), hero compresa, il passaggio è quello del preloader: una linea viola parte dal centro e si apre in due sulla pagina nuova (`from: 0` in `Passage`, `moveSeam`); fuori dalle due linee resta il fermo immagine, o il pannello HTML ritagliato.
- Sotto casa (`ciao/under.ts`, stile `World__Under`): HTML vero sopra la tela, che intanto non disegna. Contenuto in `About` (testi dal CV in `src/data/about.ts`); finito il testo, le skill a passi (`SkillSlides`), una per schermo. Sotto allo studio funziona allo stesso modo `Works`: in cima si risale nello studio, in fondo si va a Contatti.
- La mail e le policy stanno nei contatti. Le policy sono su iubenda: il suo script si scarica arrivando lì e apre il testo in una finestra sopra al sito; finché è aperta le stanze stanno ferme (`src/scripts/iubenda.ts`). Sul prato le frecce poggiano in basso, sulla stessa linea del motion.
- Il menu segna la stanza con un pallino lavanda (evento `world:place`, `aria-current`).
- In viaggio e nelle stanze la pagina è ferma. Si esce con "Torna sul prato" (`backButton.ts`: rosa in ciao!, lavanda nelle altre, entra ed esce con la stanza) o Esc.
- Dal menu, stando nella hero, la pagina sfuma e si riapre già nella stanza, col pupo già al suo posto (`veil`, `jumpTo`).
- Movimento ridotto: le frecce spostano solo il focus tra le porte; niente viaggio, si cambia stanza con una dissolvenza.
- Senza WebGL la pagina scorre dalla hero al prato disegnato: tre pillole che aprono il testo della stanza. Lo stesso se il 3D non arriva entro 15 s, si rompe, o perde il contesto WebGL per più di 5 s (`giveUp` in `World.client.ts`): il mondo si smonta e non torna fino alla ricarica.

## 6. Scelte tecniche

- **Una tela, un pupo.** Appena si lascia la hero la tela passa dal riquadro del pupo a tutto lo schermo, e il pupo resta sullo stesso pixel.
- **Ridimensionare senza lampi.** Cambiare misura svuota la tela: `Pupo.scene.ts` lo fa solo dentro il frame, subito prima di ridisegnare. Se cambia la disposizione (da larga ad alta), il mondo nuovo si prepara da parte e prende il posto del vecchio quando è pronto (`relayout` in `WorldDirector.ts`).
- **Origine mobile.** Il pupo resta a x = z = 0, il mondo gli scorre intorno: pelo, sguardo e contatto non cambiano.
- **Aperture vere.** Due maschere sulla soglia scrivono lo stencil e azzerano la profondità, poi si disegna la stanza. L'interno può essere più grande della facciata.
- **Una `THREE.Scene` per stanza**, solo per avere luci proprie. Stesso spazio, stessa camera. Il numero di luci è uguale ovunque, così il pupo non ricompila gli shader passando.
- **Dettaglio progressivo.** Gli elementi secondari si accendono avvicinandosi. Le ombre delle stanze sono ferme finché il pupo non arriva. Dentro si disegna solo la stanza.
- **Niente modelli da scaricare.** Tutto è procedurale. Per questo GLB, Draco e KTX2 non servono.
- A ogni caricamento si parte dalla hero, e intanto si costruiscono prato, portali e stanze (compito `mondo` del preloader), poi `warmUp` li disegna una volta ciascuno, così la prima entrata non compila niente. Se non è tutto pronto quando si entra, `html.is-growing` tiene fermo tutto fino all'evento `world:grown`.
- **L'ombra all'entrata.** Mentre il prato nasce il pupo si disegna a parte: la sua ombra sul prato la fa una sfera invisibile (`ghost`).

## 7. Prossimi passi

- Contatti: provare su un telefono vero.
- Lavori: il progettino coi quattro disegni del sito precedente (tolto per ora, il disegno è in `src/assets/lavori/primo-sito.svg`).
