/** Gli oggetti del salotto ("Ciao!") e dello studio (Lavori) che si possono cliccare, e i testi delle loro modaline. */
import { socials } from "./contacts";

/** `thing`: nome dell'oggetto in RoomCiao.ts o RoomStudio.ts; `label`: come lo sente chi usa lo screen reader.
 *  `ring`: porta da qualche parte (una modalina, i progetti), e un anello che pulsa lo fa capire.
 *  `href`: apre direttamente un sito, in una nuova scheda.
 *  Nell'ordine in cui si incontrano col TAB */
export const things: {
  thing: string;
  label: string;
  ring?: true;
  href?: string;
}[] = [
  { thing: "tulipani", label: "Tulipani: falli muovere" },
  { thing: "quadro", label: "Quadro della Via Lattea", ring: true },
  {
    thing: "macchina",
    label:
      "Macchina fotografica: le mie foto su Instagram (si apre in una nuova scheda)",
    ring: true,
    href: socials.find((s) => s.label === "Instagram")?.href,
  },
  { thing: "libri", label: "Libri: la mia top ten", ring: true },
  { thing: "pianta", label: "Pianta: falla muovere" },
  { thing: "lampada", label: "Lampada: accendila" },
  { thing: "pinguino", label: "Pinguino: fagli una carezza" },
  { thing: "computer", label: "Computer: guarda i progetti", ring: true },
];

export const books: {
  title: string;
  subtitle: string;
  list: { title: string; author?: string }[];
} = {
  title: "Top Ten",
  subtitle: "in ordine sparso",
  list: [
    { title: "Pollyanna", author: "Eleanor H. Porter" },
    { title: "Harry Potter e il Principe Mezzosangue", author: "J.K. Rowling" },
    { title: "L'ombra del Padre", author: "Jan Dobraczyński" },
    { title: "Il piccolo principe", author: "Antoine de Saint-Exupéry" },
    { title: "Purgatorio", author: "Dante Alighieri" },
    { title: "La storia infinita", author: "Michael Ende" },
    { title: "Miguel Mañara", author: "Oscar V. Milosz" },
    { title: "Le cronache di Narnia", author: "C.S. Lewis" },
    { title: "La buona battaglia", author: "Susanna Bo" },
    { title: "Diario di Santa Maria Faustina Kowalska" },
  ],
};

export const stars = {
  title: "Passione infinita",
  text: "Credo che sia iniziato tutto la sera in cui mio babbo mi ha dato in mano un binocolo e mi ha fatto vedere la luna piena. Era la prima volta che la osservavo e ne rimasi impressionata. Poi una notte di San Lorenzo, in un osservatorio astronomico, mi fecero provare un telescopio puntato su un ammasso di stelle. Mi ricordo perfettamente la sensazione: il vuoto, l'infinito, il brivido di trovarmi davanti qualcosa di immenso e incomprensibile. Lo spazio da quel giorno ha un posto fisso nel mio cuore.",
};
