/*
 * Lo sfondo dell'header: compare quando un testo ci scorre sotto. Ogni parte che scorre
 * dice la sua, così chiudendone una non si spegne quello di un'altra.
 */
const under = new Set<string>();

export function solidHeader(who: string, on: boolean) {
  if (on) under.add(who);
  else under.delete(who);
  document.documentElement.classList.toggle("is-header-solid", under.size > 0);
}

export const isUnderHeader = (scrolled: number) => scrolled > 8;
