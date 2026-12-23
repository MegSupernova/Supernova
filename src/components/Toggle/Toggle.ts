export interface ToggleProps {
  /** Nome dell'interruttore: la scritta è "Nome off/on" */
  name: string;
  class?: string;
  /** Altri attributi (data-*) passano al bottone */
  [attr: string]: unknown;
}
