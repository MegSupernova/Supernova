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
- **Contatti** Un fumetto con la codina. Dentro, una stanza tonda, predisposta.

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

## 4. Proposte per Contatti

I plastici delle quattro idee sono nella stanza, sui piedistalli.

|     | Concept         | Architettura                                                                    | Protagonista                                        | Comunicazione         | Limite                               |
| --- | --------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------- | ------------------------------------ |
| A   | **La busta**    | La stanza è l'interno di una busta: pareti piegate, la linguetta fa da soffitto | Il foglio che sale, col messaggio                   | Scrivere a qualcuno   | L'immagine più comune per "contatti" |
| B   | **La cabina**   | Una cabina in mezzo a una piazza vuota                                          | La cornetta fuori posto, col filo a spirale         | Una chiamata in corso | Parla di telefonate, non di messaggi |
| C   | **La cassetta** | Dentro una cassetta gigante, la luce entra dalla fessura                        | Le lettere che cadono, la bandierina                | Aspettare posta       | Vicina alla A                        |
| D   | **Il filo**     | Stanza tonda attraversata da uno spago, da una parete all'altra                 | Due barattoli enormi: uno al pupo, uno a chi visita | Parlarsi, in due      | Va spiegata bene la seconda metà     |

**Consiglio: D, il filo.** È l'unica in cui servono due persone, quindi racconta relazione e non solo invio. È giocosa come il pupo, non assomiglia ad altre pagine contatti e lo spago può vibrare quando si scrive o si passa il mouse. Il barattolo di chi visita può diventare il punto dove stanno email e link.

## 5. Navigazione e movimento

- Le frecce, tenute premute, portano il pupo: sinistra verso Ciao!, su verso Lavori, destra verso Contatti. Per strada la freccia opposta (o giù) torna indietro; lasciandole il pupo si ferma dov'è. Passata la soglia entra da solo; nella stanza la freccia giù fa uscire.
- Alternativa senza tenere premuto: TAB sulle porte e INVIO o SPAZIO, un clic o un tocco sulla porta, le voci del menu. I bottoni HTML sono appoggiati sulle aperture.
- Stati del pupo (`CharacterController`): `meadow`, `driving` (frecce), `turning`, `rolling`, `inside`, `leaving`. Confermata la porta va da solo.
- Il rotolamento è strada diviso raggio, con giri interi sul percorso: nessuno slittamento e arrivo dritto.
- In viaggio e nelle stanze la pagina è ferma. Si esce con "Torna sul prato" o Esc.
- Dal menu, stando nella hero, parte la stessa caduta dello scroll (evento `pupo:drop`).
- Movimento ridotto: le frecce spostano solo il focus tra le porte; niente viaggio, si cambia stanza con una dissolvenza.
- Senza WebGL: tre pillole che aprono il testo della stanza.

## 6. Scelte tecniche

- **Una tela, un pupo.** Appena si lascia la hero la tela passa dal riquadro del pupo a tutto lo schermo, e il pupo resta sullo stesso pixel.
- **Due proiezioni in aria.** Durante la caduta il prato è disegnato come si vedrà all'atterraggio, il pupo con la proiezione del suo riquadro. Il punto di vista è lo stesso, quindi la profondità è comune; a terra le due proiezioni coincidono.
- **Origine mobile.** Il pupo resta a x = z = 0, il mondo gli scorre intorno: pelo, sguardo e contatto non cambiano.
- **Aperture vere.** Due maschere sulla soglia scrivono lo stencil e azzerano la profondità, poi si disegna la stanza. L'interno può essere più grande della facciata.
- **Una `THREE.Scene` per stanza**, solo per avere luci proprie. Stesso spazio, stessa camera. Il numero di luci è uguale ovunque, così il pupo non ricompila gli shader passando.
- **Dettaglio progressivo.** Gli elementi secondari si accendono avvicinandosi. Le ombre delle stanze sono ferme finché il pupo non arriva. Dentro si disegna solo la stanza.
- **Niente modelli da scaricare.** Tutto è procedurale; le lettere vengono da `world/letters.json`, contorni estratti dal font. Per questo GLB, Draco e KTX2 non servono.
- A ogni caricamento si parte dalla hero, quindi il preloader non aspetta il prato: si prepara dietro, subito dopo il pupo. Se non è pronto quando si entra, `html.is-growing` tiene fermo lo scroll fino all'evento `world:grown` (il pupo non cade mai nel vuoto). Portali e stanze si costruiscono dopo l'ingresso, uno per volta.

## 7. Prossimi passi

- Scegliere il concept di Contatti e costruirlo al posto di `maquettes` in `RoomContacts.ts`.
- Lavori: proseguire con lo scroll verso i progetti, a partire da `view` in `RoomPortfolio.ts`.
