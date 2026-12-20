import { revealOnScroll } from "../../scripts/reveal";

export function setupClientN2Contact() {
  const root = document.querySelector(".N2Contact");
  if (root) revealOnScroll(root);
}
