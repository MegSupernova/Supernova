import * as THREE from "three";
import {
  type RoomCard,
  setupClientRoomCard,
} from "../../../RoomCard/RoomCard.client";
import type { Room } from "../Room";

const MOVING = new Set(["tulipani", "pianta", "pinguino"]);
const LAMP = "lampada";
const SMALLEST = 24;

export function createThings(
  ui: HTMLElement,
  events: {
    room: () => Room | null;
    ready: () => boolean;
    onPortfolio: () => void;
    still: () => boolean;
    onMove: () => void;
  },
) {
  const group = ui.querySelector<HTMLElement>("[data-world-things]");
  const buttons = new Map<string, HTMLElement>();
  const cards = new Map<string, RoomCard>();
  const abort = new AbortController();
  for (const b of group?.querySelectorAll<HTMLElement>("[data-thing]") ?? []) {
    const id = b.dataset.thing as string;
    buttons.set(id, b);
    if (b instanceof HTMLAnchorElement) continue;
    b.addEventListener("click", () => api.use(id), { signal: abort.signal });
    if (id === LAMP) {
      b.ariaPressed = "false";
      continue;
    }
    b.addEventListener(
      "focus",
      () => b.matches(":focus-visible") && api.brush(id),
      { signal: abort.signal },
    );
    b.addEventListener("blur", () => api.leave(id), { signal: abort.signal });
  }
  for (const c of ui.querySelectorAll<HTMLDialogElement>("[data-room-card]"))
    cards.set(c.dataset.roomCard as string, setupClientRoomCard(c));

  const corner = new THREE.Vector3();
  let usable = false;
  let lit: Room | null = null;
  const works = (id: string) => !(events.still() && MOVING.has(id));
  const light = (on: boolean) => {
    lit?.leave(LAMP);
    lit = on ? events.room() : null;
    lit?.poke(LAMP);
    buttons.get(LAMP)?.setAttribute("aria-pressed", String(on));
    events.onMove();
  };

  const api = {
    brush(id: string) {
      if (!api.usable || !works(id)) return;
      if (id === LAMP) light(true);
      else if (MOVING.has(id)) events.room()?.poke(id);
      events.onMove();
    },
    leave(id: string) {
      if (id === LAMP) light(false);
      else events.room()?.leave(id);
      events.onMove();
    },
    byHover: (id: string) => id === LAMP || MOVING.has(id),
    get usable() {
      return usable && !api.open;
    },
    get open() {
      for (const c of cards.values()) if (c.open) return true;
      return false;
    },
    at(ray: THREE.Raycaster): string | null {
      let best: string | null = null;
      let near = Number.POSITIVE_INFINITY;
      for (const [id, hit] of events.room()?.things ?? []) {
        if (!works(id)) continue;
        const [first] = ray.intersectObject(hit, false);
        if (first && first.distance < near) {
          near = first.distance;
          best = id;
        }
      }
      return best;
    },
    use(id: string) {
      if (!api.usable) return;
      if (id === "computer") events.onPortfolio();
      else if (id === LAMP) light(!lit);
      else if (MOVING.has(id)) {
        events.room()?.poke(id);
        events.room()?.leave(id);
        events.onMove();
      } else {
        const by = buttons.get(id);
        if (by instanceof HTMLAnchorElement)
          window.open(by.href, "_blank", "noopener");
        else if (by) cards.get(id)?.show(by);
      }
    },
    place(camera: THREE.Camera, w: number, h: number, lift: number) {
      usable = events.ready();
      if (group && group.hidden === usable) group.hidden = !usable;
      if (!usable && lit) light(false);
      const room = events.room();
      if (!usable || !room) return;
      for (const [id, b] of buttons) {
        const hit = room.things.get(id);
        b.hidden = !hit || !works(id);
        if (!hit) continue;
        const { width, height, depth } = (hit.geometry as THREE.BoxGeometry)
          .parameters;
        let x0 = w;
        let x1 = 0;
        let y0 = h;
        let y1 = 0;
        hit.updateWorldMatrix(true, false);
        for (let i = 0; i < 8; i++) {
          corner
            .set(
              (i & 1 ? 0.5 : -0.5) * width,
              (i & 2 ? 0.5 : -0.5) * height,
              (i & 4 ? 0.5 : -0.5) * depth,
            )
            .applyMatrix4(hit.matrixWorld)
            .project(camera);
          const x = (corner.x * 0.5 + 0.5) * w;
          const y = (0.5 - corner.y * 0.5) * h - lift;
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
        x0 = Math.max(0, x0);
        x1 = Math.min(w, x1);
        const bw = Math.max(SMALLEST, x1 - x0);
        const bh = Math.max(SMALLEST, y1 - y0);
        const to = `translate(${x0.toFixed(0)}px, ${y0.toFixed(0)}px)`;
        if (b.style.transform !== to) b.style.transform = to;
        b.style.width = `${bw.toFixed(0)}px`;
        b.style.height = `${bh.toFixed(0)}px`;
      }
    },
    close() {
      for (const c of cards.values()) if (c.open) c.shut();
    },
    dispose() {
      abort.abort();
      if (group) group.hidden = true;
      for (const c of cards.values()) c.dispose();
    },
  };
  return api;
}
