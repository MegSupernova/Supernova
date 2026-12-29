# Audit del pupo 3D

Data: 20 dicembre 2026 · branch `new-site`

## Cosa è stato esaminato e come

Il pupo è **procedurale**: non è un file `.glb`, è costruito in codice in `src/components/Pupo/`. Le parti sono quattro: un corpo sferico, il pelo, due occhi e la bocca. Il pelo è fatto con lo shell texturing: 56 gusci (28 su mobile) disegnati in un solo `InstancedMesh`, e lo shader scarta i punti che non sono pelo.

Per l'audit ho creato un banco di prova, **`/test-pupo`** (tolto il 28 dicembre 2026, sta nella storia di Git, commit `fa4c849`). Usava le stesse luci del sito, ora condivise nel modulo `Pupo.lighting.ts`, e aveva una camera libera con cinque modalità:

- `beauty`: il render normale;
- `nofur`: senza pelo;
- `clay`: materiale neutro, per leggere le forme;
- `wire`: wireframe;
- `normals`: le normali.

Ho guardato il pupo di fronte, di tre quarti, di profilo, da dietro, dall'alto e dal basso, e con primi piani da 3× a 7× su occhi, bordi e bocca. Ho anche confrontato la qualità alta con quella bassa.

Le prestazioni le ho misurate nella hero vera: pupo da circa 1100 px, DPR 2, dopo 8 secondi di animazione. Ho misurato con lo stesso metodo la versione di prima e quella di dopo.

> Nota sullo stile: l'obiettivo "fotorealistico" qui vuol dire un **pupazzo vero e credibile**, cioè pelo sintetico, occhi di plastica laccata e bocca in vinile. Non vuol dire un animale realistico. Proporzioni, colori ed espressione approvati restano com'erano.

---

## Report dei difetti

### D1 · Anelli concentrici nel pelo — **High** — ✅ corretto

- **Dove:** retro, fondo e fianchi della sfera di pelo, intorno ai punti ±X, −Y, −Z.
- **Descrizione tecnica:** ogni pelo era il centro di una cella di una griglia cubica 3D, e la distanza veniva misurata dentro la cella. Dove la superficie della sfera è quasi parallela ai piani della griglia, la sfera taglia strati di celle successivi. I confini tra uno strato e l'altro diventano cerchi concentrici.
- **Perché è un problema:** nel pelo vero non c'è un motivo così regolare. Si legge subito come un artefatto CG, ed è ben visibile appena il pupo gira (scroll, animazioni future).
- **Intervento:** ogni cella ora ha un punto casuale, e contano solo i punti dentro un guscio spesso una cella intorno alla sfera (densità uniforme per area). Il pelo più vicino si sceglie misurando la distanza sulla superficie, quindi i confini li decidono i punti e non la griglia. La ricerca costa 8 celle: la faccio **una volta sola sulla GPU** e la salvo in una cubemap (`bakeStrandMap`, 512² su desktop e 384² su mobile, RGBA8). Durante il render il pelo la legge con un solo accesso.
- **Tecnica:** Worley/Voronoi sulla sfera, cotto in una `WebGLCubeRenderTarget` con `CubeCamera` all'avvio.

### D2 · Piega orizzontale nel bianco dell'occhio — **High** — ✅ corretto

- **Dove:** a metà altezza di entrambi gli occhi.
- **Descrizione tecnica:** la metà bassa dell'occhio era più corta (`EYE_SQUASH`), e il passaggio tra le due metà era netto (`sin(a) < 0 ? ry·0.95 : ry`). La forma restava continua, ma la sua pendenza no, quindi la superficie aveva una piega. Anche l'ombreggiatura dei vertici (`max(0, −dy)`) aveva lo stesso tipo di piega.
- **Impatto:** su una superficie laccata ogni piega si vede nel riflesso. Nei primi piani compariva una riga orizzontale.
- **Intervento:** sia la forma sia l'ombreggiatura ora usano una funzione quadratica (`1 − (1−S)·max(0, −sin a)²`), continua anche nella pendenza.

### D3 · La pupilla era un disco appoggiato sopra il bianco — **High** — ✅ corretto

- **Dove:** le due pupille.
- **Descrizione tecnica:** la pupilla era una mesh a cupoletta rialzata di 0,022 sul bianco, che ruotava attorno al centro di curvatura dell'occhio. Per non farla sprofondare serviva il rialzo e un `polygonOffset` sul bianco.
- **Perché è un problema:** di tre quarti si vedeva lo spessore laterale del disco, come un adesivo spesso. Gli occhi dei pupazzi veri invece hanno l'iride stampata sotto un'unica calotta trasparente. Il `polygonOffset` poi è una toppa sul depth buffer, non una geometria corretta.
- **Intervento:** la pupilla ora è **disegnata nello shader del bianco**. Lo shader proietta un cono dal centro di curvatura nella direzione dello sguardo, quindi la pupilla aderisce sempre alla superficie ed è coperta dalla stessa lacca. Il bordo è antialiasato con `fwidth`. Proporzioni (~0,54 del bianco) e mezzaluna sono le stesse approvate. Sul nero la lacca è più satinata, così il riflesso d'ambiente non diventa un puntino netto che copre la mezzaluna.
- **Effetti collaterali positivi:** 2 mesh in meno, 4 draw call in meno (14 → 10), niente `polygonOffset`.

### D4 · "Granelli" di pelo intorno agli occhi — **Medium** — ✅ corretto

- **Dove:** la corona di pelo corto intorno a occhi e bocca, visibile di tre quarti.
- **Descrizione tecnica:** il pelo veniva accorciato tagliandolo (`vFurH > strandLen·eyeMask`), ma lo spessore si assottigliava sulla lunghezza **originale**. I peli corti finivano con la punta piatta e piena.
- **Impatto:** di tre quarti appariva un bordo granuloso e regolare intorno all'occhio, come una fila di chicchi di riso.
- **Intervento:** lo spessore ora si assottiglia sulla lunghezza effettiva. Il pelo corto diventa una punta sottile e abbraccia l'occhio.

### D5 · Mancava l'occlusione dove occhi e bocca toccano il pelo — **Medium** — ✅ corretto

- **Dove:** il pelo intorno alla base di occhi e bocca.
- **Descrizione tecnica:** occhi e bocca sporgono molto, ma il pelo ai loro piedi era illuminato quanto il resto. L'unica ombra era quella diretta della key light.
- **Impatto:** occhi e bocca sembravano appoggiati, non incastonati.
- **Intervento:** il pelo si scurisce fino al 35% vicino ai bordi, alla radice e quasi niente in punta. Le maschere già presenti dicono dove sono i bordi, quindi il costo è praticamente nullo.

### D6 · API di three.js deprecate — **Low** — ✅ corretto

- `THREE.Clock` è deprecato: sostituito con `THREE.Timer`, collegato alla Page Visibility API (niente salto di tempo quando si torna sulla scheda).
- `PCFSoftShadowMap` è deprecato dalla r186: sostituito con `PCFShadowMap`, il raggio di sfocatura resta quello di prima.
- `astro check` passa da 3 avvisi a 0.

### R1 · Il pelo aveva solo luce diffusa — **Medium** — ✅ corretto (seconda iterazione)

- **Dove:** tutto il pelo.
- **Descrizione tecnica:** il pelo usava il modello di luce standard di una superficie liscia (GGX con roughness 0,92), quindi praticamente solo luce diffusa. Un pelo invece è un cilindretto: riflette la luce in una fascia perpendicolare alla sua direzione.
- **Intervento:** modello **Kajiya-Kay a due lobi** (Scheuermann, 2004) agganciato al calcolo delle luci dirette di three.js (`RE_Direct_Fur`):
  - la direzione di ogni pelo arriva dal vertex shader (derivata dello spostamento rispetto all'altezza, quindi segue anche la gravità e il vento);
  - il primo lobo è stretto e chiaro (riflesso sulla superficie del pelo);
  - il secondo lobo è largo e prende il colore del pelo (luce che attraversa il pelo e torna indietro);
  - il riflesso è smorzato alle radici, che sono in ombra fra gli altri peli, e vicino a occhi e bocca.
- **Risultato:** sul lato illuminato il pelo prende una lucentezza setosa e si legge meglio da dove arriva la luce. Peli che escono dritti da una sfera non danno una striscia netta ma una "brina" larga, che è il comportamento corretto per questa forma.
- **Taratura:** intensità 0,6 / 1,2. Con 1,0 / 2,0 l'azzurro iniziava a sbiadire verso il bianco. L'intensità si regola da `uFurSpec`, anche dal banco (`bench.fur().uFurSpec.value`).
- **Costo:** due `pow` per luce nei frammenti di pelo che restano dopo lo scarto. Hero: 92 e 86 fps in due misure, contro 93, sempre a DPR 2.

### Difetti rimasti (non corretti, con il motivo)

| #   | Difetto                                                                                                                                              | Dove                  | Priorità | Perché non l'ho corretto                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1b | Il riflesso del pelo vale solo per le luci dirette: per la luce d'ambiente il pelo usa ancora `envMapIntensity: 2.8`, che non è fisicamente corretto | tutto il pelo         | Low      | Un riflesso anisotropo anche per l'ambiente richiederebbe campionamenti in più per frammento, su 56 gusci.                                                         |
| R2  | La mezzaluna nella pupilla è dipinta, si muove con lo sguardo ed è anche emissiva                                                                    | pupille               | Low      | Nella realtà sarebbe un riflesso fermo rispetto alla luce. È una scelta di stile approvata ("come Pip") e cambiarla cambia l'espressione.                          |
| R3  | Occhi e bocca entrano nel corpo con un'intersezione netta, senza raccordo                                                                            | base di occhi e bocca | Low      | È coperta dal pelo e ora attenuata dall'occlusione (D5). Un raccordo vero richiederebbe di fondere le geometrie.                                                   |
| R4  | Nessuna micro-irregolarità (buccia d'arancia, variazioni di rugosità) su lacca e vinile                                                              | bianco e bocca        | Low      | Alla misura della hero sarebbe sotto il pixel. Aggiungerla senza che si veda sarebbe solo costo.                                                                   |
| R5  | Nei primi piani estremi (≥ 6× la hero) i peli corti mostrano i texel della mappa                                                                     | intorno alla bocca    | Low      | Il sito non arriva mai a quell'ingrandimento. Una mappa da 1024² costerebbe circa 25 MB di GPU.                                                                    |
| R6  | I bordi del pelo sono a scatto (alpha test), non sfumati                                                                                             | tutto il pelo         | Low      | Ho valutato `alphaToCoverage` e l'ho scartato: scrive l'alpha nel canvas trasparente e farebbe vedere la pagina attraverso il corpo. Con MSAA e DPR 2 non si nota. |
| —   | Le calotte degli occhi hanno all'apice un ventaglio fitto di triangoli                                                                               | apice degli occhi     | Info     | Le normali sono lisce: nessun artefatto visibile, quindi non è un difetto.                                                                                         |

---

## Piano (ordinato per priorità)

| Intervento                              | Tipo                           | Risultato                       | Effetto su prestazioni e peso                           | Dipendenze                    |
| --------------------------------------- | ------------------------------ | ------------------------------- | ------------------------------------------------------- | ----------------------------- |
| D1 · mappa dei peli cotta sulla GPU     | Correzione obbligatoria        | Spariscono gli anelli           | +6 MB di GPU (desktop), +3,5 MB (mobile); render uguale | —                             |
| D2 · forma e ombreggiatura continue     | Correzione obbligatoria        | Sparisce la piega nel riflesso  | nessuno                                                 | —                             |
| D3 · pupilla nello shader               | Correzione obbligatoria        | Nessuno spessore, lacca unica   | −2 mesh, −4 draw call                                   | D2 (stessa superficie)        |
| D4 · pelo corto assottigliato           | Miglioramento significativo    | Bordo pulito intorno agli occhi | nessuno                                                 | D1                            |
| D5 · occlusione di contatto             | Miglioramento significativo    | Occhi e bocca incastonati       | trascurabile                                            | D4 (stessa maschera)          |
| D6 · API aggiornate                     | Ottimizzazione tecnica         | 0 avvisi, dt corretto           | nessuno                                                 | —                             |
| R1 · riflesso lungo i peli (Kajiya-Kay) | Rifinitura avanzata — ✅ fatta | Pelo più setoso, luce leggibile | fps nel margine (93 → 92/86)                            | D1 (stessa pipeline del pelo) |

Il primo tentativo per D1 faceva la ricerca degli 8 punti in ogni frammento di pelo. Ha fatto crollare la hero da 96 a 35 fps, con la risoluzione scesa da sola a 1.25. L'ho scartato e sostituito con la mappa cotta una volta sola.

---

## Controllo finale

Misure nella hero, pupo da circa 1100 px, DPR 2, stesso browser e stesso metodo:

|                                   | Prima   | Dopo                                                           |
| --------------------------------- | ------- | -------------------------------------------------------------- |
| fps                               | 96      | 93 dopo D1–D6; 92 e 86 con anche R1 (nel margine della misura) |
| DPR mantenuto                     | 2       | 2                                                              |
| Draw call (incluse le ombre)      | 14      | 10                                                             |
| Triangoli (qualità alta)          | 766 680 | 758 464                                                        |
| Chunk 3D (three.js + pupo, gzip)  | —       | 138 KB, invariato nella sostanza                               |
| Asset scaricati (modelli/texture) | 0       | 0, tutto è procedurale                                         |
| Avvisi di `astro check`           | 3       | 0                                                              |

**GLTF, Draco, Meshopt, KTX2:** non servono. Il pupo non scarica né modelli né texture: tutto si genera all'avvio. Il peso è solo il codice di three.js, caricato in modo progressivo quando il pupo entra nel viewport.

Le metriche fps vengono dal pannello del browser di Claude, non da un dispositivo mobile vero: per il mobile ho controllato la resa (qualità bassa), non le prestazioni.

### Punteggi

| Categoria           | Prima    | Dopo     |
| ------------------- | -------- | -------- |
| Geometric accuracy  | 6/10     | 8/10     |
| Surface quality     | 5/10     | 7/10     |
| Material realism    | 6/10     | 8/10     |
| Physical accuracy   | 5/10     | 7/10     |
| Lighting response   | 6/10     | 8/10     |
| Microdetails        | 5/10     | 6/10     |
| Visual fidelity     | 6/10     | 8/10     |
| Web optimization    | 7/10     | 8/10     |
| **Overall quality** | **6/10** | **8/10** |

Per salire ancora servirebbero una luce sulle pupille fisicamente corretta (R2), che però cambia l'espressione approvata ed è quindi una scelta da fare insieme, e il riflesso anisotropo anche per la luce d'ambiente (R1b).

---

## Carezza: simulazione del pelo

Dicembre 2026. File: `Pupo.groom.ts` (simulazione), `Pupo.model.ts` (pelo), `Pupo.scene.ts` (contatto).

**Prima.** Una scia di 16 punti discreti che si spegnevano tutti insieme (recupero meccanico), peli che si allungavano quando venivano pettinati, pressione che accorciava il pelo, nessuna influenza tra fibre vicine e contatto aggiornato solo agli eventi del mouse.

**Ora.**

- **Campo di pettinatura sulla GPU.** Una texture ottaedrica (128², 64² su mobile) dà a ogni direzione della testa una piega tangente, la sua velocità e una pressione. Ogni frame, solo mentre serve, un passo di simulazione: molla smorzata (~0,85 del critico, rimbalzo appena visibile), rigidità che varia sulla superficie (ritorno non sincronizzato), accoppiamento ed attrito tra vicini (la piega si allarga morbida senza vibrare). Nessuna lettura sulla CPU, nessuna allocazione per frame.
- **Il dito.** Un raggio dalla camera ogni frame (anche col mouse fermo mentre il pupo respira o ruota), nello spazio della testa. Gli occhi fermano il contatto. Il punto è ammorbidito (niente jitter), la velocità è misurata sulla superficie 3D, e il tratto da un frame all'altro è un segmento (i gesti veloci non lasciano buchi). Lento: carezza delicata; più veloce: più piega; fermo: preme e apre le fibre a raggiera.
- **Pelo.** Lunghezza costante (più è sdraiato, meno sale). Uno spinto poco si piega in punta, uno sdraiato dalla radice. La pressione lo sdraia, non lo accorcia. Ogni pelo si piega un po' diversamente (separazione in ciocche). Il riflesso lungo i peli (Kajiya-Kay) segue la nuova direzione: la traccia si vede dalle fibre, senza effetti aggiunti.

**Prove nel browser (hero, DPR 2).** Mouse fermo, carezza lenta, veloce, circolare, avanti e indietro, cambi di direzione, entrata e uscita, bordo della sagoma, durante la rotazione, 6 s continui: 88–95 fps (108 a riposo), nessun errore. Il ritorno, misurato leggendo il campo: da 0,95 a 0,05 in ~2,4 s, monotono.

**Limiti.**

- Non provato su un telefono vero.
- La texture ottaedrica ha le cuciture sul retro della testa: lì la piega può avere piccoli salti. Non verificato.
- Un gesto molto veloce lascia una traccia leggera (il dito tocca ogni punto per pochi centesimi di secondo).
- Variazione per singolo pelo solo nella separazione: la rigidità varia per zone, non per pelo.

| Criterio                   | Voto |
| -------------------------- | ---: |
| Precisione del contatto    | 9/10 |
| Realismo della piegatura   | 8/10 |
| Qualità della compressione | 7/10 |
| Naturalità del recupero    | 9/10 |
| Fluidità dell'interazione  | 9/10 |
| Coerenza fisica            | 8/10 |
| Qualità visiva             | 8/10 |
| Performance                | 9/10 |
