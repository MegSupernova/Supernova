import * as THREE from "three";
import { setAmbience } from "../../../scripts/ambience";
import { getLenis } from "../../../scripts/lenis";
import { isMotionPaused } from "../../../scripts/motion";
import { playClick } from "../../../scripts/sound";
import type { FallState } from "../../Pupo/Pupo.fall";
import type { PupoDirector, PupoPose, PupoStage } from "../../Pupo/Pupo.scene";
import { createWorks } from "../../Works/Works.client";
import { createBackButton, type Side } from "./backButton";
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
import { breathe, disposeTree } from "./kit";
import { AFTER, BEFORE, createPortalNavigation } from "./PortalNavigation";
import { createPortalSystem, type PortalSystem, STENCIL } from "./PortalSystem";
import type { Room, RoomSpec } from "./Room";
import { CIAO, createRoomCiao } from "./RoomCiao";
import { CONTACTS, createRoomContacts } from "./RoomContacts";
import { createRoomPortfolio, PORTFOLIO } from "./RoomPortfolio";
import { createScrollDoor, type ScrollPlace, SLACK } from "./ScrollDoor";
import { WorldPath } from "./WorldPath";
import { drawWordmark } from "./wordmark";

/*
 * Regia del mondo: mette insieme prato, portali, stanze, pupo e camera.
 *
 * Continuità con la caduta: stesso renderer, stessa scena, stesso pupo. Appena si lascia la
 * hero la tela, che era il riquadro del pupo, si allarga a tutto lo schermo. Il prato è già
 * nella sezione d'arrivo, inquadrato come sarà all'atterraggio; il pupo cade sopra, con la
 * proiezione del suo riquadro. Stesso punto di vista per tutti e due, quindi la profondità
 * è comune e a terra le due proiezioni coincidono. I portali sono già lì: a terra arretra solo
 * la camera.
 *
 * Origine mobile: il pupo resta sempre in x = z = 0 e il mondo gli scorre intorno (le sue
 * luci, il pelo, lo sguardo e il contatto a terra sono scritti per stare lì).
 */

const INTRO = 3; // secondi: la camera arretra, poi si sceglie una porta
const GROW = 2.3; // secondi: i portali che salgono, solo se arrivano a pupo già atterrato

type Rooms = Record<Destination, Room> & {
  lavori: ReturnType<typeof createRoomPortfolio>;
};

export function createWorldDirector(
  stage: PupoStage,
  layer: HTMLElement,
  ui: HTMLElement,
): PupoDirector & {
  /** il prato c'è: da qui il pupo può cadere */
  meadow: Promise<void>;
  /** costruisce portali e stanze, pronti da disegnare */
  openPortals: () => Promise<void>;
  go: (d: Destination) => void;
  /** dal menu: subito nella stanza, senza passare dal prato */
  goStraight: (d: Destination) => void;
  /** già dentro la stanza, senza caduta né viaggio (ricarica in sviluppo) */
  reopen: (d: Destination) => void;
  /** Si va alla hero: chiude il pannello aperto e ferma tutto il resto finché la pagina non
   *  è tornata in cima (`pupo:home`). La promessa si compie a pannello chiuso */
  close: () => Promise<void>;
  debug: () => unknown;
} {
  const { renderer, scene, camera, body, lighting, canvas, lowPower } = stage;
  const home = canvas.parentElement as HTMLElement;
  const homeNext = canvas.nextSibling;
  const still = () => stage.reducedMotion.matches;

  /* ---------- costruzione ---------- */
  let layout: WorldLayout = layoutFor(layer.clientWidth / layer.clientHeight);
  let paths = {} as Record<Destination, WorldPath>;
  let specs = {} as Record<Destination, RoomSpec>;
  let env: Environment;
  let portals: PortalSystem | null = null;
  let rooms: Rooms | null = null;
  camera.far = 360; // il panorama arriva lontano
  const world = new THREE.Group(); // prato e portali, dentro la scena del pupo
  let planted = false; // il prato c'è
  let ready = false; // portali e stanze ci sono
  let wantPortals = false;
  let building = 0;

  /** Strade, prato e panorama per una disposizione (schermo largo o alto) */
  const makeGround = async (next: WorldLayout) => {
    const { portrait } = next;
    const specs = {
      ciao: CIAO(portrait),
      lavori: PORTFOLIO(portrait),
      contatti: CONTACTS(portrait),
    };
    const paths = {} as Record<Destination, WorldPath>;
    for (const d of DESTINATIONS)
      paths[d] = new WorldPath(d, next.portals[d], specs[d].stop);
    return { specs, paths, env: await createEnvironment(paths, lowPower) };
  };
  /** Portali e stanze, a pezzi: la pagina resta fluida mentre si costruiscono.
   *  null se nel frattempo non servono più */
  const makePortals = async (
    next: WorldLayout,
    ground: Environment,
    stale: () => boolean,
  ) => {
    const { portrait } = next;
    await breathe();
    if (stale()) return null;
    const made = createPortalSystem(next.portals, {
      portrait,
      lowPower,
      breeze: ground.breeze,
    });
    const tex = scene.environment;
    const place = next.portals;
    // senza scritta (font o immagine che non arrivano) la stanza c'è lo stesso
    const wordmark = await drawWordmark(
      ui.querySelector<HTMLElement>("[data-works-title]"),
    ).catch(() => null);
    if (stale()) {
      wordmark?.texture.dispose();
      made.dispose();
      return null;
    }
    const back = (d: Destination) => made.portals[d].back;
    const make: { [D in Destination]: () => Rooms[D] } = {
      ciao: () =>
        createRoomCiao(place.ciao, back("ciao"), tex, lowPower, portrait),
      lavori: () =>
        createRoomPortfolio(place.lavori, tex, lowPower, portrait, wordmark),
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
      if (!list.lavori) wordmark?.texture.dispose();
      for (const d of DESTINATIONS) list[d]?.dispose();
      return null;
    };
    const add = <D extends Destination>(d: D) => {
      list[d] = make[d]();
    };
    for (const d of DESTINATIONS) {
      await breathe();
      if (stale()) return drop();
      add(d);
    }
    // shader compilati in parallelo prima di mostrare qualcosa
    await Promise.all([
      renderer.compileAsync(made.group, camera, scene).catch(() => {}),
      ...DESTINATIONS.map((d) =>
        renderer.compileAsync(list[d].scene, camera).catch(() => {}),
      ),
    ]);
    return stale() ? drop() : { portals: made, rooms: list, drop };
  };

  /** Solo il prato: sta nel caricamento iniziale, perché il pupo ci cade sopra */
  async function plant() {
    const id = ++building;
    layout = layoutFor(layer.clientWidth / layer.clientHeight);
    const ground = await makeGround(layout);
    if (id !== building) return ground.env.dispose();
    ({ specs, paths, env } = ground);
    world.add(env.group);
    scene.add(world);
    // shader e texture pronti prima della caduta: nessuno scatto alla partenza
    world.visible = true;
    const job = renderer.compileAsync(scene, camera).catch(() => {});
    world.visible = active;
    await job;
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
    const made = await makePortals(layout, env, () => id !== building);
    if (!made) return;
    ({ portals, rooms } = made);
    world.add(portals.group);
    await warmUp(made.rooms);
    if (id !== building) return;
    ready = true;
    stage.invalidate();
  }
  /** Geometrie, texture e ombre arrivano alla scheda grafica al primo disegno: si fa adesso, un
   *  pezzo per volta, o la caduta comincerebbe con uno scatto */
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
      // quello che si vede resta la hero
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

  /** Telefono ruotato, finestra da larga ad alta: il mondo nuovo si prepara da parte e prende
   *  il posto del vecchio in un colpo, solo a finestra ferma e col pupo sul prato */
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
      // è tornata com'era: quello che si stava preparando non serve
      if (relaying) building++;
      relaying = false;
      if (wantPortals && !ready) build();
      return;
    }
    if (hero.dest) return; // ci ripensa al ritorno (onHome)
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

  /* ---------- pupo, camera, scelta ---------- */
  const cam = createCameraController(() => layout);
  let wanted: Destination | null = null; // scelta fatta prima che il mondo sia pronto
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
  /** Fuori da ogni stanza */
  function left(d: Destination | null) {
    works.reset();
    nav.leave(d);
  }
  let selected: Destination | null = null;
  const sheet = ui.querySelector<HTMLElement>('[data-world-panel="contatti"]');

  const back = createBackButton(ui, still);
  /** Nella stanza: compaiono i testi e il bottone per tornare, dal lato da cui si arriva */
  function arrived(d: Destination, side: Side = 1, quick = false) {
    nav.arrived(d, quick);
    if (d === "lavori") works.show(sliding || quick ? "slide" : "door");
    if (!under.open) back.show(side, d === "ciao");
  }
  /** Da ciao! a sotto casa e ritorno: il bottone sale con la stanza, e con lei ridiscende */
  const goUnder = (on: boolean) => {
    if (on === under.open) return;
    under.toggle(on);
    if (on) back.hide(-1);
    else back.show(-1, true, 0.45);
  };

  const driving = () => hero.mode === "driving";
  /** in viaggio da solo o in una stanza */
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
      // il secondo clic di un doppio clic cade sul bottone del prato, appena comparso
      else if (!works.moving) goHome();
    },
    onStep(down, { repeat, page }) {
      if (!place()) return;
      // prima si scorre il testo, se ce n'è ancora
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
  /** i progetti, a tutto schermo sopra alla stanza Lavori */
  const works = createWorks(
    ui.querySelector('[data-world-panel="lavori"]') as HTMLElement,
    {
      still,
      onPage: (open) => back.swap(open),
      onDraw: () => stage.invalidate(),
      onHold(held) {
        fresh = held;
        if (held) works.stage.prepend(canvas);
        else if (canvas.parentElement === works.stage) layer.prepend(canvas);
      },
      titleFrom: () => {
        const line = rooms?.lavori.line;
        if (!line) return null;
        line.updateWorldMatrix(true, false);
        const at = (x: number, y: number) => {
          corner.set(x, y, 0).applyMatrix4(line.matrixWorld).project(camera);
          return [(corner.x * 0.5 + 0.5) * W, (0.5 - corner.y * 0.5) * view];
        };
        const [x0, y0] = at(-1, 1);
        const [x1] = at(1, 1);
        return { x: x0, y: y0, width: x1 - x0 };
      },
    },
  );
  /** il testo a tutto schermo che si sta leggendo */
  const readable = () =>
    under.open ? under.scroll : works.open ? works.scroll : null;
  /** gli oggetti di ciao! che rispondono al clic, con le loro modaline */
  const things = createThings(ui, {
    onMove: () => stage.invalidate(),
    room: () => rooms?.ciao ?? null,
    ready: () =>
      active &&
      hero.dest === "ciao" &&
      hero.mode === "inside" &&
      cam.inRoom > 0.9 &&
      !under.open &&
      !under.moving &&
      !sliding &&
      !closing,
    onPortfolio: () => goStraight("lavori"),
    still,
  });
  let fresh = false; // la tela è appena entrata nella pagina: un disegno serve comunque
  let sliding = false; // si sta scendendo da una stanza a un'altra

  const place = (): ScrollPlace => {
    if (!active || wanted || closing || sliding || things.open) return null;
    if (under.moving || works.moving) return null;
    if (hero.mode === "inside") return under.open ? "under" : "room";
    const settled = Math.abs(layer.getBoundingClientRect().top) < 4;
    return hero.mode === "meadow" && settled && intro > 0.75 ? "meadow" : null;
  };
  /** Le stanze da cui si è scesi scorrendo: in su si ripassa di lì, poi si torna sul prato */
  let trail: { d: Destination; under: boolean }[] = [];
  /** Lo scroll prosegue: prato, lavori, contatti, ciao!, sotto casa, lavori… */
  const step = (down: boolean) => {
    const at = place();
    if (at === "meadow" && down) {
      confirm("lavori");
      return true;
    }
    if (at === "under" && !down) {
      goUnder(false);
      return true;
    }
    const here = hero.dest;
    if ((at !== "room" && at !== "under") || !here) return false;
    if (works.page && works.step(down)) return true;
    if (!down) {
      const before = BEFORE[here];
      const last = trail.pop() ?? (before && { d: before, under: false });
      if (last) slideTo(last.d, last);
      else goHome();
    } else if (at === "room" && here === "ciao") goUnder(true);
    else {
      trail.push({ d: here, under: at === "under" });
      slideTo(AFTER[here]);
    }
    return true;
  };
  const scrollDoor = createScrollDoor({
    text: readable,
    holds: () => works.open && !under.open,
    place,
    onStep: step,
    strict: still,
  });

  /** La stanza che c'è scorre via verso l'alto, quella sotto arriva e il pupo ci cade dentro.
   *  Risalendo (`last`) è il contrario, e il pupo è già al suo posto; `last.under`: si torna
   *  sotto casa. La tela è una sola: della stanza lasciata resta un fermo immagine */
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
        if (d !== "lavori") works.reset();
        const change = nav.slide(d);
        hero.place(d);
        cam.snap(1);
        change.done();
        if (last?.under) under.show();
        if (d === "lavori") works.show(last ? "end" : "slide");
        arrived(d);
        goAfter();
      });
      return;
    }
    const gone: HTMLElement[] = [];
    let shot: HTMLCanvasElement | null = null;
    if (under.open) gone.push(under.panel);
    else if (!works.covers) {
      render(); // il disegno va copiato nello stesso istante
      shot = document.createElement("canvas");
      shot.width = canvas.width;
      shot.height = canvas.height;
      shot.getContext("2d")?.drawImage(canvas, 0, 0);
      shot.style.height = canvas.style.height;
      shot.style.pointerEvents = "none";
      // dal Portfolio la tela è nella pagina, e scorre via con lei
      if (works.held) works.stage.prepend(shot);
      else {
        layer.append(shot);
        gone.push(shot);
      }
    }
    const root = layer.parentElement;
    root?.classList.add("is-sliding");
    const change = nav.slide(d);
    if (change.panel) gone.push(change.panel);
    under.release();
    works.release();
    if (d === "lavori") works.show(last ? "end" : "slide");
    if (last) hero.place(d);
    else hero.land(d, quick ? 0.15 : undefined);
    cam.snap(1);
    if (last?.under) under.show();
    stage.invalidate();
    const from = last ? -1 : 1;
    const move = (el: HTMLElement, a: number, b: number) =>
      el.animate(
        [{ translate: `0 ${a * H}px` }, { translate: `0 ${b * H}px` }],
        {
          duration: quick ? SLIDE_QUICK : SLIDE,
          easing: "cubic-bezier(0.65, 0, 0.2, 1)",
          fill: "both",
        },
      );
    const moves = [
      move(
        last?.under ? under.panel : d === "lavori" ? works.panel : canvas,
        from,
        0,
      ),
      ...gone.map((el) => move(el, 0, -from)),
    ];
    await Promise.allSettled(moves.map((m) => m.finished));
    if (!last?.under && !dead) under.reset();
    if (hero.dest !== "lavori") works.reset();
    for (const m of moves) m.cancel();
    shot?.remove();
    root?.classList.remove("is-sliding");
    sliding = false;
    // nel frattempo si può essere tornati alla hero, o ripartiti
    if (hero.dest === d && !closing) {
      change.done();
      arrived(d, from, quick);
    } else if (change.panel) change.panel.inert = false;
    goAfter();
  }

  /** Dal menu: dritti alla stanza. Dal prato o da un'altra stanza la nuova sale da sotto; dalla
   *  hero la pagina sfuma e si riapre già lì, col pupo che ci cade dentro */
  let after: Destination | null = null; // scelta mentre si stava già andando altrove
  const goAfter = () => {
    const then = after;
    after = null;
    if (then && active && !closing) goStraight(then);
  };
  let veil: Animation | null = null;
  const page = layer.closest<HTMLElement>("main");
  function goStraight(d: Destination) {
    if (closing) return;
    things.close();
    if (sliding || veil) {
      after = d;
      return;
    }
    if (hero.dest === d && hero.mode === "inside") {
      goUnder(false); // da sotto casa, "ciao!" riporta su
      works.top();
      return;
    }
    wanted = null;
    trail = [];
    if (active && ready && touched && keep > 0.9) {
      if (hero.mode === "rolling" && hero.dest === d) return; // ci sta già entrando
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
    veil.finished.then(() => jumpTo(d, true)).catch(() => {});
  }
  /** La stanza è pronta sotto alla dissolvenza: si riappare */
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

  const pads = ui.querySelector<HTMLElement>("[data-world-keys]");
  const keyPad = pads ? createKeyPad(pads) : null;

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

  /** Dissolvenza al posto del viaggio, con prefers-reduced-motion */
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

  let closing = false; // si sta andando alla hero: niente altri viaggi
  let dead = false; // il mondo è stato smontato: i viaggi a metà non toccano più la pagina

  function confirm(d: Destination) {
    if (closing) return;
    if (!active || intro < 0.75 || keep < 0.9) {
      // dal menu, o prima che i portali siano arrivati: si scende e si parte appena pronti
      wanted = d;
      toMeadow();
      return;
    }
    if (sliding) return;
    if (hero.dest === d && hero.mode !== "leaving" && !driving()) {
      goUnder(false); // da sotto casa, "ciao!" riporta su
      works.top();
      return;
    }
    if (driving() && hero.dest === d) {
      // era già per strada: da qui prosegue da solo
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
    works.hide();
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
  /** La stessa discesa che parte con lo scroll: la pagina la muove la caduta */
  function toMeadow() {
    window.dispatchEvent(new CustomEvent("pupo:drop"));
  }

  /** Direttamente dentro una stanza: dal menu (il pupo ci cade), o ricaricando in sviluppo */
  let jump: Destination | null = null;
  let falling = false;
  function jumpTo(d: Destination, fall: boolean) {
    jump = d;
    falling = fall;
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
    if (falling && !still()) hero.land(d, 0.2);
    else hero.place(d);
    cam.snap(1);
    arrived(d, 1, falling);
    unveil();
  };

  /* ---------- la tela: dal riquadro del pupo a tutta la sezione, e ritorno ---------- */
  let active = false;
  let touched = false; // il pupo ha toccato il prato
  let intro = 0; // 0..1 nel tempo
  let grown = 0; // 0..1: i portali usciti dalla terra
  let keep = 0; // 0..1 con lo scroll: 1 sulla sezione, 0 quando si torna su
  let W = 1;
  let H = 1;
  let view = 1; // altezza della tela: tutto lo schermo, anche con la barra del browser chiusa

  let seenW = 0;
  const resize = () => {
    W = Math.max(1, layer.clientWidth);
    H = Math.max(1, layer.clientHeight);
    view = Math.max(H, window.innerHeight, seenW === W ? view : 0);
    seenW = W;
    canvas.style.height = `${view}px`;
    layer.parentElement?.style.setProperty("--world-h", `${H}px`);
    renderer.setSize(W, view, false);
    // in una stanza la pagina è ferma: resta sulla sezione anche se la finestra cambia misura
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
  /** Il cielo azzurro (CSS, dietro la tela) si apre insieme alla camera */
  const land = layer.closest<HTMLElement>(".Landing");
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
    setSky(0);
    setAmbience(0);
    active = false;
    touched = false;
    intro = grown = 0;
    if (hero.dest) {
      hero.place(null);
      shades.wear(0); // da qui in poi il pupo lo disegna la hero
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

  /** Ombre: nella hero coprono solo il pupo, sul prato anche i portali */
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

  /* ---------- stencil del pupo: dentro una stanza si vede solo attraverso l'apertura ---------- */
  const shades = createSunglasses(stage.model.eyes);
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

  /* ---------- mouse sui portali ---------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  /** Il raggio sotto al mouse; falso se c'è davanti il pupo: si accarezza lui */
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
    for (const d of DESTINATIONS)
      if (ray.intersectObjects(portals.portals[d].hit, false).length) return d;
    return null;
  };
  const pupoCenter = new THREE.Vector3();
  let touching: string | null = null; // l'oggetto sotto al mouse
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
      d || (thing && !things.isPlant(thing)) ? "pointer" : "";
    if (thing && thing !== touching) things.brush(thing);
    touching = thing;
  };
  const onClick = (e: MouseEvent) => {
    const thing = thingAt(e);
    // col mouse le piante hanno già risposto al passaggio
    if (thing && things.isPlant(thing) && byMouse) return;
    if (thing) {
      playClick();
      things.use(thing);
      return;
    }
    const d = portalAt(e);
    if (!d) return;
    playClick(); // le porte 3D non sono elementi della pagina: il tic si chiede qui
    confirm(d);
  };
  const onLeave = () => {
    nav.hover(null);
    touching = null;
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("click", onClick);
  canvas.addEventListener("pointerleave", onLeave);
  // la hero è tornata: si lascia la sezione subito, il disegno potrebbe essere fermo
  window.addEventListener("pupo:home", exit);
  // in pausa il disegno si ferma: un tasto (le frecce che guidano il pupo) lo risveglia
  const onKey = () => {
    if (active) stage.invalidate();
  };
  window.addEventListener("keydown", onKey);

  /* ---------- ogni frame ---------- */
  let time = 0;
  let floorY = -1.06;
  const from = {
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
  };
  const pos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const TAN = Math.tan(THREE.MathUtils.degToRad(13)); // metà del campo della hero (26°)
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
  /** focale e centro ottico, in px della tela */
  interface Lens {
    f: number;
    x: number;
    y: number;
  }
  const lens: Lens = { f: 1, x: 0, y: 0 };
  const air: Lens = { f: 1, x: 0, y: 0 };
  let split = false; // prato e pupo con due proiezioni (in aria)
  let gap = 0; // altezza da terra, in raggi del corpo
  const aim = ({ f, x, y }: Lens) => {
    const full = 2 * f * TAN;
    camera.aspect = 1;
    camera.setViewOffset(full, full, full / 2 - x, full / 2 - y, W, view);
    camera.updateMatrixWorld();
  };

  /** Contatti: il pannello copre la parte bassa (schermi alti) o il lato destro. Il pupo resta
   *  tutto nello spazio libero, anche ruotando il telefono: se serve la scena rimpicciolisce
   *  e si sposta */
  let sheetW = 0;
  let sheetH = 0;
  const clearSheet = () => {
    if (hero.dest !== "contatti" || !cam.inRoom) return;
    // mentre si esce il pannello può essere già nascosto: vale l'ultima misura
    sheetW = sheet?.offsetWidth || sheetW;
    sheetH = sheet?.offsetHeight || sheetH;
    const below = sheetW > W * 0.9;
    const k = smooth(0, 1, cam.inRoom);
    // col pelo; sulla sdraio lo spazio è quello di tutti e due
    const BODY = THREE.MathUtils.lerp(1.15, 1.4, hero.sit);
    const WIDE = THREE.MathUtils.lerp(1.15, 1.95, hero.sit);
    const top = H * 0.1; // sotto la navbar
    const bottom = below ? H - sheetH - H * 0.045 : H; // aria per l'ombra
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
    // fuori dal suo spazio: si rimette al centro
    if (x - wide < 0 || x + wide > right) lens.x += (right / 2 - x) * k;
  };

  /** Lavori: il pupo va a fare la prima O di Portfolio. La scena si sposta e si ingrandisce
   *  finché lui, a terra, riempie il posto vuoto tra le lettere; salti e cadute restano suoi */
  let inTitle = 0;
  const intoTitle = (dt: number) => {
    if (hero.dest !== "lavori") {
      inTitle = 0;
      return;
    }
    // uscendo torna dov'era nella stanza
    inTitle = Math.max(works.seat, inTitle - dt / 0.6);
    const slot = inTitle ? works.slot() : null;
    if (!slot) return;
    const k = works.seat ? inTitle : smooth(0, 1, inTitle);
    const at = canvas.getBoundingClientRect();
    const where = () => {
      corner.set(0, 0, 0).project(camera);
      return [((corner.x + 1) / 2) * W, ((1 - corner.y) / 2) * view];
    };
    aim(lens); // la camera ha ancora la proiezione del frame prima
    const [x0, y0] = where();
    const r = (1.12 * lens.f) / camera.position.length(); // col pelo
    lens.f *= THREE.MathUtils.lerp(1, slot.r / r, k);
    aim(lens);
    const [x1, y1] = where();
    lens.x += THREE.MathUtils.lerp(x0, slot.x - at.left, k) - x1;
    lens.y += THREE.MathUtils.lerp(y0, slot.y - at.top, k) - y1;
  };

  /** Bottoni HTML sopra le aperture 3D */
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
      // mai più piccoli di 44 px: si toccano bene anche da lontano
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
    // la hero ferma in cima: il pupo sta nel suo riquadro, il prato non si vede
    if (!planted || !fall || (fall.home && window.scrollY <= 2)) {
      exit();
      return null;
    }
    if (!active) enter();
    const landed = fall.phase === "LANDED" || fall.phase === "SETTLING";
    // resta vero durante i rimbalzi, fino a quando si torna nella hero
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
    // quasi in cima: se la pagina si sposta mentre si è in una stanza si torna al prato
    if (hero.dest && top > 0.3 * vh) {
      hero.place(null);
      cam.snap(0);
      back.hide(1);
      left(null);
      unlock();
    }
    if (!ready || !landed) intro = 0;
    else intro = still() ? 1 : Math.min(1, intro + dt / INTRO);
    if (jump && ready && landed && keep > 0.9) openJump();
    const t = intro * INTRO;
    // atterrando si trova già tutto al suo posto; chi arriva tardi sale dalla terra
    if (!ready) grown = 0;
    else grown = still() || !touched ? 1 : Math.min(1, grown + dt / GROW);
    // movimento ridotto: la camera non si muove
    const pull = still() ? 1 : easeInOut(Math.min(1, t / 2.6)) * keep;
    setSky(pull);
    // il mare parte quando il pupo tocca il prato (al primo rimbalzo), più lontano nelle stanze.
    // In ciao! continua com'è sul prato
    const indoors = hero.dest === "ciao" ? cam.inRoom : 0;
    const near = touched ? keep : 0;
    setAmbience(near * (1 - 0.6 * (cam.inRoom - indoors)), near * indoors);
    if (!still() && (intro < 1 || hero.dest)) stage.invalidate();

    const open = intro > 0.75 && keep > 0.9;
    ui.classList.toggle("is-open", open);
    // per strada con le frecce e si torna su con la pagina: rotola a casa
    if (driving() && top > 0.03 * vh) hero.leave();
    if (!still()) hero.steer(open && !wanted ? nav.push : null);
    if (open && wanted && !hero.dest) {
      const w = wanted;
      wanted = null;
      confirm(w);
    }

    /* pupo */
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
    const landY = land.y - window.scrollY - own.top; // nella sezione
    // si sta assestando: l'ultimo rimbalzo (un paio di pixel) lo fa il corpo, non la camera
    pose.hop =
      hero.rolling.pose.hop +
      hero.lift +
      (landed ? land.floor - fall.floor : 0);
    shades.wear(hero.shades);
    pose.stretch = hero.rolling.pose.stretch;
    pose.moving = hero.busy;
    // quanto è girato rispetto a chi guarda: oltre un po' non può più guardarti
    pose.turned = Math.min(1, Math.abs(Math.sin(hero.yaw / 2)) * 1.6);
    pose.gaze.set(0, selected && !hero.dest ? 0.1 : 0.02);
    const path = hero.dest ? paths[hero.dest] : null;
    const heading = path ? path.at(hero.s).heading : 0;
    // aria contraria al movimento: il pelo resta indietro
    wind
      .set(-Math.sin(heading), 0.1, -Math.cos(heading))
      .multiplyScalar(hero.v * 0.13);

    /* camera: dalla posa della caduta a quella del mondo */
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
    // lo schermo è già tutto nella stanza: il pannello entra mentre il pupo si ferma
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
    // la tela segue la pagina, ma parte dal bordo alto dello schermo se la sezione è più giù
    const lift = Math.max(0, own.top);
    canvas.style.transform = `translateY(${-lift}px)`;
    // nella hero i bottoni sotto la tela restano cliccabili
    canvas.style.pointerEvents = top > 0.3 * vh ? "none" : "";
    // proiezione: focale e centro ottico in pixel, dalla posa d'atterraggio a quella piena
    const f0 = land.size / 2 / TAN;
    const f1 = H / 2 / Math.tan(THREE.MathUtils.degToRad(cam.pose.fov / 2));
    lens.f = Math.exp(THREE.MathUtils.lerp(Math.log(f0), Math.log(f1), pull));
    lens.x = THREE.MathUtils.lerp(
      box.left + box.width / 2 - own.left,
      W / 2,
      pull,
    );
    lens.y = THREE.MathUtils.lerp(landY, H / 2, pull) + lift;
    // in aria il pupo ha la proiezione del suo riquadro
    split = !landed;
    air.f = box.width / 2 / TAN;
    air.x = box.left + box.width / 2 - own.left;
    air.y = box.top + box.height / 2 - own.top + lift;
    clearSheet();
    intoTitle(dt);
    aim(lens);
    rooms?.lavori.showTitle(works.held ? 0 : 1 - inTitle);

    /* mondo */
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

  /** Fa ombra al posto del pupo mentre cade: lui è disegnato con un'altra proiezione */
  const ghost = new THREE.Mesh(
    new THREE.SphereGeometry(1.08, 20, 14),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  ghost.castShadow = true;
  ghost.visible = false;
  scene.add(ghost);

  /** Prato e pupo in due passate: stessa camera, due proiezioni, profondità in comune */
  const renderInAir = () => {
    const { contact } = stage;
    const contactWas = contact.visible;
    // sul prato il pupo fa ombra da dov'è davvero: scendendo, l'ombra gli viene incontro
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
    // le sue ombre addosso: fini in aria, poi quelle del prato
    setShadow(still() ? 0 : smooth(2.5, 0, gap));
    stage.placeCamera();
    aim(air);
    renderer.render(scene, camera);
    world.visible = true;
  };

  const render = () => {
    if (under.covers || (works.covers && !fresh)) return; // la stanza è fuori dallo schermo
    fresh = false;
    renderer.info.reset();
    const d = hero.dest;
    const path = d ? paths[d] : null;
    const inside = d && cam.isInside(hero.s, path) ? d : null;
    const gl = renderer.state.buffers.stencil;
    if (inside && rooms) {
      // dentro: solo la stanza, a tutto schermo (lo stencil vale ovunque)
      const room = rooms[inside];
      room.scene.add(body);
      setPupoStencil(STENCIL[inside]);
      room.before?.(renderer, camera);
      renderer.setClearColor(room.back, 1);
      gl.setClear(STENCIL[inside]);
      renderer.clear();
      gl.setClear(0);
      renderer.render(room.scene, camera);
      return;
    }
    renderer.setClearColor(0x000000, 0);
    gl.setClear(0);
    renderer.clear();
    if (split) {
      renderInAir();
      return;
    }
    const beyond = path ? hero.s - path.door : -9;
    // a cavallo della soglia il pupo è metà sul prato e metà nella stanza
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
    get active() {
      return active;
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

const SLIDE = 1200; // ms: da una stanza a quella sotto
const SLIDE_QUICK = 700; // dal menu
const VEIL_OUT = 200; // dalla hero, col menu
const VEIL_IN = 350;

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
