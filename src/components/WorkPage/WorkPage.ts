import type { Work } from "../../data/works";

export interface WorkPageProps {
  work: Work;
  /** livello del titolo: 1 nella pagina sua, 3 nella stanza Lavori */
  level?: 1 | 3;
}
