import * as THREE from "three";
import { setAmbience } from "../../../scripts/ambience";
import { getLenis } from "../../../scripts/lenis";
import { isMotionPaused, isStill } from "../../../scripts/motion";
import { playClick } from "../../../scripts/sound";
import type { EntranceState } from "../../Pupo/Pupo.entrance";
import {
  PUPO_FLOOR,
  type PupoDirector,
  type PupoPose,
  type PupoStage,
} from "../../Pupo/Pupo.scene";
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
  goStraight: (d: Destination, below?: boolean, veiled?: boolean) => void;
  goHero: () => Promise<boolean>;
  goMeadow: () => Promise<void>;
  reopen: (d: Destination) => void;
  close: () => Promise<void>;
  debug: () => unknown;
} {
  const { renderer, scene, camera, body, lighting, canvas, lowPower } = stage;
  const home = canvas.parentElement as HTMLElement;
  const homeNext = canvas.nextSibling;
  const still = isStill;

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

  const glide = (repeat = false) => (repeat ? "auto" : "smooth");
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
      if (works.stepped || under.stepped) {
        if (!repeat) step(down);
        return;
      }
      if (page && !repeat && works.turn(down)) return;
      const text = readable() ?? sheet;
      const left = text
        ? down
          ? text.scrollHeight - text.clientHeight - text.scrollTop
          : text.scrollTop
        : 0;
      if (text?.offsetHeight && left > (down ? slack() : 1))
        text.scrollBy({
          top: (down ? 1 : -1) * (page ? text.clientHeight * 0.85 : 90),
          behavior: glide(repeat),
        });
      else if (!repeat) step(down);
    },
    onEdge(end) {
      if (!place()) return;
      const text = readable() ?? sheet;
      text?.scrollTo({
        top: end ? text.scrollHeight : 0,
        behavior: glide(),
      });
    },
    canChoose: () => active && intro > 0.75 && !away(),
    canDrive: () => !still(),
    isWaiting: () => active && !hero.dest && !closing,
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
  const slack = () => Math.max(SLACK, works.open ? works.tail : 0);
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
    onSpin: () => hero.spin(),
    still,
  });
  let sliding = false;
  const root = layer.parentElement as HTMLElement;
  const html = document.documentElement;

  const place = (): ScrollPlace => {
    if (!active || wanted || closing || sliding || things.open) return null;
    if (under.moving || works.moving) return null;
    if (hero.mode === "inside") return lower() ? "under" : "room";
    return hero.mode === "meadow" && intro > 0.75 ? "meadow" : null;
  };
  let trail: { d: Destination; under: boolean }[] = [];
  const step = (down: boolean) => {
    const at = place();
    if (at === "meadow" && down) {
      confirm("lavori");
      return true;
    }
    if (at === "meadow") {
      if (still()) goHero(true);
      else window.dispatchEvent(new CustomEvent("pupo:lift"));
      return true;
    }
    if (works.open && works.step(down)) return true;
    if (under.open && under.step(down)) return true;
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
    slack,
    holds: () => works.open || under.steps,
    steps: () => works.stepped || under.stepped,
    place,
    onStep: step,
    strict: still,
  });

  interface Passage {
    time: number;
    /** da dove arriva la stanza nuova: 1 dal basso, -1 dall'alto, 0 dalla linea al centro */
    from: number;
    /** al posto della linea: la pagina vecchia sfuma sopra a quella nuova, mai nel vuoto */
    fade?: boolean;
    /** la tela disegna la pagina nuova; `hero`, che la pagina nuova è la hero */
    room: boolean;
    hero?: boolean;
    shot: boolean;
    /** posizione all'inizio e alla fine, in schermi: 0 è al suo posto */
    panels: { el: HTMLElement; a: number; b: number }[];
  }
  interface Slide extends Passage {
    /** tempo e strada fatti, da 0 a 1 */
    t: number;
    k: number;
    end: () => void;
  }
  const seams = root.querySelectorAll<HTMLElement>("[data-world-seam]");
  /** Quanto si è aperta la linea, sopra e sotto al centro dello schermo */
  const gap = (k: number) => k * Math.max(H / 2, view - H / 2);
  const moveSeam = (t: number, k: number, panels: Passage["panels"]) => {
    const line = easeInOut(Math.min(1, t / SEAM));
    const half = gap(k);
    seams.forEach((el, i) => {
      el.style.transform = `translateY(${(i ? half : -half).toFixed(1)}px) scaleX(${line.toFixed(4)})`;
    });
    for (const { el, b } of panels) {
      const y0 = H / 2 - half - el.offsetTop;
      const y1 = H / 2 + half - el.offsetTop;
      const [top, low] = [y0, y1].map((y) => `${Math.max(0, y).toFixed(1)}px`);
      // chi arriva si vede solo tra le due linee, chi se ne va solo fuori
      el.style.clipPath = b
        ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 0 ${top}, 100% ${top}, 100% ${low}, 0 ${low}, 0 ${top})`
        : `polygon(0 ${top}, 100% ${top}, 100% ${low}, 0 ${low})`;
    }
  };
  let slide: Slide | null = null;
  const frame = createSlideFrame(renderer);
  // tela e pannelli si spostano nello stesso fotogramma: un fotogramma lento non li fa saltare
  const moveSlide = (dt: number) => {
    if (!slide) return;
    slide.t = Math.min(1, slide.t + (dt * 1000) / slide.time);
    if (slide.fade) {
      slide.k = slide.t;
      const covered = slide.panels.some(({ b }) => !b);
      for (const { el, b } of slide.panels) {
        el.style.zIndex = b ? "" : "1";
        el.style.opacity = `${b ? (covered ? 1 : 1 - slide.k) : slide.k}`;
      }
    } else if (!slide.from) {
      slide.k = easeWipe(Math.max(0, (slide.t - SEAM) / (1 - SEAM)));
      moveSeam(slide.t, slide.k, slide.panels);
    } else slide.k = easeInOut(slide.t);
    for (const { el, a, b } of slide.from ? slide.panels : [])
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
  let passing: Promise<void> | null = null;
  /** `settle` rimette in ordine mentre le transizioni CSS sono ancora ferme */
  const pass = (what: Passage, settle: () => void) => {
    const fade = still() && !what.from;
    const how = fade ? { ...what, fade, time: FADE } : what;
    const run = async () => {
      root.classList.add("is-sliding");
      // sotto casa e i progetti spostano la tela fuori: finché si passa, resta ferma qui
      canvas.style.translate = "none";
      await new Promise<void>((end) => {
        slide = { ...how, t: 0, k: 0, end };
        moveSlide(0);
      });
      settle();
      for (const { el } of how.panels)
        el.style.translate =
          el.style.clipPath =
          el.style.opacity =
          el.style.zIndex =
            "";
      for (const el of seams) el.style.transform = "";
      canvas.style.translate = "";
      root.classList.remove("is-sliding");
      html.classList.remove("is-wiping");
      passing = null;
    };
    passing = run();
    return passing;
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
    const leaving = lower();
    const coming = last?.under ? BELOW[d] : undefined;
    if (!leaving) {
      render();
      frame.take();
    }
    const change = nav.slide(d);
    leaving?.release();
    hero.place(d);
    cam.snap(1);
    coming?.show(!quick);
    const from = quick ? 0 : last ? -1 : 1;
    const panels: Slide["panels"] = [];
    for (const el of [leaving?.panel, change.panel])
      if (el) panels.push({ el, a: 0, b: -from || 1 });
    if (coming) panels.push({ el: coming.panel, a: from, b: 0 });
    await pass(
      {
        time: quick ? WIPE : SLIDE,
        from,
        room: !coming,
        shot: !leaving,
        panels,
      },
      () => {
        if (!dead) for (const b of [under, works]) if (b !== coming) b.reset();
      },
    );
    sliding = false;
    if (dead) return;
    if (hero.dest === d && !closing) {
      change.done();
      arrived(d, last ? -1 : 1, quick);
    } else if (change.panel) change.panel.inert = false;
    goAfter();
  }

  /** Si è già nella stanza scelta. `below`: a quello che le sta sotto, dall'inizio; se no alla stanza */
  const backUp = (below?: boolean) => {
    const low = lower();
    works.forget();
    if (works.page) works.back();
    else if (below && low) {
      if (low.stepped || low.scroll.scrollTop) low.show(false);
    } else if (!works.moving) goUnder(!!below);
  };
  let after: [Destination, boolean] | null = null;
  const goAfter = () => {
    const then = after;
    after = null;
    if (then && active && !closing) goStraight(...then);
  };
  let veil: Animation | null = null;
  const page = layer.closest<HTMLElement>("main");
  /** `veiled`: appena entrati la linea del preloader si sta ancora aprendo, un'altra sarebbe troppo */
  function goStraight(d: Destination, below = false, veiled = false) {
    if (closing) return;
    things.close();
    if (sliding || veil) {
      after = [d, below];
      return;
    }
    after = null;
    if (hero.dest === d && hero.mode === "inside") {
      backUp(below && !!BELOW[d]);
      return;
    }
    wanted = null;
    trail = [];
    if (active && ready) {
      if (hero.mode === "rolling" && hero.dest === d && !below) return;
      intro = 1;
      lock();
      slideTo(d, { under: below }, true);
      return;
    }
    // col preloader che sfuma la stanza è già lì sotto: niente velo
    if (ready && veiled && still()) return jumpTo(d, true, below);
    if (ready && !veiled) {
      sliding = true;
      html.classList.add("is-wiping");
      jumpTo(d, true, below);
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

  /** Con meno movimento, tra prato e stanze: si scorre di uno schermo e basta */
  const scrollBy = (from: 1 | -1, change: () => void, end: () => void) => {
    const leaving = lower();
    if (!leaving) {
      render();
      frame.take();
    }
    leaving?.release();
    sliding = true;
    const old = leaving?.panel ?? (hero.dest === "contatti" ? sheet : null);
    change();
    const panels = old ? [{ el: old, a: 0, b: -from }] : [];
    pass({ time: SLIDE, from, room: true, shot: !leaving, panels }, () => {
      if (dead) return;
      under.reset();
      works.reset();
    }).then(() => {
      sliding = false;
      if (!dead) end();
    });
  };
  const heroTexts = document.querySelector<HTMLElement>(".Hero");
  /** Dalla hero al prato, allo stesso modo */
  const rise = () => {
    aimHero();
    drawHero();
    frame.take();
    sliding = true;
    const panels = heroTexts ? [{ el: heroTexts, a: 0, b: -1 }] : [];
    pass(
      { time: SLIDE, from: 1, room: true, shot: true, panels },
      () => {},
    ).then(() => {
      sliding = false;
      goAfter();
    });
  };

  let closing = false;
  let dead = false;

  function confirm(d: Destination) {
    if (closing) return;
    if (!active || intro < 0.75) {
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
      scrollBy(
        1,
        () => {
          hero.place(d);
          cam.snap(1);
        },
        () => {
          if (closing || hero.dest !== d) return;
          arrived(d);
          goAfter();
        },
      );
    else hero.go(d);
    stage.invalidate();
  }
  function goHome(next: Destination | null = null) {
    if (!hero.dest || closing || sliding || things.open) return;
    trail = [];
    back.hide(1);
    wanted = next;
    if (still()) {
      window.dispatchEvent(new CustomEvent("world:place", { detail: null }));
      scrollBy(
        -1,
        () => {
          hero.place(null);
          cam.snap(0);
        },
        () => {
          left(leftFrom);
          unlock();
          const w = wanted;
          wanted = null;
          if (closing) return;
          if (w) confirm(w);
          else goAfter();
        },
      );
      return;
    }
    under.toggle(false);
    works.toggle(false);
    nav.depart();
    hero.leave();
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
    const wipe = html.classList.contains("is-wiping");
    if (wipe) {
      aimHero();
      drawHero();
      frame.take();
    }
    intro = 1;
    leftFrom = d;
    lock();
    nav.enter(d);
    hero.place(d);
    cam.snap(1);
    const coming = deeper ? BELOW[d] : undefined;
    coming?.show(false);
    if (wipe) {
      const panels = coming ? [{ el: coming.panel, a: 0, b: 0 }] : [];
      pass(
        { time: WIPE, from: 0, room: !coming, shot: true, panels },
        () => {},
      ).then(() => {
        sliding = false;
        if (dead || closing || !hero.dest) return;
        arrived(d, 1, true);
        goAfter();
      });
      return;
    }
    arrived(d, 1, swift);
    unveil();
  };

  /** Torna alla hero con la linea, o scorrendo in su; `false` se il mondo non è in scena */
  async function goHero(up = false) {
    if (!active) return false;
    closing = true;
    wanted = after = jump = null;
    things.close();
    await passing;
    if (dead || !active) return true;
    back.hide(1);
    window.dispatchEvent(new CustomEvent("world:place", { detail: null }));
    const leaving = lower();
    if (!leaving) {
      render();
      frame.take();
    }
    leaving?.release();
    shades.wear(0);
    setAmbience(1);
    html.classList.add("is-wiping");
    const old = leaving?.panel ?? (hero.dest === "contatti" ? sheet : null);
    const panels = old ? [{ el: old, a: 0, b: 1 }] : [];
    if (up && heroTexts) panels.push({ el: heroTexts, a: -1, b: 0 });
    await pass(
      {
        time: up ? SLIDE : WIPE,
        from: up ? -1 : 0,
        room: true,
        hero: true,
        shot: !leaving,
        panels,
      },
      () => {
        if (dead) return;
        window.dispatchEvent(new CustomEvent("pupo:home"));
        // la tela è appena tornata nel suo riquadro, vuota: si riempie prima che si veda
        renderer.render(scene, camera);
      },
    );
    return true;
  }

  let active = false;
  let intro = 0;
  let W = 1;
  let H = 1;
  let view = 1;

  let seenW = 0;
  const resize = () => {
    W = Math.max(1, layer.clientWidth);
    H = Math.max(1, layer.clientHeight);
    view = Math.max(H, window.innerHeight, seenW === W ? view : 0);
    seenW = W;
    canvas.style.height = `${view}px`;
    root.style.setProperty("--world-h", `${view}px`);
    renderer.setSize(W, view, false);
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
  const exit = () => {
    closing = false;
    if (!active) return;
    things.close();
    trail = [];
    under.reset();
    endSlide();
    setAmbience(1);
    active = false;
    sliding = false;
    intro = 0;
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
    canvas.style.height = "";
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
    pupoCenter.set(0, hero.dest ? PUPO_FLOOR + 1 + pose.hop : 0, 0);
    return ray.ray.distanceSqToPoint(pupoCenter) >= 1.25;
  };
  const thingAt = (e: MouseEvent) =>
    things.usable && throwRay(e) ? things.at(ray) : null;
  const portalAt = (e: PointerEvent | MouseEvent): Destination | null => {
    if (!active || !portals || away() || intro < 0.75) return null;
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
  const abort = new AbortController();
  const { signal } = abort;
  canvas.addEventListener("pointerdown", onDown, { signal });
  canvas.addEventListener("pointermove", onMove, { signal });
  canvas.addEventListener("click", onClick, { signal });
  canvas.addEventListener("pointerleave", onLeave, { signal });
  window.addEventListener("pupo:home", exit, { signal });
  const onKey = () => {
    if (active) stage.invalidate();
  };
  window.addEventListener("keydown", onKey, { signal });

  let time = 0;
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
  let entering = 1;
  const aim = ({ f, x, y }: Lens) => {
    const full = 2 * f * TAN;
    camera.aspect = 1;
    camera.setViewOffset(full, full, full / 2 - x, full / 2 - y, W, view);
    camera.updateMatrixWorld();
  };

  const HERO: PupoPose = {
    quaternion: new THREE.Quaternion(),
    hop: 0,
    stretch: 1,
    moving: false,
    turned: 0,
    gaze: new THREE.Vector2(),
    wind: new THREE.Vector3(),
  };
  /** Sulla tela a tutto schermo, il pupo dove sta nella hero */
  const aimHero = () => {
    const box = home.getBoundingClientRect();
    const own = layer.getBoundingClientRect();
    stage.placeCamera(true);
    lens.f = box.width / 2 / TAN;
    lens.x = box.left + box.width / 2 - own.left;
    lens.y = box.top + box.height / 2 - own.top;
    aim(lens);
  };
  const drawHero = () => {
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    scene.add(body);
    setPupoStencil(0);
    setShadow(0);
    world.visible = false;
    renderer.render(scene, camera);
    world.visible = true;
    setShadow(1);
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

  const placeButtons = (portals: PortalSystem) => {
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
          const py = (0.5 - corner.y * 0.5) * view;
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

  const update = (
    dt: number,
    entrance: EntranceState | null,
  ): PupoPose | null => {
    if (!planted || !entrance || entrance.home) {
      exit();
      return null;
    }
    if (!active) {
      enter();
      if (still() && !jump && html.classList.contains("is-wiping")) rise();
    }
    moveSlide(dt);
    if (slide?.hero) {
      aimHero();
      return HERO;
    }
    const paused = isMotionPaused();
    // in pausa il paesaggio resta com'è; col movimento ridotto è dritto e fermo da sempre
    const calm = stage.reducedMotion.matches;
    if (!paused) time += dt;
    entering = entrance.enter;
    hero.approach = still()
      ? 0
      : ROLL_IN * (1 - easeInOut(Math.min(1, entering * 1.15)));
    intro = ready ? entering : 0;
    if (jump && ready) openJump();
    const grown = ready
      ? THREE.MathUtils.clamp((entering - 0.12) / 0.7, 0, 1)
      : 0;
    const pull = still() ? 1 : easeInOut(Math.min(1, intro * 1.15));
    setAmbience(1 - 0.6 * cam.inRoom);
    if (!still() && (intro < 1 || hero.dest)) stage.invalidate();

    const open = intro > 0.75;
    ui.classList.toggle("is-open", open);
    hero.steer(open && !wanted && !still() ? nav.push : null);
    if (open && wanted && !hero.dest && !sliding) {
      const w = wanted;
      wanted = null;
      confirm(w);
    }

    hero.update(dt, still());
    const p = hero.position();
    world.position.set(-p.x, PUPO_FLOOR, -p.z);
    if (rooms)
      for (const d of DESTINATIONS)
        rooms[d].offset.position.copy(world.position);
    const box = home.getBoundingClientRect();
    const own = layer.getBoundingClientRect();
    pose.hop = hero.rolling.pose.hop + hero.lift;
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
    const f0 = box.width / 2 / TAN;
    const f1 = H / 2 / Math.tan(THREE.MathUtils.degToRad(cam.pose.fov / 2));
    lens.f = Math.exp(THREE.MathUtils.lerp(Math.log(f0), Math.log(f1), pull));
    lens.x = THREE.MathUtils.lerp(
      box.left + box.width / 2 - own.left,
      W / 2,
      pull,
    );
    lens.y = THREE.MathUtils.lerp(
      box.top + box.height / 2 - own.top,
      H / 2,
      pull,
    );
    if (hero.dest && cam.inRoom && specs[hero.dest].view.upright) {
      const k = smooth(0, 1, cam.inRoom);
      const flat = Math.hypot(target.x - pos.x, target.z - pos.z);
      const tilt = Math.atan2(pos.y - target.y, flat);
      target.y = pos.y - flat * Math.tan(tilt * (1 - k));
      camera.lookAt(target);
      lens.y -= lens.f * Math.tan(tilt * k);
    }
    clearSheet();
    aim(lens);

    setShadow(1);
    env.update({
      time,
      pupo: p,
      selected: path ? path.dest : selected,
      dt,
      still: calm,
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
        time: calm ? 0 : time,
        dt,
        near: here
          ? smooth(0, paths[d].door, hero.s) * 0.6 + 0.4 * cam.inRoom
          : 0,
        focus: portals?.portals[d].focus ?? 0,
        live: here && hero.s > paths[d].door - 2,
        still: still(),
        spun: hero.spun,
      });
    }
    if (portals) placeButtons(portals);
    things.place(camera, W, view);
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

  const bloom = createBloom(renderer);
  const renderBloom = () => {
    const { contact } = stage;
    contact.visible = body.visible = false;
    ghost.visible = true;
    ghost.position.y = PUPO_FLOOR + 1;
    renderer.render(scene, camera);
    if (rooms)
      for (const d of DESTINATIONS) renderer.render(rooms[d].scene, camera);
    ghost.visible = false;
    corner.set(0, PUPO_FLOOR, 0).project(camera);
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
    // la pagina vecchia su tutta la tela, e quella nuova solo tra le due linee
    const band = slide && !slide.from && !slide.fade ? gap(slide.k) : -1;
    if (slide && band >= 0) {
      if (slide.shot) frame.draw();
      renderer.setScissor(0, view - H / 2 - band, W, band * 2);
      renderer.setScissorTest(true);
    }
    const at = (y: number) =>
      renderer.setViewport(0, Math.round(-y * view), W, view);
    /** la pagina vecchia: accanto a quella nuova se si scorre, sopra se sfuma */
    const old = () => {
      if (!slide?.shot || band >= 0) return;
      if (slide.from) at(-slide.from * slide.k);
      frame.draw(slide.fade && slide.room ? 1 - slide.k : 1);
    };
    const rest = () => {
      if (band < 0) old();
      at(0);
      renderer.setScissorTest(false);
    };
    if (slide?.from) at(slide.from * (1 - slide.k));
    if (slide?.hero) {
      drawHero();
      rest();
      return;
    }
    if (inside && rooms) {
      const room = rooms[inside];
      room.scene.add(body);
      setPupoStencil(STENCIL[inside]);
      room.before?.(renderer, camera);
      renderer.setClearColor(room.back, 1);
      if (!slide || slide.from || slide.room) {
        gl.setClear(STENCIL[inside]);
        renderer.clear();
        gl.setClear(0);
      }
      if (!slide || slide.room) renderer.render(room.scene, camera);
      rest();
      return;
    }
    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    gl.setClear(0);
    renderer.clear();
    if (entering < BLOOM && !slide) {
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
    for (const r of DESTINATIONS) {
      const room = rooms?.[r];
      if (!room) break;
      const mine = r === d && beyond > -1.25;
      if (mine) {
        room.scene.add(body);
        setPupoStencil(STENCIL[r]);
      }
      renderer.render(room.scene, camera);
      if (mine) setPupoStencil(0);
    }
    if (slide) rest();
    else keyPad?.render(renderer, W, view, canvas.getBoundingClientRect());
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
    goHero,
    async goMeadow() {
      await passing;
      things.close();
      goHome();
    },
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
      ready,
      intro,
      mode: hero.mode,
      dest: hero.dest,
      s: hero.s,
      spun: hero.spun,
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
      html.classList.remove("is-wiping");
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
      abort.abort();
    },
  };
}

/** Entrando nel prato: un giro intero, e la parte di entrata in cui il prato si allarga */
const ROLL_IN = 2 * Math.PI;
const BLOOM = 0.62;
const SLIDE = 1200;
/** La linea dal centro, coi tempi del preloader; `SEAM` è la parte in cui si disegna */
const WIPE = 1400;
const SEAM = 0.27;
const FADE = 450;
const VEIL_OUT = 200;
const VEIL_IN = 350;

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

const easeWipe = (t: number) =>
  t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
