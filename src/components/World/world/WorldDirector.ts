import * as THREE from "three";
import { setAmbience } from "../../../scripts/ambience";
import { getLenis } from "../../../scripts/lenis";
import { isMotionPaused } from "../../../scripts/motion";
import { playClick } from "../../../scripts/sound";
import type { FallState } from "../../Pupo/Pupo.fall";
import type { PupoDirector, PupoPose, PupoStage } from "../../Pupo/Pupo.scene";
import { createWorks } from "../../Works/Works.client";
import { createBackButton, type Side } from "./backButton";
import { createBloom } from "./bloom";
import { createCameraController } from "./CameraController";
import { createCharacterController } from "./CharacterController";
import { createThings } from "./ciao/things";
import { createUnderHouse } from "./ciao/under";
import {
  DESTINATIONS,
  type Destination,
  layoutFor,
  smooth,
  type WorldLayout,
} from "./config";
import { createSunglasses } from "./contact/lounge";
import { createEnvironment, type Environment } from "./EnvironmentManager";
import { createKeyPad } from "./KeyPad";
import { breathe, disposeTree, pace } from "./kit";
import { paintBackdrop } from "./PaintedBackdrop";
import { paintGates, paintMeadow, paintTrees } from "./PaintedPlants";
import { AFTER, BEFORE, createPortalNavigation } from "./PortalNavigation";
import { createPortalSystem, type PortalSystem, STENCIL } from "./PortalSystem";
import type { Room, RoomSpec } from "./Room";
import { CIAO, createRoomCiao } from "./RoomCiao";
import { CONTACTS, createRoomContacts } from "./RoomContacts";
import { createRoomStudio, STUDIO } from "./RoomStudio";
import { createScrollDoor, type ScrollPlace, SLACK } from "./ScrollDoor";
import { createSlideFrame } from "./slideFrame";
import { photograph } from "./studio/outlook";
import { WorldPath } from "./WorldPath";

const INTRO = 3;
const GROW = 2.3;

type Rooms = Record<Destination, Room>;

/** Occhiali e tasti si fanno prima, a pezzi: insieme alla regia erano un blocco solo */
export async function prepareProps(stage: PupoStage, ui: HTMLElement) {
  await pace();
  const shades = createSunglasses(stage.model.eyes);
  await pace();
  const pads = ui.querySelector<HTMLElement>("[data-world-keys]");
  const keyPad = pads ? createKeyPad(pads) : null;
  await pace();
  return { shades, keyPad };
}

export function createWorldDirector(
  stage: PupoStage,
  layer: HTMLElement,
  ui: HTMLElement,
  { shades, keyPad }: Awaited<ReturnType<typeof prepareProps>>,
): PupoDirector & {
  meadow: Promise<void>;
  openPortals: () => Promise<void>;
  go: (d: Destination) => void;
  goStraight: (d: Destination, below?: boolean) => void;
  reopen: (d: Destination) => void;
  close: () => Promise<void>;
  debug: () => unknown;
} {
  const { renderer, scene, camera, body, lighting, canvas, lowPower } = stage;
  const home = canvas.parentElement as HTMLElement;
  const homeNext = canvas.nextSibling;
  const still = () => stage.reducedMotion.matches;

  let layout: WorldLayout = layoutFor(layer.clientWidth / layer.clientHeight);
  let paths = {} as Record<Destination, WorldPath>;
  let specs = {} as Record<Destination, RoomSpec>;
  let env: Environment;
  let portals: PortalSystem | null = null;
  let rooms: Rooms | null = null;
  camera.far = 360;
  const world = new THREE.Group();
  let planted = false;
  let ready = false;
  let wantPortals = false;
  let building = 0;
  let raising = 0;

  /** Gli shader un oggetto alla volta: compilarli tutti insieme bloccava la pagina */
  const prepare = async (
    root: THREE.Object3D,
    lit: THREE.Scene,
    jobs: (Promise<unknown> | undefined)[],
  ) => {
    const parts: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) parts.push(o);
    });
    for (const part of parts) {
      await pace();
      jobs.push(renderer.compileAsync(part, camera, lit).catch(() => {}));
      // al primo disegno three.js le misura tutte insieme
      if (part instanceof THREE.InstancedMesh) part.computeBoundingSphere();
      else if (part instanceof THREE.Mesh)
        part.geometry.computeBoundingSphere();
    }
  };
  /** Il primo uso di uno shader interroga la scheda grafica: meglio qui, uno per volta */
  const wake = async () => {
    for (const program of [...(renderer.info.programs ?? [])]) {
      await pace();
      program.getUniforms();
      program.getAttributes();
    }
  };

  const makeGround = async (next: WorldLayout) => {
    const { portrait } = next;
    const specs = {
      ciao: CIAO(portrait),
      lavori: STUDIO(portrait),
      contatti: CONTACTS(portrait),
    };
    const paths = {} as Record<Destination, WorldPath>;
    for (const d of DESTINATIONS)
      paths[d] = new WorldPath(d, next.portals[d], specs[d].stop);
    const env = await createEnvironment(paths, lowPower);
    await breathe();
    paintBackdrop(env, portrait ? 0.5 : 2);
    await breathe();
    paintTrees(env.group, env.breeze);
    paintMeadow(env.group, env.breeze);
    return { specs, paths, env };
  };
  const makePortals = async (
    next: WorldLayout,
    ground: Environment,
    stale: () => boolean,
  ) => {
    const { portrait } = next;
    await breathe();
    if (stale()) return null;
    const made = await createPortalSystem(next.portals, {
      portrait,
      lowPower,
      breeze: ground.breeze,
    });
    paintGates(made.group, ground.breeze);
    const tex = scene.environment;
    const place = next.portals;
    const back = (d: Destination) => made.portals[d].back;
    const make: Record<Destination, () => Promise<Room>> = {
      ciao: () =>
        createRoomCiao(place.ciao, back("ciao"), tex, lowPower, portrait),
      lavori: async () => {
        setShadow(1);
        const photo = photograph(renderer, scene, ground.group);
        if (!active) setShadow(0);
        const outside = await photo;
        return createRoomStudio(
          place.lavori,
          back("lavori"),
          tex,
          lowPower,
          portrait,
          outside,
        );
      },
      contatti: () =>
        createRoomContacts(
          place.contatti,
          back("contatti"),
          tex,
          lowPower,
          portrait,
        ),
    };
    const list = {} as Rooms;
    const drop = () => {
      made.dispose();
      for (const d of DESTINATIONS) list[d]?.dispose();
      return null;
    };
    for (const d of DESTINATIONS) {
      await breathe();
      if (stale()) return drop();
      list[d] = await make[d]();
    }
    const jobs = [keyPad?.compile(renderer).catch(() => {})];
    await prepare(made.group, scene, jobs);
    for (const d of DESTINATIONS)
      await prepare(list[d].scene, list[d].scene, jobs);
    await Promise.all(jobs);
    await wake();
    relight(list); // il contesto può essersi perso e ritrovato durante la costruzione
    return stale() ? drop() : { portals: made, rooms: list, drop };
  };

  const relight = (rooms: Rooms) => {
    for (const d of DESTINATIONS) rooms[d].relight(scene.environment);
  };

  async function plant() {
    const id = ++building;
    layout = layoutFor(layer.clientWidth / layer.clientHeight);
    const ground = await makeGround(layout);
    if (id !== building) return ground.env.dispose();
    ({ specs, paths, env } = ground);
    world.add(env.group);
    scene.add(world);
    world.visible = active;
    const jobs: Promise<unknown>[] = [];
    await prepare(world, scene, jobs);
    await Promise.all(jobs);
    await wake();
    if (id !== building) return;
    world.visible = true;
    renderer.render(scene, camera);
    world.visible = active;
    if (!active) renderer.render(scene, camera);
    planted = true;
    ui.classList.add("is-live");
    stage.invalidate();
    checkLayout();
  }
  async function build() {
    wantPortals = true;
    if (!planted) return;
    const id = building;
    raising = id;
    const made = await makePortals(layout, env, () => id !== building);
    if (!made) return;
    ({ portals, rooms } = made);
    world.add(portals.group);
    await warmUp(made.rooms);
    if (id !== building) return;
    ready = true;
    stage.invalidate();
  }
  async function warmUp(rooms: Rooms) {
    if (active) return;
    const draw = (what: THREE.Scene, shadows: number) => {
      const culled: THREE.Object3D[] = [];
      what.traverse((o) => {
        if (!o.frustumCulled) return;
        o.frustumCulled = false;
        culled.push(o);
      });
      setShadow(shadows);
      world.visible = what === scene;
      renderer.render(what, camera);
      for (const o of culled) o.frustumCulled = true;
      world.visible = false;
      setShadow(0);
      renderer.render(scene, camera);
    };
    for (const what of [scene, ...DESTINATIONS.map((d) => rooms[d].scene)]) {
      await breathe();
      if (active || dead) return;
      draw(what, 1);
    }
  }

  let relayTimer = 0;
  let relaying = false;
  const checkLayout = () => {
    window.clearTimeout(relayTimer);
    relayTimer = window.setTimeout(relayout, 300);
  };
  async function relayout() {
    if (!planted) return;
    const next = layoutFor(layer.clientWidth / layer.clientHeight);
    if (next === layout) {
      if (relaying) building++;
      relaying = false;
      if (wantPortals && !ready && raising !== building) build();
      return;
    }
    if (hero.dest) return;
    const id = ++building;
    relaying = true;
    const ground = await makeGround(next);
    const made = wantPortals
      ? await makePortals(next, ground.env, () => id !== building)
      : null;
    if (id !== building || (wantPortals && !made) || hero.dest) {
      ground.env.dispose();
      made?.drop();
      if (id === building) relaying = false;
      return;
    }
    relaying = false;
    teardown();
    layout = next;
    ({ specs, paths, env } = ground);
    world.add(env.group);
    if (made) {
      ({ portals, rooms } = made);
      world.add(portals.group);
    }
    ready = !!made;
    scene.add(world);
    cam.snap(0);
    stage.invalidate();
  }
  function teardown() {
    scene.remove(world);
    world.clear();
    env.dispose();
    portals?.dispose();
    for (const d of DESTINATIONS) rooms?.[d]?.dispose();
    portals = null;
    rooms = null;
  }

  const cam = createCameraController(() => layout);
  let wanted: Destination | null = null;
  const hero = createCharacterController(
    () => paths,
    () => specs,
    {
      onEnter(d) {
        leftFrom = d;
        lock();
        nav.enter(d, true);
      },
      onArrive(d) {
        if (!closing) arrived(d);
      },
      onHome() {
        left(leftFrom);
        unlock();
        const next = wanted;
        wanted = null;
        if (next) confirm(next);
        else checkLayout();
      },
    },
  );
  let leftFrom: Destination | null = null;
  function left(d: Destination | null) {
    works.reset();
    nav.leave(d);
  }
  let selected: Destination | null = null;
  const sheet = ui.querySelector<HTMLElement>('[data-world-panel="contatti"]');

  const back = createBackButton(ui, still);
  function arrived(d: Destination, side: Side = 1, quick = false) {
    if (d === "lavori") works.prepare();
    nav.arrived(d, quick);
    if (!under.open) back.show(side, d === "ciao");
  }
  const goUnder = (on: boolean) => {
    if (hero.dest === "lavori") return works.toggle(on);
    if (on === under.open) return;
    under.toggle(on);
    if (on) back.hide(-1);
    else back.show(-1, true, 0.45);
  };

  const driving = () => hero.mode === "driving";
  const away = () => hero.mode !== "meadow" && !driving();
  const nav = createPortalNavigation(ui, {
    onSelect(d) {
      selected = d;
      hero.select(d);
      stage.invalidate();
    },
    onKeys: () => stage.invalidate(),
    onConfirm: (d) => confirm(d),
    onBack() {
      if (works.page) works.back();
      else if (works.moving) works.forget();
      else goHome();
    },
    onStep(down, { repeat, page }) {
      if (!place()) return;
      if (works.stepped) {
        if (!repeat) step(down);
        return;
      }
      const text = readable() ?? sheet;
      const left = text
        ? down
          ? text.scrollHeight - text.clientHeight - text.scrollTop
          : text.scrollTop
        : 0;
      if (text?.offsetHeight && left > (down ? SLACK : 1))
        text.scrollBy({
          top: (down ? 1 : -1) * (page ? text.clientHeight * 0.85 : 90),
          behavior: still() || repeat ? "auto" : "smooth",
        });
      else if (!repeat) step(down);
    },
    onEdge(end) {
      if (!place()) return;
      const text = readable() ?? sheet;
      text?.scrollTo({
        top: end ? text.scrollHeight : 0,
        behavior: still() ? "auto" : "smooth",
      });
    },
    canChoose: () => active && intro > 0.75 && keep > 0.9 && !away(),
    canDrive: () => !still(),
    isWaiting: () => active && keep > 0.9 && !hero.dest && !closing,
    isDriving: driving,
    isAway: away,
  });

  const under = createUnderHouse(layer, ui, still, () => stage.invalidate());
  const works = createWorks(
    layer.parentElement as HTMLElement,
    ui.querySelector("[data-works]") as HTMLElement,
    {
      still,
      onPage: (open) => back.swap(open),
      onDraw: () => stage.invalidate(),
    },
  );
  const BELOW: Partial<Record<Destination, typeof under | typeof works>> = {
    ciao: under,
    lavori: works,
  };
  const lower = () => (under.open ? under : works.open ? works : null);
  const readable = () => lower()?.scroll ?? null;
  const things = createThings(ui, {
    onMove: () => stage.invalidate(),
    room: () => (hero.dest && rooms?.[hero.dest]) || null,
    ready: () =>
      active &&
      hero.dest !== "contatti" &&
      hero.mode === "inside" &&
      cam.inRoom > 0.9 &&
      !lower() &&
      !under.moving &&
      !works.moving &&
      !sliding &&
      !closing,
    onPortfolio: () => goUnder(true),
    still,
  });
  let sliding = false;

  const place = (): ScrollPlace => {
    if (!active || wanted || closing || sliding || things.open) return null;
    if (under.moving || works.moving) return null;
    if (hero.mode === "inside") return lower() ? "under" : "room";
    const settled = Math.abs(layer.getBoundingClientRect().top) < 4;
    return hero.mode === "meadow" && settled && intro > 0.75 ? "meadow" : null;
  };
  let trail: { d: Destination; under: boolean }[] = [];
  const step = (down: boolean) => {
    const at = place();
    if (at === "meadow" && down) {
      confirm("lavori");
      return true;
    }
    // solo nella prova: di là c'è chi ascolta
    if (at === "meadow") window.dispatchEvent(new CustomEvent("pupo:lift"));
    if (works.open && works.step(down)) return true;
    if (at === "under" && !down) {
      goUnder(false);
      return true;
    }
    const here = hero.dest;
    if ((at !== "room" && at !== "under") || !here) return false;
    if (!down) {
      const before = BEFORE[here];
      const last =
        trail.pop() ?? (before && { d: before, under: before === "lavori" });
      if (last) slideTo(last.d, last);
      else goHome();
    } else if (at === "room" && BELOW[here]) goUnder(true);
    else {
      trail.push({ d: here, under: at === "under" });
      slideTo(AFTER[here]);
    }
    return true;
  };
  const scrollDoor = createScrollDoor({
    text: readable,
    holds: () => works.open,
    steps: () => works.stepped,
    place,
    onStep: step,
    strict: still,
  });

  interface Slide {
    /** tempo e strada fatti, da 0 a 1 */
    t: number;
    k: number;
    time: number;
    /** da dove arriva la stanza nuova: 1 dal basso, -1 dall'alto */
    from: number;
    room: boolean;
    shot: boolean;
    panels: { el: HTMLElement; a: number; b: number }[];
    end: () => void;
  }
  let slide: Slide | null = null;
  const frame = createSlideFrame(renderer);
  // tela e pannelli si spostano nello stesso fotogramma: un fotogramma lento non li fa saltare
  const moveSlide = (dt: number) => {
    if (!slide) return;
    slide.t = Math.min(1, slide.t + (dt * 1000) / slide.time);
    slide.k = easeInOut(slide.t);
    for (const { el, a, b } of slide.panels)
      el.style.translate = `0 ${((a + (b - a) * slide.k) * view).toFixed(1)}px`;
    stage.invalidate();
    if (slide.t === 1) endSlide();
  };
  const endSlide = () => {
    const done = slide;
    slide = null;
    frame.release();
    done?.end();
  };

  async function slideTo(
    d: Destination,
    last?: { under: boolean },
    quick = false,
  ) {
    if (!ready || sliding) return;
    back.hide(last ? 1 : -1);
    leftFrom = d;
    sliding = true;
    if (still()) {
      cut(() => {
        sliding = false;
        if ((hero.mode !== "inside" && !quick) || closing) return;
        under.reset();
        works.reset();
        const change = nav.slide(d);
        hero.place(d);
        cam.snap(1);
        change.done();
        if (last?.under) BELOW[d]?.show();
        arrived(d);
        goAfter();
      });
      return;
    }
    const leaving = lower();
    const coming = last?.under ? BELOW[d] : undefined;
    if (!leaving) {
      render();
      frame.take();
    }
    root.classList.add("is-sliding");
    // sotto casa e i progetti spostano la tela fuori: finché si scorre, resta ferma qui
    canvas.style.translate = "none";
    const change = nav.slide(d);
    leaving?.release();
    hero.place(d);
    cam.snap(1);
    coming?.show();
    const from = last ? -1 : 1;
    const panels: Slide["panels"] = [];
    for (const el of [leaving?.panel, change.panel])
      if (el) panels.push({ el, a: 0, b: -from });
    if (coming) panels.push({ el: coming.panel, a: from, b: 0 });
    await new Promise<void>((end) => {
      slide = {
        t: 0,
        k: 0,
        time: quick ? SLIDE_QUICK : SLIDE,
        from,
        room: !coming,
        shot: !leaving,
        panels,
        end,
      };
      moveSlide(0);
    });
    if (!dead) for (const b of [under, works]) if (b !== coming) b.reset();
    for (const { el } of panels) el.style.translate = "";
    canvas.style.translate = "";
    root.classList.remove("is-sliding");
    sliding = false;
    if (dead) return;
    if (hero.dest === d && !closing) {
      change.done();
      arrived(d, from, quick);
    } else if (change.panel) change.panel.inert = false;
    goAfter();
  }

  const backUp = () => {
    works.forget();
    if (works.page) works.back();
    else if (!works.moving) goUnder(false);
  };
  let after: Destination | null = null;
  const goAfter = () => {
    const then = after;
    after = null;
    if (then && active && !closing) goStraight(then);
  };
  let veil: Animation | null = null;
  const page = layer.closest<HTMLElement>("main");
  function goStraight(d: Destination, below = false) {
    if (closing) return;
    things.close();
    if (sliding || veil) {
      after = d;
      return;
    }
    after = null;
    if (hero.dest === d && hero.mode === "inside") {
      backUp();
      return;
    }
    wanted = null;
    trail = [];
    if (active && ready && touched && keep > 0.9) {
      if (hero.mode === "rolling" && hero.dest === d) return;
      intro = 1;
      lock();
      slideTo(d, undefined, true);
      return;
    }
    if (!page) return;
    veil = page.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: VEIL_OUT,
      easing: "ease-in",
      fill: "forwards",
    });
    veil.finished.then(() => jumpTo(d, true, below)).catch(() => {});
  }
  function unveil() {
    if (!veil || !page) return;
    const old = veil;
    veil = null;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        page.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: VEIL_IN,
          easing: "ease-out",
        });
        old.cancel();
        goAfter();
      }),
    );
  }

  let locked = false;
  const lock = () => {
    if (locked) return;
    locked = true;
    const l = getLenis();
    if (l) l.stop();
    else document.documentElement.classList.add("is-scroll-locked");
  };
  const unlock = () => {
    if (!locked) return;
    locked = false;
    const l = getLenis();
    if (l) l.start();
    else document.documentElement.classList.remove("is-scroll-locked");
  };

  const cut = (change: () => void) => {
    layer.classList.add("is-cutting");
    window.setTimeout(() => {
      if (dead) return layer.classList.remove("is-cutting");
      change();
      stage.invalidate();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => layer.classList.remove("is-cutting")),
      );
    }, 220);
  };

  let closing = false;
  let dead = false;

  function confirm(d: Destination) {
    if (closing) return;
    if (!active || intro < 0.75 || keep < 0.9) {
      wanted = d;
      toMeadow();
      return;
    }
    if (sliding) return;
    if (hero.dest === d && hero.mode !== "leaving" && !driving()) {
      backUp();
      return;
    }
    if (driving() && hero.dest === d) {
      leftFrom = d;
      lock();
      nav.enter(d);
      hero.finish();
      return;
    }
    if (hero.dest) {
      wanted = d;
      goHome(d);
      return;
    }
    leftFrom = d;
    lock();
    nav.enter(d);
    if (still())
      cut(() => {
        hero.place(d);
        cam.snap(1);
        arrived(d);
      });
    else hero.go(d);
    stage.invalidate();
  }
  function goHome(next: Destination | null = null) {
    if (!hero.dest || closing || sliding || things.open) return;
    trail = [];
    under.toggle(false);
    works.toggle(false);
    back.hide(1);
    wanted = next;
    nav.depart();
    if (still()) {
      cut(() => {
        hero.place(null);
        cam.snap(0);
        left(leftFrom);
        unlock();
        const w = wanted;
        wanted = null;
        if (w) confirm(w);
      });
    } else hero.leave();
    stage.invalidate();
  }
  function toMeadow() {
    window.dispatchEvent(new CustomEvent("pupo:drop"));
  }

  let jump: Destination | null = null;
  let swift = false;
  let deeper = false;
  function jumpTo(d: Destination, quick: boolean, below = false) {
    jump = d;
    swift = quick;
    deeper = below;
    window.dispatchEvent(
      new CustomEvent("pupo:drop", { detail: { now: true } }),
    );
    stage.invalidate();
  }
  const openJump = () => {
    if (!jump) return;
    const d = jump;
    jump = null;
    intro = 1;
    leftFrom = d;
    lock();
    nav.enter(d);
    hero.place(d);
    cam.snap(1);
    if (deeper) BELOW[d]?.show(false);
    arrived(d, 1, swift);
    unveil();
  };

  let active = false;
  let touched = false;
  let intro = 0;
  let grown = 0;
  let keep = 0;
  let W = 1;
  let H = 1;
  let view = 1;

  let seenW = 0;
  const root = layer.parentElement as HTMLElement;
  const land = layer.closest<HTMLElement>(".Landing");
  const resize = () => {
    // sul telefono, quando il browser nasconde le barre, lo schermo è più alto della sezione:
    // il mondo si allunga verso l'alto, o in cima resta scoperta una striscia
    const over = Math.max(0, window.innerHeight - (land?.clientHeight ?? 0));
    root.style.setProperty("--world-lift", `${land ? over : 0}px`);
    W = Math.max(1, layer.clientWidth);
    H = Math.max(1, layer.clientHeight);
    view = Math.max(H, window.innerHeight, seenW === W ? view : 0);
    seenW = W;
    canvas.style.height = `${view}px`;
    root.style.setProperty("--world-h", `${view}px`);
    renderer.setSize(W, view, false);
    const off = locked && land ? land.getBoundingClientRect().top : 0;
    if (Math.abs(off) > 0.5) window.scrollTo(0, window.scrollY + off);
    checkLayout();
  };
  const enter = () => {
    active = true;
    layer.prepend(canvas);
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    resize();
    world.visible = true;
  };
  let skyWas = "";
  const setSky = (k: number) => {
    const now = k.toFixed(2);
    if (now === skyWas) return;
    skyWas = now;
    land?.style.setProperty("--sky", now);
  };
  const exit = () => {
    closing = false;
    if (!active) return;
    things.close();
    trail = [];
    under.reset();
    endSlide();
    setSky(0);
    setAmbience(1);
    active = false;
    touched = false;
    intro = grown = 0;
    if (hero.dest) {
      hero.place(null);
      shades.wear(0);
      cam.snap(0);
      back.hide(1);
      left(null);
      unlock();
    }
    nav.clear();
    scene.add(body);
    world.visible = false;
    canvas.style.transform = canvas.style.height = "";
    canvas.style.pointerEvents = "";
    home.insertBefore(canvas, homeNext);
    renderer.autoClear = true;
    renderer.info.autoReset = true;
    renderer.setClearColor(0x000000, 0);
    setPupoStencil(0);
    camera.clearViewOffset();
    setShadow(0);
    ui.classList.remove("is-open");
    stage.fit();
  };

  const keyDir = lighting.key.position.clone();
  const setShadow = (k: number) => {
    const { key } = lighting;
    const c = key.shadow.camera;
    const size = THREE.MathUtils.lerp(1.4, 13, k);
    c.left = c.bottom = -size;
    c.right = c.top = size;
    const far = THREE.MathUtils.lerp(1, 4.6, k);
    key.target.position.set(0, 0, -5.5 * k);
    key.position.copy(keyDir).multiplyScalar(far).add(key.target.position);
    c.near = THREE.MathUtils.lerp(1, 4, k);
    c.far = THREE.MathUtils.lerp(9, 48, k);
    key.shadow.normalBias = THREE.MathUtils.lerp(0.012, 0.04, k);
    c.updateProjectionMatrix();
  };

  stage.model.head.add(shades.group);
  const pupoMats = new Set<THREE.Material>(shades.materials);
  for (const m of stage.model.meshes)
    for (const mat of [m.material].flat()) pupoMats.add(mat);
  let pupoRef = 0;
  const setPupoStencil = (ref: number) => {
    if (ref === pupoRef) return;
    pupoRef = ref;
    for (const m of pupoMats) {
      m.stencilWrite = ref > 0;
      m.stencilRef = ref;
      m.stencilFunc = ref ? THREE.EqualStencilFunc : THREE.AlwaysStencilFunc;
    }
  };

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const throwRay = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    pupoCenter.set(0, hero.dest ? floorY + 1 + pose.hop : 0, 0);
    return ray.ray.distanceSqToPoint(pupoCenter) >= 1.25;
  };
  const thingAt = (e: MouseEvent) =>
    things.usable && throwRay(e) ? things.at(ray) : null;
  const portalAt = (e: PointerEvent | MouseEvent): Destination | null => {
    if (!active || !portals || away() || intro < 0.75 || keep < 0.9)
      return null;
    if (!throwRay(e)) return null;
    // le sagome si coprono (il ponte sta dietro alle altre due): vale la più vicina
    let nearest = Number.POSITIVE_INFINITY;
    let found: Destination | null = null;
    for (const d of DESTINATIONS) {
      const [hit] = ray.intersectObjects(portals.portals[d].hit, false);
      if (!hit || hit.distance >= nearest) continue;
      nearest = hit.distance;
      found = d;
    }
    return found;
  };
  const pupoCenter = new THREE.Vector3();
  let touching: string | null = null;
  const touch = (thing: string | null) => {
    if (thing === touching) return;
    if (touching) things.leave(touching);
    if (thing) things.brush(thing);
    touching = thing;
  };
  let byMouse = false;
  const onDown = (e: PointerEvent) => {
    byMouse = e.pointerType === "mouse";
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !active) return;
    const d = portalAt(e);
    nav.hover(d);
    const thing = thingAt(e);
    canvas.style.cursor =
      d || (thing && !things.byHover(thing)) ? "pointer" : "";
    touch(thing);
  };
  const onClick = (e: MouseEvent) => {
    const thing = thingAt(e);
    if (thing && things.byHover(thing) && byMouse) return;
    if (thing) {
      playClick();
      things.use(thing);
      return;
    }
    const d = portalAt(e);
    if (!d) return;
    playClick();
    confirm(d);
  };
  const onLeave = () => {
    nav.hover(null);
    touch(null);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("click", onClick);
  canvas.addEventListener("pointerleave", onLeave);
  window.addEventListener("pupo:home", exit);
  const onKey = () => {
    if (active) stage.invalidate();
  };
  window.addEventListener("keydown", onKey);

  let time = 0;
  let floorY = -1.06;
  const from = {
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
  };
  const pos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const TAN = Math.tan(THREE.MathUtils.degToRad(13));
  const wind = new THREE.Vector3();
  const pose: PupoPose = {
    quaternion: hero.rolling.pose.quaternion,
    hop: 0,
    stretch: 1,
    moving: false,
    turned: 0,
    gaze: new THREE.Vector2(),
    wind,
  };
  const corner = new THREE.Vector3();
  interface Lens {
    f: number;
    x: number;
    y: number;
  }
  const lens: Lens = { f: 1, x: 0, y: 0 };
  const air: Lens = { f: 1, x: 0, y: 0 };
  let split = false;
  let entering = 1;
  let gap = 0;
  const aim = ({ f, x, y }: Lens) => {
    const full = 2 * f * TAN;
    camera.aspect = 1;
    camera.setViewOffset(full, full, full / 2 - x, full / 2 - y, W, view);
    camera.updateMatrixWorld();
  };

  let sheetW = 0;
  let sheetH = 0;
  const clearSheet = () => {
    if (hero.dest !== "contatti" || !cam.inRoom) return;
    sheetW = sheet?.offsetWidth || sheetW;
    sheetH = sheet?.offsetHeight || sheetH;
    const below = sheetW > W * 0.9;
    const k = smooth(0, 1, cam.inRoom);
    const BODY = THREE.MathUtils.lerp(1.15, 1.4, hero.sit);
    const WIDE = THREE.MathUtils.lerp(1.15, 1.95, hero.sit);
    const top = H * 0.1;
    const bottom = below ? H - sheetH - H * 0.045 : H;
    const right = below ? W : W - sheetW;
    if (Math.min(bottom - top, right) < 60) return;
    const far = camera.position.length();
    const most = Math.min(
      ((bottom - top) * 0.45) / BODY,
      (right * 0.47) / WIDE,
    );
    const fit = Math.min(1, (most * far) / lens.f);
    lens.f *= THREE.MathUtils.lerp(1, fit, k);
    aim(lens);
    corner.set(0, 0.25 * hero.sit, 0).project(camera);
    const wide = (WIDE * lens.f) / far;
    const r = (BODY * lens.f) / far;
    const x = ((corner.x + 1) / 2) * W;
    const y = ((1 - corner.y) / 2) * view;
    const low = y + r - bottom;
    if (low > 0) lens.y -= low * k;
    if (x - wide < 0 || x + wide > right) lens.x += (right / 2 - x) * k;
  };

  const placeButtons = (portals: PortalSystem, lift: number) => {
    for (const d of DESTINATIONS) {
      const { group, door } = portals.portals[d];
      let x0 = 1e9;
      let x1 = -1e9;
      let y0 = 1e9;
      let y1 = -1e9;
      group.updateWorldMatrix(true, false);
      for (const sx of [-1, 1])
        for (const y of [0, door.top]) {
          corner
            .set(sx * door.half, y, 0.1)
            .applyMatrix4(group.matrixWorld)
            .project(camera);
          const px = (corner.x * 0.5 + 0.5) * W;
          const py = (0.5 - corner.y * 0.5) * view - lift;
          x0 = Math.min(x0, px);
          x1 = Math.max(x1, px);
          y0 = Math.min(y0, py);
          y1 = Math.max(y1, py);
        }
      const w = Math.max(44, x1 - x0);
      const h = Math.max(44, y1 - y0);
      const st = nav.buttons[d].style;
      st.width = `${w.toFixed(1)}px`;
      st.height = `${h.toFixed(1)}px`;
      st.transform = `translate(${((x0 + x1 - w) / 2).toFixed(1)}px, ${((y0 + y1 - h) / 2).toFixed(1)}px)`;
    }
  };

  const update = (dt: number, fall: FallState | null): PupoPose | null => {
    const top = layer.getBoundingClientRect().top;
    const vh = window.innerHeight;
    if (!planted || !fall || (fall.home && window.scrollY <= 2)) {
      exit();
      return null;
    }
    if (!active) enter();
    moveSlide(dt);
    const landed = fall.phase === "LANDED" || fall.phase === "SETTLING";
    if (landed || fall.phase === "IMPACT" || fall.phase === "COMPRESSION")
      touched = true;
    else if (fall.phase === "IDLE" || fall.phase === "RETURN") touched = false;
    const paused = isMotionPaused();
    if (!paused) time += dt;
    keep = still()
      ? top < 0.3 * vh
        ? 1
        : 0
      : smooth(0.46 * vh, 0.04 * vh, top);
    if (hero.dest && top > 0.3 * vh) {
      hero.place(null);
      cam.snap(0);
      back.hide(1);
      left(null);
      unlock();
    }
    entering = fall.enter ?? 1;
    hero.approach = still()
      ? 0
      : ROLL_IN * (1 - easeInOut(Math.min(1, entering * 1.15)));
    if (!ready || !landed) intro = 0;
    else if (fall.enter !== undefined) intro = fall.enter;
    else intro = still() ? 1 : Math.min(1, intro + dt / INTRO);
    if (jump && ready && landed && keep > 0.9) openJump();
    const t = intro * INTRO;
    if (!ready) grown = 0;
    else if (fall.enter !== undefined)
      grown = Math.min(1, Math.max(0, (fall.enter - 0.12) / 0.7));
    else grown = still() || !touched ? 1 : Math.min(1, grown + dt / GROW);
    const pull = still() ? 1 : easeInOut(Math.min(1, t / 2.6)) * keep;
    setSky(pull);
    setAmbience(1 - 0.6 * cam.inRoom);
    if (!still() && (intro < 1 || hero.dest)) stage.invalidate();

    const open = intro > 0.75 && keep > 0.9;
    ui.classList.toggle("is-open", open);
    if (driving() && top > 0.03 * vh) hero.leave();
    if (!still()) hero.steer(open && !wanted ? nav.push : null);
    if (open && wanted && !hero.dest) {
      const w = wanted;
      wanted = null;
      confirm(w);
    }

    hero.update(dt);
    const p = hero.position();
    floorY = fall.land.floor;
    world.position.set(-p.x, floorY, -p.z);
    if (rooms)
      for (const d of DESTINATIONS)
        rooms[d].offset.position.copy(world.position);
    const box = home.getBoundingClientRect();
    const own = layer.getBoundingClientRect();
    const land = fall.land;
    const landY = land.y - window.scrollY - own.top;
    pose.hop =
      hero.rolling.pose.hop +
      hero.lift +
      (landed ? land.floor - fall.floor : 0);
    shades.wear(hero.shades);
    pose.stretch = hero.rolling.pose.stretch;
    pose.moving = hero.busy;
    pose.turned = Math.min(1, Math.abs(Math.sin(hero.yaw / 2)) * 1.6);
    pose.gaze.set(0, selected && !hero.dest ? 0.1 : 0.02);
    const path = hero.dest ? paths[hero.dest] : null;
    const heading = path ? path.at(hero.s).heading : 0;
    wind
      .set(-Math.sin(heading), 0.1, -Math.cos(heading))
      .multiplyScalar(hero.v * 0.13);

    stage.placeCamera(true);
    from.pos.copy(camera.position);
    from.target.copy(stage.target);
    cam.update({
      dt,
      s: hero.s,
      path,
      view: hero.dest ? specs[hero.dest].view : null,
      arrived: hero.mode === "inside",
      selected: hero.dest ? null : selected,
      aspect: W / H,
      still: still(),
    });
    if (
      path &&
      !closing &&
      hero.mode === "rolling" &&
      cam.isInside(hero.s, path)
    )
      arrived(path.dest);
    const o = world.position;
    pos.copy(cam.pose.pos).add(o);
    target.copy(cam.pose.target).add(o);
    pos.lerpVectors(from.pos, pos, pull);
    target.lerpVectors(from.target, target, pull);
    camera.position.copy(pos);
    camera.lookAt(target);
    const lift = Math.max(0, own.top);
    canvas.style.transform = `translateY(${-lift}px)`;
    canvas.style.pointerEvents = top > 0.3 * vh ? "none" : "";
    const f0 = land.size / 2 / TAN;
    const f1 = H / 2 / Math.tan(THREE.MathUtils.degToRad(cam.pose.fov / 2));
    lens.f = Math.exp(THREE.MathUtils.lerp(Math.log(f0), Math.log(f1), pull));
    lens.x = THREE.MathUtils.lerp(
      box.left + box.width / 2 - own.left,
      W / 2,
      pull,
    );
    lens.y = THREE.MathUtils.lerp(landY, H / 2, pull) + lift;
    split = !landed;
    air.f = box.width / 2 / TAN;
    air.x = box.left + box.width / 2 - own.left;
    air.y = box.top + box.height / 2 - own.top + lift;
    clearSheet();
    aim(lens);

    setShadow(1);
    gap = split ? Math.max(0, land.floor - fall.floor) : 0;
    env.update({
      time,
      gap,
      pupo: p,
      selected: path ? path.dest : selected,
      dt,
      still: still(),
      paused,
    });
    portals?.update({
      dt,
      rise: grown,
      selected: path ? path.dest : selected,
    });
    for (const d of rooms && portals ? DESTINATIONS : []) {
      const here = hero.dest === d;
      rooms?.[d].update({
        time: still() ? 0 : time,
        dt,
        near: here
          ? smooth(0, paths[d].door, hero.s) * 0.6 + 0.4 * cam.inRoom
          : 0,
        focus: portals?.portals[d].focus ?? 0,
        live: here && hero.s > paths[d].door - 2,
        still: still(),
      });
    }
    if (portals) placeButtons(portals, lift);
    things.place(camera, W, view, lift);
    const keysMove = keyPad?.update(dt, {
      open: open && !away(),
      still: still(),
      pressed: nav.pressed,
      hovered: nav.over,
    });
    if (keysMove && !still()) stage.invalidate();
    return pose;
  };

  const ghost = new THREE.Mesh(
    new THREE.SphereGeometry(1.08, 20, 14),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  ghost.castShadow = true;
  ghost.visible = false;
  scene.add(ghost);

  const renderInAir = () => {
    const { contact } = stage;
    const contactWas = contact.visible;
    contact.visible = body.visible = false;
    ghost.visible = !still();
    ghost.position.y = floorY + 1 + gap;
    renderer.render(scene, camera);
    if (rooms)
      for (const d of DESTINATIONS) renderer.render(rooms[d].scene, camera);
    ghost.visible = false;
    body.visible = true;
    contact.visible = contactWas;
    world.visible = false;
    setShadow(still() ? 0 : smooth(2.5, 0, gap));
    stage.placeCamera();
    aim(air);
    renderer.render(scene, camera);
    world.visible = true;
  };

  const bloom = createBloom(renderer);
  const renderBloom = () => {
    const { contact } = stage;
    contact.visible = body.visible = false;
    ghost.visible = true;
    ghost.position.y = floorY + 1;
    renderer.render(scene, camera);
    if (rooms)
      for (const d of DESTINATIONS) renderer.render(rooms[d].scene, camera);
    ghost.visible = false;
    corner.set(0, floorY, 0).project(camera);
    bloom.draw(
      entering / BLOOM,
      (corner.x * 0.5 + 0.5) * W,
      (0.5 - corner.y * 0.5) * view,
      W,
      view,
    );
    renderer.clearDepth();
    body.visible = true;
    world.visible = false;
    renderer.render(scene, camera);
    world.visible = true;
  };

  const render = () => {
    if (!slide && (under.covers || works.covers)) return;
    renderer.info.reset();
    const d = hero.dest;
    const path = d ? paths[d] : null;
    const inside = d && cam.isInside(hero.s, path) ? d : null;
    const gl = renderer.state.buffers.stencil;
    if (inside && rooms) {
      const room = rooms[inside];
      room.scene.add(body);
      setPupoStencil(STENCIL[inside]);
      room.before?.(renderer, camera);
      renderer.setClearColor(room.back, 1);
      gl.setClear(STENCIL[inside]);
      renderer.clear();
      gl.setClear(0);
      const at = (y: number) =>
        renderer.setViewport(0, Math.round(-y * view), W, view);
      if (slide) at(slide.from * (1 - slide.k));
      if (!slide || slide.room) renderer.render(room.scene, camera);
      if (slide?.shot) {
        at(-slide.from * slide.k);
        frame.draw();
      }
      if (slide) at(0);
      return;
    }
    renderer.setClearColor(0x000000, 0);
    gl.setClear(0);
    renderer.clear();
    if (split) {
      renderInAir();
      return;
    }
    if (entering < BLOOM) {
      scene.add(body);
      setPupoStencil(0);
      renderBloom();
      return;
    }
    const beyond = path ? hero.s - path.door : -9;
    if (beyond < 1.25) scene.add(body);
    else body.removeFromParent();
    setPupoStencil(0);
    renderer.render(scene, camera);
    if (!rooms) return;
    for (const r of DESTINATIONS) {
      const mine = r === d && beyond > -1.25;
      if (mine) {
        rooms[r].scene.add(body);
        setPupoStencil(STENCIL[r]);
      }
      renderer.render(rooms[r].scene, camera);
      if (mine) setPupoStencil(0);
    }
    keyPad?.render(renderer, W, view, canvas.getBoundingClientRect());
  };

  const meadow = plant();

  return {
    meadow,
    openPortals: build,
    update,
    render,
    resize,
    restore() {
      if (rooms) relight(rooms);
    },
    get active() {
      return active;
    },
    get busy() {
      return !!slide || hero.busy || (active && intro < 1);
    },
    go: confirm,
    goStraight,
    reopen: (d: Destination) => jumpTo(d, false),
    async close() {
      closing = true;
      wanted = after = jump = null;
      veil?.cancel();
      veil = null;
      things.close();
      back.hide(1);
      if (hero.dest) await nav.depart();
    },
    debug: () => ({
      planted,
      ready,
      active,
      split,
      gap,
      intro,
      keep,
      mode: hero.mode,
      dest: hero.dest,
      s: hero.s,
      v: hero.v,
      yaw: hero.yaw,
      inRoom: cam.inRoom,
      selected,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures,
      geometries: renderer.info.memory.geometries,
      programs: renderer.info.programs?.length,
    }),
    dispose() {
      building++;
      window.clearTimeout(relayTimer);
      exit();
      dead = closing = true;
      wanted = after = jump = null;
      veil?.cancel();
      veil = null;
      unlock();
      if (planted) teardown();
      shades.group.removeFromParent();
      disposeTree(shades.group);
      frame.dispose();
      bloom.dispose();
      ghost.removeFromParent();
      disposeTree(ghost);
      nav.dispose();
      back.dispose();
      keyPad?.dispose();
      under.dispose();
      works.dispose();
      scrollDoor.dispose();
      things.dispose();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pupo:home", exit);
      window.removeEventListener("keydown", onKey);
    },
  };
}

/** Prova senza caduta: un giro intero, e la parte di entrata in cui il prato si allarga */
const ROLL_IN = 2 * Math.PI;
const BLOOM = 0.62;
const SLIDE = 1200;
const SLIDE_QUICK = 700;
const VEIL_OUT = 200;
const VEIL_IN = 350;

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
