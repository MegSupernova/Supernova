export interface PillButtonProps {
  label: string;
  href?: string;
  variant?: "Dark" | "Light" | "Violet" | "Sky";
  size?: "Sm" | "Md" | "Lg";
  block?: boolean;
  disabled?: boolean;
  class?: string;
  [attr: string]: unknown;
}
