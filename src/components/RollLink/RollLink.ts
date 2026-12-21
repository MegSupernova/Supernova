export interface RollLinkProps {
  /** Testo del link (e nome accessibile) */
  label: string;
  /** Con href è un link, senza è un <button> */
  href?: string;
  class?: string;
  /** Altri attributi (data-*, aria-*) passano all'elemento */
  [attr: string]: unknown;
}
