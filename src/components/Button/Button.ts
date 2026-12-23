export interface ButtonProps {
  /** Testo che compare lungo il cerchio al passaggio del mouse (e nome accessibile) */
  label?: string;
  href?: string;
  /** Colore del cerchio */
  variant?: "Light" | "Pink" | "Lilac";
  /** Freccia verso sinistra: torna indietro */
  back?: boolean;
  /** Apre il link in una nuova scheda */
  external?: boolean;
  class?: string;
  /** Altri attributi (data-*) passano all'elemento */
  [attr: string]: unknown;
}
