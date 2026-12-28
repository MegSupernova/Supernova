export interface HeaderProps {
  /** Voci del menu: etichetta, stanza del mondo a cui portano e, se è diverso, il nome
   *  della stanza nell'indirizzo (`/?vai=`) */
  items?: { label: string; go: string; vai?: string }[];
}
