import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { random } from "../config";

/*
 * Le superfici disegnate del salotto: tappeto, foto di famiglia, quadro, vista dalla finestra, scacchi del tavolino.
 * Disegnate al volo su canvas, nessuna immagine da scaricare.
 */

function draw(
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) paint(g);
  const t = new THREE.CanvasTexture(c);
  // niente spazio colore: nel dipinto i colori sono già quelli dello schermo
  t.anisotropy = 8;
  return t;
}

/** Tappeto panna con le macchie colorate; il lato alto è verso il muro */
export const rug = () =>
  draw(1280, 820, (g) => {
    g.fillStyle = "#fff4e0";
    g.fillRect(0, 0, 1280, 820);
    const spot = (
      color: string,
      x: number,
      y: number,
      rx: number,
      ry: number,
      turn: number,
      k: number,
    ) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const t = (i / 120) * Math.PI * 2;
        const f =
          1 +
          0.2 * Math.sin(2 * t + k) +
          0.14 * Math.sin(3 * t + k * 2.1) +
          0.05 * Math.sin(5 * t + k * 0.7);
        g.lineTo(Math.cos(t) * rx * f, Math.sin(t) * ry * f);
      }
      g.fill();
      g.restore();
    };
    spot("#d79be6", 120, 480, 210, 120, -0.15, 1.2);
    spot("#f9936a", 470, 560, 165, 105, 0.2, 0.4);
    spot("#85aef0", 560, 110, 190, 90, -0.2, 2.6);
    spot("#fbc765", 330, 300, 120, 78, 0.3, 4.1);
    spot("#f59cc0", 880, 170, 190, 82, 0.12, 3.2);
    spot("#fbc765", 1190, 150, 130, 100, 0.4, 0.9);
    spot("#f9936a", 1160, 470, 130, 140, 0.1, 5.2);
    spot("#85aef0", 610, 800, 190, 84, 0.06, 1.8);
    spot("#fbc765", 890, 720, 210, 110, -0.2, 2.2);
    spot("#d79be6", 1210, 790, 130, 80, 0, 3.9);
    spot("#fbc765", 70, 90, 130, 80, 0.2, 2.9);
  });

/** Foto di famiglia a mezzo busto: due adulti castani, in mezzo un bimbo color cappuccino */
export const photo = () =>
  draw(440, 328, (g) => {
    const bg = g.createLinearGradient(0, 0, 0, 328);
    bg.addColorStop(0, "#bfe3ff");
    bg.addColorStop(1, "#e3f3d2");
    g.fillStyle = bg;
    g.fillRect(0, 0, 440, 328);
    const oval = (c: string, x: number, y: number, rx: number, ry = rx) => {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, 7);
      g.fill();
    };
    const body = (c: string, x: number, y: number, w: number) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x - w / 2, y, w, 330, w * 0.42);
      g.fill();
    };
    const skin = "#f6cdb0";
    // lui: capelli corti
    body("#3f74cf", 118, 196, 168);
    g.fillStyle = skin;
    g.fillRect(100, 160, 36, 52);
    oval("#6b4226", 118, 104, 63, 62);
    oval(skin, 118, 122, 52, 58);
    g.fillStyle = "#6b4226";
    g.beginPath();
    g.ellipse(118, 84, 58, 34, 0, Math.PI, Math.PI * 2);
    g.ellipse(118, 84, 58, 14, 0, 0, Math.PI);
    g.fill();
    // lei: capelli lunghi
    oval("#7a4a2a", 322, 128, 72, 78);
    g.fillStyle = "#7a4a2a";
    g.beginPath();
    g.roundRect(250, 122, 144, 134, 40);
    g.fill();
    body("#f4709f", 322, 212, 150);
    g.fillStyle = skin;
    g.fillRect(306, 176, 32, 50);
    oval(skin, 322, 138, 49, 56);
    g.fillStyle = "#7a4a2a";
    g.beginPath();
    g.ellipse(322, 102, 54, 32, 0, Math.PI, Math.PI * 2);
    g.ellipse(334, 100, 42, 16, 0.2, 0, Math.PI);
    g.fill();
    // il bimbo, davanti
    body("#ffd466", 220, 258, 132);
    oval("#5f3d2a", 220, 184, 60, 57);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      oval("#5f3d2a", 220 + Math.cos(a) * 52, 180 + Math.sin(a) * 46, 16);
    }
    oval("#dfa373", 220, 206, 51, 54);
  });

/** Macchia di colore coi bordi sciolti nell'acqua */
function stain(
  g: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  rx: number,
  ry: number,
  turn = 0,
  alpha = 1,
) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(rx, ry);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, color);
  f.addColorStop(0.55, `${color}c0`);
  f.addColorStop(1, `${color}00`);
  g.globalAlpha = alpha;
  g.fillStyle = f;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

/** Crinale morbido, da un bordo all'altro, che sfuma verso il basso */
function ridge(
  g: CanvasRenderingContext2D,
  [top, foot]: [string, string],
  crest: (x: number) => number,
  long: number,
) {
  const { width, height } = g.canvas;
  let high = height;
  g.beginPath();
  g.moveTo(0, height);
  for (let x = 0; x <= width; x += 8) {
    const y = crest(x);
    high = Math.min(high, y);
    g.lineTo(x, y);
  }
  g.lineTo(width, height);
  const f = g.createLinearGradient(0, high, 0, high + long);
  f.addColorStop(0, top);
  f.addColorStop(1, foot);
  g.fillStyle = f;
  g.fill();
}

/**
 * La Via Lattea, con la stessa mano del resto della stanza: poche macchie larghe, un nastro
 * chiaro in diagonale, una manciata di stelle grosse e due colline.
 */
export const milkyWay = () =>
  draw(640, 400, (g) => {
    const sky = g.createLinearGradient(0, 0, 200, 400);
    sky.addColorStop(0, "#5a6fd0");
    sky.addColorStop(0.55, "#8f86dc");
    sky.addColorStop(1, "#f0a9c8");
    g.fillStyle = sky;
    g.fillRect(0, 0, 640, 400);
    const band = -0.85;
    stain(g, "#7fb4ee", 230, 150, 330, 110, band);
    stain(g, "#eea3d0", 400, 250, 330, 100, band, 0.9);
    stain(g, "#ffe9d8", 320, 200, 340, 62, band, 0.95);
    stain(g, "#a58be0", 285, 250, 130, 20, band, 0.7);
    stain(g, "#a58be0", 400, 118, 110, 17, band, 0.6);
    const rnd = random(12);
    g.fillStyle = "#fffaf0";
    for (let i = 0; i < 26; i++) {
      g.beginPath();
      g.arc(rnd() * 640, rnd() * 310, 2.6 + rnd() * 3, 0, 7);
      g.fill();
    }
    for (const [x, y, r] of [
      [92, 78, 19],
      [560, 210, 18],
      [330, 60, 13],
    ]) {
      g.beginPath();
      g.moveTo(x, y - r);
      for (let i = 0; i < 4; i++) {
        const t = (i * Math.PI) / 2;
        g.quadraticCurveTo(x, y, x + Math.cos(t) * r, y + Math.sin(t) * r);
      }
      g.fill();
    }
    ridge(
      g,
      ["#8f7fd0", "#b79fe0"],
      (x) => 345 - 34 * Math.sin(x * 0.009 + 2.2),
      90,
    );
    ridge(
      g,
      ["#6a63b8", "#7d72c4"],
      (x) => 372 - 24 * Math.sin(x * 0.011 + 0.2),
      70,
    );
  });

/** Fuori dalla finestra: le montagne del prato, sfumate, e i campi sotto. Se ne vede uno
 *  spicchio per volta, perciò le cime sono piccole e vicine */
export const windowView = () =>
  draw(1536, 576, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 400);
    sky.addColorStop(0, "#dbe6fd");
    sky.addColorStop(0.6, "#fdeae3");
    sky.addColorStop(1, "#fff0dc");
    g.fillStyle = sky;
    g.fillRect(0, 0, 1536, 576);
    const peaks =
      (base: number, tall: number, step: number, k: number) => (x: number) =>
        base - tall * (0.5 + 0.5 * Math.sin((x / step) * Math.PI * 2 + k));
    ridge(g, ["#fbc5ae", "#fee9dc"], peaks(300, 110, 128, 0.6), 170);
    ridge(g, ["#a3bff5", "#e2dffb"], peaks(330, 95, 158, 3.4), 150);
    ridge(g, ["#bfe5b8", "#e4f2c4"], (x) => 372 - 10 * Math.sin(x * 0.02), 200);
  });

/** Due quadretti, in raggi del pupo */
const PAIR = 0.84;

/** Scacchi lavanda e panna: un quadretto ogni 0,42 */
export function checker() {
  const t = draw(256, 256, (g) => {
    g.fillStyle = "#fff6e2";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#b9a2f2";
    g.fillRect(0, 0, 128, 128);
    g.fillRect(128, 128, 128, 128);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.setScalar(1 / PAIR);
  return t;
}

/**
 * Stende gli scacchi su un solido con la pianta tonda, centrato: dritti sopra, avvolti intorno
 * ai lati. `pairs` è quante coppie di quadretti ci stanno nel giro, intere: niente giunta.
 */
export function wrap(source: THREE.BufferGeometry, pairs: number) {
  // lati lisci: con una normale per faccia il contorno mosso li staccherebbe
  const g = toCreasedNormals(source, 0.7);
  const p = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  const up = new THREE.Vector3();
  const TURN = Math.PI * 2;
  for (let i = 0; i < p.count; i += 3) {
    const tri = [a, b, c].map((v, k) => v.fromBufferAttribute(p, i + k));
    up.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    const flat = Math.abs(up.y) > 0.6;
    const first = Math.atan2(a.z, a.x);
    for (const [k, v] of tri.entries()) {
      if (flat) {
        uv.setXY(i + k, v.x, v.z);
        continue;
      }
      let t = Math.atan2(v.z, v.x);
      if (t - first > Math.PI) t -= TURN;
      if (first - t > Math.PI) t += TURN;
      uv.setXY(i + k, (t / TURN) * pairs * PAIR, v.y);
    }
  }
  return g;
}
