import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { random } from "../config";

/*
 * Le superfici disegnate del salotto: tappeto, foto di famiglia, scacchi del tavolino.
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

/**
 * La Via Lattea, da illustrazione: un nastro di luce morbida che taglia il cielo in diagonale,
 * dal turchese al rosa, con veli di polvere viola allungati nel suo verso, stelle a quattro
 * punte e colline basse. Il nastro si dipinge su un asse inclinato: x lungo, y di traverso.
 */
export const milkyWay = () =>
  draw(1280, 800, (g) => {
    const rnd = random(33);
    const bell = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const sky = g.createLinearGradient(0, 0, 420, 800);
    sky.addColorStop(0, "#1b1d5c");
    sky.addColorStop(0.45, "#3a3598");
    sky.addColorStop(0.8, "#7a55b8");
    sky.addColorStop(1, "#e08bc0");
    g.fillStyle = sky;
    g.fillRect(0, 0, 1280, 800);

    const TILT = -0.98; // circa 56 gradi
    /** Pennellata sfumata, lunga l e larga w, appena storta rispetto al nastro */
    const stroke = (
      color: string,
      x: number,
      y: number,
      l: number,
      w: number,
      alpha: number,
      twist = 0,
    ) => {
      g.save();
      g.translate(640, 400);
      g.rotate(TILT);
      g.translate(x, y);
      g.rotate(twist);
      g.scale(l, w);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      f.addColorStop(0, color);
      f.addColorStop(0.45, `${color}8c`);
      f.addColorStop(1, `${color}00`);
      g.globalAlpha = alpha;
      g.fillStyle = f;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    /** Il nastro serpeggia appena e si apre al centro */
    const sway = (x: number) => 26 * Math.sin(x * 0.0062 + 0.6);
    const open = (x: number) => 0.9 + 0.7 * Math.exp(-((x / 330) ** 2));

    // aloni larghi: turchese da una parte, rosa dall'altra
    for (let i = 0; i < 9; i++) {
      const x = -640 + i * 160;
      stroke("#3fb4e0", x, sway(x) - 95 * open(x), 260, 130 * open(x), 0.42);
      stroke("#e86fc4", x, sway(x) + 95 * open(x), 260, 130 * open(x), 0.42);
    }
    // corpo del nastro
    for (let i = 0; i < 90; i++) {
      const x = -720 + rnd() * 1440;
      const y = sway(x) + bell() * 105 * open(x);
      const tint =
        y < sway(x) - 20 ? "#9fe0f5" : y > sway(x) + 20 ? "#ffb3dc" : "#fff0dc";
      stroke(
        tint,
        x,
        y,
        130 + rnd() * 130,
        24 + rnd() * 28,
        0.26,
        bell() * 0.12,
      );
    }
    // cuore chiaro
    for (let i = -2; i <= 2; i++)
      stroke("#fff6e2", i * 120, sway(i * 120), 190, 48 * open(i * 120), 0.5);
    // veli di polvere: lunghi, sottili, a ciuffi
    for (let i = 0; i < 46; i++) {
      const x = -640 + rnd() * 1280;
      const side = i % 3 === 0 ? 1 : -0.25;
      const y = sway(x) + side * 34 * open(x) + bell() * 26;
      stroke(
        i % 2 ? "#4a3398" : "#6b3fa6",
        x,
        y,
        70 + rnd() * 110,
        9 + rnd() * 13,
        0.55,
        bell() * 0.3,
      );
    }
    // stelle: polvere fitta nel nastro, rada fuori
    const dot = (x: number, y: number, r: number) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    const tints = ["#ffffff", "#fff0c4", "#d8f3ff", "#ffd9ee"];
    g.save();
    g.translate(640, 400);
    g.rotate(TILT);
    for (let i = 0; i < 620; i++) {
      const x = -740 + rnd() * 1480;
      g.globalAlpha = 0.55 + rnd() * 0.45;
      g.fillStyle = tints[i % 4];
      dot(x, sway(x) + bell() * 165 * open(x), 1.8 + rnd() * 2.6);
    }
    g.restore();
    for (let i = 0; i < 170; i++) {
      g.globalAlpha = 0.5 + rnd() * 0.5;
      g.fillStyle = tints[i % 4];
      dot(rnd() * 1280, rnd() * 700, 2 + rnd() * 2.8);
    }
    // stelle grandi a quattro punte
    g.globalAlpha = 1;
    g.fillStyle = "#ffffff";
    for (const [x, y, r] of [
      [170, 150, 26],
      [395, 95, 15],
      [300, 370, 18],
      [110, 520, 14],
      [1120, 470, 26],
      [930, 610, 16],
      [1190, 210, 15],
      [700, 330, 20],
    ]) {
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const t = (i * Math.PI) / 2;
        const n = t + Math.PI / 2;
        if (!i) g.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
        g.quadraticCurveTo(x, y, x + Math.cos(n) * r, y + Math.sin(n) * r);
      }
      g.fill();
      dot(x, y, r * 0.2);
    }
    // colline basse
    const hill = (color: string, base: number, tall: number, k: number) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 800);
      for (let x = 0; x <= 1280; x += 20)
        g.lineTo(x, base - tall * (0.5 + 0.5 * Math.sin(x * 0.0048 + k)));
      g.lineTo(1280, 800);
      g.fill();
    };
    hill("#5a4aa8", 770, 60, 2.4);
    hill("#2c2466", 800, 58, 0.3);
  });

/** Due quadretti, in raggi del pupo */
const PAIR = 0.84;

/** Scacchi gialli e panna: un quadretto ogni 0,42 */
export function checker() {
  const t = draw(256, 256, (g) => {
    g.fillStyle = "#fff6e2";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#ffc94f";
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
