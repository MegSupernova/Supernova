import { flatStickerSvg } from "../components/Sticker/Sticker.flat";
import { STICKER_MOODS, STICKER_ORDER } from "../components/Sticker/Sticker.ts";

/*
 * Favicon: il primo sticker del pupo, generato in build.
 * Nella favicon non ci sono variabili CSS: i colori degli sticker
 * (--clr-violet per le linee, bianco per l'interno) sono scritti qui.
 */
const LINE = "#6f52d9";
const FILL = "#ffffff";

export function faviconSvg(): string {
  const mood = STICKER_ORDER[0];
  return flatStickerSvg(mood, STICKER_MOODS[mood])
    .replaceAll("currentColor", LINE)
    .replaceAll("var(--sticker-fill)", FILL)
    .replace('class="Sticker__Svg" ', "");
}
