export interface QrCodeProps {
  url: string;
  caption?: string;
  class?: string;
  [attr: `data-${string}`]: unknown;
}
