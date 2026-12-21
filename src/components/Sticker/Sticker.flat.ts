import type { StickerMood } from "./Sticker.ts";

/*
 * Sticker del pupo: solo il pupo, disegnato a linea continua in un colore.
 * Generato in fase di build (niente JavaScript nel browser).
 *
 * I colori non sono scritti qui: la linea è currentColor, l'interno viene
 * da --sticker-fill (Sticker.scss).
 * Così la versione scura si fa solo da CSS.
 */

/** spessore della linea (unità del viewBox) */
const LINE = 4;

const f = (n: number) => n.toFixed(1);
const FILL = 'style="fill: var(--sticker-fill)"';
/** Tratto a linea; `width` per i tratti più sottili (un attributo solo: l'SVG deve restare XML valido) */
const stroke = (width = LINE) =>
  `fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
const STROKE = stroke();

/**
 * Contorno peloso: un cerchio con ciuffetti (archi verso l'esterno).
 * spike > 0: ciuffi a punta (pelo elettrizzato), con lunghezze che variano.
 */
function furPath(
  cx: number,
  cy: number,
  r: number,
  tufts: number,
  depth: number,
  spike = 0,
) {
  const pts: string[] = [];
  for (let i = 0; i < tufts; i++) {
    const a0 = (i / tufts) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 1) / tufts) * Math.PI * 2 - Math.PI / 2;
    const am = (a0 + a1) / 2;
    const x0 = cx + Math.cos(a0) * r;
    const y0 = cy + Math.sin(a0) * r;
    const x1 = cx + Math.cos(a1) * r;
    const y1 = cy + Math.sin(a1) * r;
    if (i === 0) pts.push(`M${f(x0)} ${f(y0)}`);
    if (spike > 0) {
      // punta: lunghezza pseudo-casuale ma stabile (stesso disegno a ogni build)
      const len =
        spike * (0.6 + ((0.4 * Math.abs(Math.sin(i * 12.9898) * 1.7)) % 1));
      pts.push(
        `L${f(cx + Math.cos(am) * (r + len))} ${f(cy + Math.sin(am) * (r + len))} L${f(x1)} ${f(y1)}`,
      );
    } else {
      pts.push(
        `Q${f(cx + Math.cos(am) * (r + depth))} ${f(cy + Math.sin(am) * (r + depth))} ${f(x1)} ${f(y1)}`,
      );
    }
  }
  return `${pts.join(" ")} Z`;
}

interface EyeStyle {
  /** spostamento delle pupille */
  look?: [number, number];
  /** scala dell'occhio */
  open?: number;
  /** occhi chiusi: "sleep" ‿ (nanna), "happy" ︵ (sorriso degli occhi) */
  closed?: "sleep" | "happy";
}

function eyes(cx: number, cy: number, gap: number, style: EyeStyle) {
  const { look = [0, 0], open = 1, closed } = style;
  let out = "";
  for (const side of [-1, 1]) {
    const x = cx + side * gap;
    if (closed) {
      // palpebra chiusa: un arco morbido
      const dy = closed === "sleep" ? 14 : -16;
      out += `<path d="M${f(x - 17)} ${f(cy)} Q${f(x)} ${f(cy + dy)} ${f(x + 17)} ${f(cy)}" ${STROKE}/>`;
      continue;
    }
    out += `<ellipse cx="${f(x)}" cy="${f(cy)}" rx="${f(25 * open)}" ry="${f(27 * open)}" ${FILL} ${STROKE}/>`;
    const px = x + look[0];
    const py = cy + look[1];
    const pr = 12.5 * open;
    out += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(pr)}" ry="${f(pr * 1.08)}" fill="currentColor"/>`;
    // riflesso: un tondino e un puntino, come negli occhi del pupo 3D
    out += `<circle cx="${f(px - pr * 0.38)}" cy="${f(py - pr * 0.42)}" r="${f(pr * 0.3)}" ${FILL}/>`;
    out += `<circle cx="${f(px + pr * 0.42)}" cy="${f(py + pr * 0.3)}" r="${f(pr * 0.12)}" ${FILL}/>`;
  }
  return out;
}

/** Guance a un colore: tre trattini obliqui */
function cheeks(cx: number, cy: number, gap: number) {
  let out = "";
  for (const side of [-1, 1]) {
    const x = cx + side * gap;
    for (const dx of [-7, 0, 7]) {
      out += `<path d="M${f(x + dx - 2)} ${f(cy + 4)} L${f(x + dx + 2)} ${f(cy - 4)}" ${stroke(LINE * 0.75)}/>`;
    }
  }
  return out;
}

/** Il disegno del pupo nello stato d'animo scelto */
function drawing(mood: StickerMood) {
  const cx = 120;
  const cy = 124;
  const r = 90;
  let body = furPath(cx, cy, r, 30, 5);
  let face = "";
  let tilt = 0;

  switch (mood) {
    case "ciao":
      face = cheeks(cx, cy + 30, 58) + eyes(cx, cy - 8, 33, { look: [0, 2] });
      break;
    case "curioso":
      // testa un po' inclinata, sbircia di lato
      tilt = -7;
      face =
        cheeks(cx + 6, cy + 28, 54) +
        eyes(cx + 6, cy - 8, 33, { look: [9, -4] });
      break;
    case "elettrico":
      body = furPath(cx, cy, r - 6, 44, 0, 18);
      face = cheeks(cx, cy + 30, 58) + eyes(cx, cy - 8, 34, { open: 1.1 });
      break;
    case "nanna":
      tilt = 6;
      face = cheeks(cx, cy + 26, 58) + eyes(cx, cy, 33, { closed: "sleep" });
      break;
    case "coccole":
      tilt = 11;
      face =
        cheeks(cx, cy + 26, 56) + eyes(cx, cy - 4, 33, { closed: "happy" });
      break;
  }

  const turn = `transform="rotate(${tilt} ${cx} ${cy})"`;
  return `<g ${turn}><path d="${body}" ${FILL} ${STROKE}/>${face}</g>`;
}

/** SVG completo dello sticker. */
export function flatStickerSvg(mood: StickerMood, title: string) {
  const art = drawing(mood);
  return `<svg class="Sticker__Svg" viewBox="0 0 240 240" role="img" aria-label="${title}" xmlns="http://www.w3.org/2000/svg">
${art}
</svg>`;
}
