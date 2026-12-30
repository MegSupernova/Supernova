import type { ImageMetadata } from "astro";
import comingSoon from "../assets/lavori/coming-soon.webp";
import supernovaUi from "../assets/lavori/supernova-ui.webp";

/** I progetti della stanza Lavori, nell'ordine in cui scorrono. Ognuno ha anche la sua pagina,
 *  `/portfolio/<slug>/`. Un progetto nuovo è una voce in più qui e un'immagine larga, col soggetto
 *  al centro: nell'elenco se ne vede il ritaglio verticale */
export interface Work {
  slug: string;
  title: string;
  /** a destra, nell'elenco */
  short?: string;
  /** sotto all'immagine, prima del bottone */
  intro?: string;
  /** il sito, se è online */
  href?: string;
  /** i colori sono piatti: niente conversione in formati fotografici */
  image: ImageMetadata;
  /** dopo il bottone, un paragrafo per voce */
  text: string[];
  /** lingua del titolo, se non è un nome proprio */
  lang?: string;
  /** segnaposto: la sua pagina resta fuori dai motori di ricerca (anche in astro.config.mjs) */
  soon?: true;
}

export const works: Work[] = [
  {
    slug: "supernova-ui",
    title: "Supernova UI",
    short: "Un'esplosione stellare più brillante di un'intera galassia.",
    intro:
      "Supernova UI è un sito interattivo sulle supernove di tipo Ia: una gigante rossa, una nana bianca e l'esplosione finale, in una scena 3D che si anima seguendo lo scroll.",
    href: "https://meg-supernova-ui.netlify.app/",
    image: supernovaUi,
    text: [
      "Supernova UI racconta come nasce una supernova di tipo Ia. Lo scroll guida la scena 3D: la nana bianca sottrae gas alla gigante rossa, si avvicina al limite ed esplode.",
      "Puoi anche giocare con le stelle, muovendo la mano davanti alla videocamera.",
      "Animazioni morbide, studio di accessibilità, una versione con movimento ridotto e fonti scientifiche citate.",
    ],
  },
  {
    slug: "coming-soon",
    title: "Coming soon",
    lang: "en",
    image: comingSoon,
    text: ["I progetti futuri arriveranno a breve."],
    soon: true,
  },
];

/** Quello che si intravede in fondo a un progetto. Dopo l'ultimo niente: si va a Contatti */
export const nextWork = (work: Work): Work | undefined =>
  works[works.indexOf(work) + 1];
