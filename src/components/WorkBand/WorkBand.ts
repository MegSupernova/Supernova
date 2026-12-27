import type { Work } from "../../data/works";

export interface WorkBandProps {
  work: Work;
  /** numero davanti al titolo */
  number: number;
  /** è quella che si intravede in fondo a un progetto */
  next?: boolean;
}
