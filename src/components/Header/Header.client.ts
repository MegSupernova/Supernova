import { isUnderHeader, solidHeader } from "../../scripts/header";

/** Nelle pagine normali scorre la finestra; in home ci pensano le parti che scorrono */
export function setupClientHeader() {
  if (document.querySelector(".Header__Brand--Home")) return;
  const follow = () => solidHeader("pagina", isUnderHeader(window.scrollY));
  window.addEventListener("scroll", follow, { passive: true });
  follow();
}
