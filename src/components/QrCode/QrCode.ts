export interface QrCodeProps {
  /** Indirizzo da aprire inquadrandolo */
  url: string;
  /** Frase sotto al codice */
  caption?: string;
  class?: string;
  [attr: `data-${string}`]: unknown;
}
