export interface ButtonProps {
  label?: string;
  href?: string;
  variant?: "Light" | "Pink" | "Lilac";
  back?: boolean;
  external?: boolean;
  class?: string;
  [attr: string]: unknown;
}
