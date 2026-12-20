export interface N2Talk {
  title: string;
  event: string;
  href: string;
  cta: string;
}

export interface N2TalksProps {
  talks?: N2Talk[];
}
