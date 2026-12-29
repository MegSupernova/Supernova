import type { Work } from "../../data/works";

export interface WorkPageProps {
  work: Work;
  level?: 1 | 3;
}
