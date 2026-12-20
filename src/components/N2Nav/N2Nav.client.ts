/** La barra diventa "pillola" con sfondo appena la pagina scorre */
export function setupClientN2Nav() {
  const nav = document.querySelector<HTMLElement>(".N2Nav");
  if (!nav) return;
  const update = () => nav.classList.toggle("is-scrolled", window.scrollY > 24);
  update();
  window.addEventListener("scroll", update, { passive: true });
}
