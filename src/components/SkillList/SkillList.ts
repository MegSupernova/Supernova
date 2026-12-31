import type { AboutRow } from "../../data/about.ts";

export interface SkillListProps {
  rows: AboutRow[];
  /** sopra alla linea: un numero, o un titolo se c'è `heading` */
  mark: string;
  /** senza, `mark` è solo un segno e chi ascolta non lo sente */
  heading?: "h2" | "h4";
  /** lingua di `mark` */
  lang?: string;
  class?: string;
}
