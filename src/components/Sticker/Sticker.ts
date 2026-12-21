/** Stati d'animo del pupo disegnati come sticker. */
export type StickerMood =
  "ciao" | "curioso" | "elettrico" | "nanna" | "coccole";

export interface StickerProps {
  mood: StickerMood;
  class?: string;
}

/** Descrizione per lo screen reader */
export const STICKER_MOODS: Record<StickerMood, string> = {
  ciao: "Il pupo di fronte che ti guarda",
  curioso: "Il pupo con la testa inclinata che sbircia di lato, incuriosito",
  elettrico: "Il pupo con il pelo tutto rizzato dall'elettricità statica",
  nanna: "Il pupo che dorme, con gli occhi chiusi",
  coccole:
    "Il pupo con la testa inclinata e gli occhi sorridenti, chiede coccole",
};

export const STICKER_ORDER: StickerMood[] = [
  "ciao",
  "curioso",
  "elettrico",
  "nanna",
  "coccole",
];
