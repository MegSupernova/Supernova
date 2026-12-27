/** Gli oggetti del salotto ("Ciao!") che si possono cliccare, e i testi delle loro modaline. */
import { socials } from "./contacts";

/** `thing`: nome dell'oggetto in RoomCiao.ts; `label`: come lo sente chi usa lo screen reader.
 *  `card`: apre una modalina, e un anello che pulsa lo fa capire.
 *  Nell'ordine in cui si incontrano col TAB */
export const things: { thing: string; label: string; card?: true }[] = [
  { thing: "tulipani", label: "Tulipani: falli muovere" },
  { thing: "quadro", label: "Quadro della Via Lattea", card: true },
  { thing: "macchina", label: "Macchina fotografica", card: true },
  { thing: "libri", label: "Libri: la mia top ten", card: true },
  { thing: "pianta", label: "Pianta: falla muovere" },
  { thing: "computer", label: "Computer: vai al portfolio" },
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

export const photos = {
  title: "Le mie foto",
  text: "Per vedere le mie foto guarda il mio profilo Instagram.",
  link: "Vai su Instagram",
  href: socials.find((s) => s.label === "Instagram")?.href ?? "",
};

// testo provvisorio
export const stars = {
  title: "La Via Lattea",
  text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
};
