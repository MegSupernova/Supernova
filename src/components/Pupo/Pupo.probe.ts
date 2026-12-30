import { canDraw3D } from "./Pupo.graphics";

/** `null`: qui non si può sapere (nei worker WebGL non c'è ovunque), si chieda alla pagina */
const canvas = new OffscreenCanvas(1, 1);
let answer: boolean | null = null;
try {
  answer = canvas.getContext("webgl2")
    ? canDraw3D(new OffscreenCanvas(1, 1))
    : null;
} catch {
  answer = null;
}
self.postMessage(answer);
