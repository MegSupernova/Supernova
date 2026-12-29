import { flatStickerSvg } from "../components/Sticker/Sticker.flat";
import { STICKER_MOODS, STICKER_ORDER } from "../components/Sticker/Sticker.ts";

const LINE = "#6f52d9";
const FILL = "#ffffff";

export function faviconSvg(): string {
  const mood = STICKER_ORDER[0];
  return flatStickerSvg(mood, STICKER_MOODS[mood])
    .replaceAll("currentColor", LINE)
    .replaceAll("var(--sticker-fill)", FILL)
    .replace('class="Sticker__Svg" ', "");
}
