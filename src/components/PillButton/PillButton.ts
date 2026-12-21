export interface PillButtonProps {
  label: string;
  /** Con href è un link, senza è un <button> */
  href?: string;
  /** Colore: nero (principale), bianco con ombra morbida, viola, azzurro (la testa del pupo) */
  variant?: "Dark" | "Light" | "Violet" | "Sky";
  /** Sm come "Take over", Lg come "Continue" */
  size?: "Sm" | "Md" | "Lg";
  /** Occupa tutta la larghezza disponibile */
  block?: boolean;
  disabled?: boolean;
  class?: string;
  /** Altri attributi (data-*, aria-*) passano all'elemento */
  [attr: string]: unknown;
}
