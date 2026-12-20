import { revealOnScroll } from "../../scripts/reveal";

export function setupClientN2About() {
  const root = document.querySelector(".N2About");
  if (root) revealOnScroll(root);
}
