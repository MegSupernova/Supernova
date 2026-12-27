import * as THREE from "three";

/*
 * La scritta Portfolio della pagina (Works.astro), ridisegnata su una texture: è quella che si
 * vede dalla porta. Lettere e spazi seguono le misure di Works.scss, il posto vuoto della O
 * (ci va il pupo) compreso, così
 * entrando la scritta vera può partire esattamente da qui.
 */

const EM = 320; // px per em
const PAD = 0.2; // em attorno

export interface Wordmark {
  texture: THREE.Texture;
  /** larghezza della riga in em; l'altezza è 1 */
  wide: number;
  /** margine della texture attorno alla riga, in em */
  pad: number;
}

/** null se la pagina non ha la scritta: la stanza resta bianca */
export async function drawWordmark(
  title: HTMLElement | null,
): Promise<Wordmark | null> {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  if (!title || !c) return null;
  const style = getComputedStyle(title);
  const ink = style.color;
  const font = `${style.fontWeight} ${EM}px ${style.fontFamily}`;
  await document.fonts.load(font, "PORTFLI");

  c.font = font;
  const space = -0.045 * EM; // letter-spacing
  const gap = 0.78 * EM; // il posto della O
  const letters = [..."PRTFOLIO"];
  const long = letters.map((l) => c.measureText(l).width + space);
  const wide = long.reduce((a, b) => a + b, gap);
  canvas.width = Math.ceil(wide + 2 * PAD * EM);
  canvas.height = Math.ceil((1 + 2 * PAD) * EM);
  c.font = font; // cambiare misura azzera tutto
  c.fillStyle = ink;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } =
    c.measureText("P");
  const base = PAD * EM + (EM + up - down) / 2;
  let x = PAD * EM;
  letters.forEach((l, i) => {
    c.fillText(l, x, base);
    x += long[i];
    if (!i) x += gap; // qui ci va il pupo
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, wide: wide / EM, pad: PAD };
}
