import { revealOnScroll } from "../../scripts/reveal";

export function setupClientN2Talks() {
  const root = document.querySelector(".N2Talks");
  if (root) revealOnScroll(root);
}
