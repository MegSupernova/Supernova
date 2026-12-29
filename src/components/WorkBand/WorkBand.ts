import type { Work } from "../../data/works";

export interface WorkBandProps {
  work: Work;
  number: number;
  next?: boolean;
}
