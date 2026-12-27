import * as THREE from "three";
import { isMotionPaused } from "../../scripts/motion";
import { type FallState, FRAME_RADIUS, type PupoFall } from "./Pupo.fall";
import { type Brush, createGroom } from "./Pupo.groom";
import { createLighting } from "./Pupo.lighting";
import {
  buildPupo,
  type PupoModel,
  QUALITY_HIGH,
  QUALITY_LOW,
} from "./Pupo.model";

/*
 * Scena del pupo rosa: luci, ombre, camera e animazione.
 *
 * Gerarchia animata:
 *   root  → galleggiamento (y) e ombra di contatto
 *   head  → rotazione verso il mouse e con lo scroll, respiro (squash & stretch)
 * rig   → sistema locale dell'occhio (il battito di palpebre è sospeso)
 *   setGaze → sguardo rivolto all'utente (pupilla disegnata nello shader dell'occhio)
 *
 * Caduta (Pupo.fall.ts, opzionale): la fisica sposta il canvas nella pagina; qui il corpo
 * si deforma (schiacciamento, pavimento negli shader), il pelo sente l'aria e il viso reagisce.
 */

/** Posa imposta dal mondo quando il pupo è sul prato (World/world/WorldDirector.ts) */
export interface PupoPose {
  /** orientamento del corpo: girarsi, rotolare */
  quaternion: THREE.Quaternion;
  hop: number;
  /** schiacciamento lungo la verticale del mondo */
  stretch: number;
  /** in viaggio: non si accarezza e la testa non segue il mouse */
  moving: boolean;
  /** 0 di fronte, 1 di spalle: quanto non può più guardare chi guarda */
  turned: number;
  /** sguardo quando è girato */
  gaze: THREE.Vector2;
  /** aria nel pelo (mondo) */
  wind: THREE.Vector3;
}

/** Chi prende la regia della tela appena si lascia la hero */
export interface PupoDirector {
  /** la tela è sua: misure, camera e disegno */
  readonly active: boolean;
  update: (dt: number, fall: FallState | null) => PupoPose | null;
  render: () => void;
  resize: () => void;
  dispose: () => void;
}

/** Quello che la scena mette a disposizione della regia */
export interface PupoStage {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** punto a cui guarda la camera del pupo */
  target: THREE.Vector3;
  model: PupoModel;
  /** contenitore del pupo: si sposta intero da una scena all'altra */
  body: THREE.Group;
  /** ombra di contatto della hero */
  contact: THREE.Object3D;
  lighting: ReturnType<typeof createLighting>;
  lowPower: boolean;
  reducedMotion: MediaQueryList;
  /** camera del pupo; `front`: senza il giro fatto trascinando */
  placeCamera: (front?: boolean) => void;
  fit: () => void;
  invalidate: () => void;
}

export interface PupoScene {
  stage: PupoStage;
  /** null: il mondo non c'è, il pupo torna da solo nel suo riquadro */
  setDirector: (director: PupoDirector | null) => void;
  /** si risolve col primo frame disegnato (shader compilati) */
  firstFrame: Promise<void>;
  dispose: () => void;
  stats: () => {
    triangles: number;
    calls: number;
    dpr: number;
    fps: number;
    /** il dito è sul pelo (carezza in corso) */
    petting: boolean;
    /** carica elettrostatica accumulata accarezzando (0..1) */
    charge: number;
  };
}

const damp = THREE.MathUtils.damp;

export function createPupoScene(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  fall: PupoFall | null = null,
): PupoScene {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lowPower =
    window.matchMedia("(pointer: coarse)").matches ||
    (navigator.hardwareConcurrency ?? 8) <= 4;

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    stencil: true, // le stanze del mondo si vedono solo dentro le porte
    powerPreference: "high-performance",
  });
  const maxDpr = Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral: mantiene tinta e saturazione dei colori del brand (ACES vira il rosa)
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  // PCF con raggio (key.shadow.radius): da r186 sostituisce PCFSoftShadowMap, deprecato
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  /* ---------- illuminazione ---------- */
  const lighting = createLighting(renderer, scene, lowPower);

  /* ---------- modello ---------- */
  const model = buildPupo(lowPower ? QUALITY_LOW : QUALITY_HIGH, renderer);
  // il corpo intero: schiacciamento nel mondo mentre rotola, e passaggio nelle stanze
  const bodyGroup = new THREE.Group();
  bodyGroup.add(model.root);
  scene.add(bodyGroup);
  let director: PupoDirector | null = null;
  let pose: PupoPose | null = null;

  // Ombra di contatto: texture radiale morbida sotto il pupo, reagisce al galleggiamento
  const contact = createContactShadow();
  contact.position.y = -1.16;
  scene.add(contact);

  /* ---------- camera responsive ---------- */
  const SUBJECT_RADIUS = FRAME_RADIUS; // corpo + galleggiamento + margine (1,45)
  const TARGET = new THREE.Vector3(0, -0.05, 0);
  // leggermente dall'alto: si legge il volume della testa
  const BASE_PITCH = Math.atan(0.12);
  let camDist = 6;
  let baseY = 0;
  const fit = () => {
    if (director?.active) {
      director.resize();
      invalidate();
      return;
    }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.fov = 26;
    camera.aspect = w / h;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    camDist = SUBJECT_RADIUS / Math.sin(Math.min(vFov, hFov) / 2);
    placeCamera();
    camera.updateProjectionMatrix();
    baseY = 0;
    invalidate();
  };

  /* ---------- orbita della camera ---------- */
  // Trascinando sul pupo la camera gli gira intorno (le luci restano ferme nella stanza,
  // quindi da dietro si vede il lato in ombra). Al rilascio continua per inerzia e rallenta.
  // Su touch: solo orizzontale, lo scroll verticale della pagina resta libero (touch-action).
  const orbit = { yaw: 0, pitch: 0, velYaw: 0, velPitch: 0 };
  const ORBIT_PITCH_MIN = -0.3;
  const ORBIT_PITCH_MAX = 1.0;
  let dragging: { id: number; x: number; y: number; t: number } | null = null;
  // click (premi e rilascia quasi fermo): per distinguerlo dal trascinamento
  let pressStart: { x: number; y: number; t: number } | null = null;
  // dopo un po' che non lo tocchi il pupo torna di fronte (la composizione della hero)
  const RETURN_DELAY = 2.5; // secondi dal rilascio
  let releasedAt = Number.NEGATIVE_INFINITY;
  let returnTimer = 0;
  function placeCamera(front = false) {
    const pitch = BASE_PITCH + (front ? 0 : orbit.pitch);
    const yaw = front ? 0 : orbit.yaw;
    camera.position
      .set(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      )
      .multiplyScalar(camDist)
      .add(TARGET);
    camera.lookAt(TARGET);
  }
  const onOrbitDown = (e: PointerEvent) => {
    // durante la caduta non si prende
    if (e.button !== 0 || fallState?.busy) return;
    // sul prato la tela è tutta la sezione: niente orbita, il click vale solo sul pelo
    if (director?.active) {
      petClient = { x: e.clientX, y: e.clientY };
      if (!pose?.moving && touchPoint()) onTap();
      requestTilt();
      return;
    }
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    pressStart = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    orbit.velYaw = orbit.velPitch = 0;
    requestTilt();
    window.clearTimeout(returnTimer);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
  };
  const onOrbitMove = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    // un giro intero trascinando per ~2 volte la larghezza del pupo
    const k = (Math.PI * 2) / (canvas.clientWidth * 1.6);
    const dYaw = -(e.clientX - dragging.x) * k;
    const dPitch = e.pointerType === "touch" ? 0 : (e.clientY - dragging.y) * k;
    const dt = Math.max((e.timeStamp - dragging.t) / 1000, 1 / 240);
    orbit.yaw += dYaw;
    orbit.pitch = THREE.MathUtils.clamp(
      orbit.pitch + dPitch,
      ORBIT_PITCH_MIN,
      ORBIT_PITCH_MAX,
    );
    // velocità per l'inerzia (media morbida degli ultimi movimenti)
    orbit.velYaw = THREE.MathUtils.lerp(orbit.velYaw, dYaw / dt, 0.5);
    orbit.velPitch = THREE.MathUtils.lerp(orbit.velPitch, dPitch / dt, 0.5);
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    invalidate();
  };
  const onOrbitUp = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    if (
      e.type === "pointerup" &&
      pressStart &&
      e.timeStamp - pressStart.t < 350 &&
      Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) < 6
    ) {
      onTap();
    }
    pressStart = null;
    // fermo da un po' prima del rilascio: niente inerzia
    if (e.timeStamp - dragging.t > 80) orbit.velYaw = orbit.velPitch = 0;
    dragging = null;
    canvas.classList.remove("is-dragging");
    releasedAt = performance.now();
    invalidate();
    // con prefers-reduced-motion il loop si ferma: lo si riaccende per il ritorno
    window.clearTimeout(returnTimer);
    returnTimer = window.setTimeout(invalidate, RETURN_DELAY * 1000);
  };
  canvas.addEventListener("pointerdown", onOrbitDown);
  canvas.addEventListener("pointermove", onOrbitMove);
  canvas.addEventListener("pointerup", onOrbitUp);
  canvas.addEventListener("pointercancel", onOrbitUp);

  /* ---------- carezza ---------- */
  // Il dito è il punto del pelo sotto il puntatore: ogni frame un raggio dalla camera
  // contro la sfera a metà pelo, nello spazio della testa (che ruota, respira, galleggia),
  // così anche col mouse fermo il contatto segue la superficie. Gli occhi lo fermano:
  // passarci sopra non pettina il pelo dietro. Il gesto (verso, velocità, pressione)
  // guida la simulazione del pelo sulla GPU (Pupo.groom.ts).
  const groom = createGroom(renderer, lowPower);
  model.fur.uGroom.value = groom.texture();
  const PET_RADIUS = 1.07;
  const petSphere = new THREE.Sphere(new THREE.Vector3(), PET_RADIUS);
  const petRay = new THREE.Raycaster();
  const petNdc = new THREE.Vector2();
  const petLocalRay = new THREE.Ray();
  const petHit = new THREE.Vector3();
  const petHitWorld = new THREE.Vector3();
  const petPos = new THREE.Vector3();
  const petPrev = new THREE.Vector3();
  const petVel = new THREE.Vector3();
  const petCombTarget = new THREE.Vector3();
  const headInverse = new THREE.Matrix4();
  const eyeHits: THREE.Intersection[] = [];
  const eyeRigs = model.eyes.map((e) => e.rig);
  const brush: Brush = {
    on: false,
    from: new THREE.Vector3(0, 0, 1),
    to: new THREE.Vector3(0, 0, 1),
    comb: new THREE.Vector3(),
    press: 0,
    radius: 0.22,
  };
  let petClient: { x: number; y: number } | null = null;
  let charge = 0; // carica elettrostatica (0..1)
  // pelo elettrizzato: molla con un piccolo rimbalzo (alla scarica il pelo "fa pop")
  let staticVis = 0;
  let staticVel = 0;
  // schiacciata del click: molla poco smorzata, come un peluche premuto
  let squash = 0;
  let squashVel = 0;
  let surprise = 0; // occhi spalancati per un attimo (scarica)
  // Sorriso senza bocca: occhi socchiusi e guance su (model.setSmile), uno per lato.
  // Cresce col mouse sul pelo, si completa con la carezza, viene anche col click;
  // poi se ne va piano.
  const smile = [0, 0];
  let petHover = 0; // il mouse è sul pelo (0..1): il pupo inizia a godersela
  let tapJoy = 0; // contentezza del click (1 → 0 in ~1,5 s)
  const onTap = () => {
    squashVel -= 3.2;
    tapJoy = 1;
    // carico: il click scarica l'elettricità, il pelo torna giù di colpo
    if (charge > 0.3) {
      surprise = 1;
      staticVel -= 6;
      charge = 0;
    }
    invalidate();
  };
  let petHas = false;
  let petAmount = 0; // quanto lo si sta accarezzando adesso (0..1): per la reazione
  const petContact = new THREE.Vector3(0, 0, 1);
  const onPet = (e: PointerEvent) => {
    petClient = { x: e.clientX, y: e.clientY };
    invalidate();
  };
  const onPetLeave = () => {
    petClient = null;
  };
  canvas.addEventListener("pointermove", onPet);
  canvas.addEventListener("pointerdown", onPet);
  canvas.addEventListener("pointerleave", onPetLeave);
  canvas.addEventListener("pointercancel", onPetLeave);

  /** Punto del pelo sotto il puntatore, nello spazio della testa (null: fuori o sugli occhi) */
  const touchPoint = () => {
    if (!petClient || fallState?.busy || pose?.moving) return null;
    const rect = canvas.getBoundingClientRect();
    petNdc.set(
      ((petClient.x - rect.left) / rect.width) * 2 - 1,
      -((petClient.y - rect.top) / rect.height) * 2 + 1,
    );
    petRay.setFromCamera(petNdc, camera);
    model.head.updateWorldMatrix(true, true);
    headInverse.copy(model.head.matrixWorld).invert();
    petLocalRay.copy(petRay.ray).applyMatrix4(headInverse);
    if (!petLocalRay.intersectSphere(petSphere, petHit)) return null;
    // un occhio davanti al punto del pelo: la mano tocca l'occhio, non il pelo
    eyeHits.length = 0;
    petRay.intersectObjects(eyeRigs, true, eyeHits);
    if (eyeHits.length) {
      petHitWorld.copy(petHit).applyMatrix4(model.head.matrixWorld);
      if (eyeHits[0].distance < petRay.ray.origin.distanceTo(petHitWorld))
        return null;
    }
    return petHit.normalize();
  };

  const smooth01 = THREE.MathUtils.smoothstep;
  const updatePet = (dt: number) => {
    const hit = touchPoint();
    petHover = damp(petHover, hit ? 1 : 0, hit ? 2.5 : 1.5, dt);
    brush.on = false;
    if (!hit) {
      petHas = false;
    } else {
      if (!petHas) {
        petPos.copy(hit);
        petHas = true;
      }
      petPrev.copy(petPos);
      // contatto ammorbidito: niente scatti dagli eventi del mouse a frequenza irregolare
      petPos.lerp(hit, 1 - Math.exp(-28 * dt)).normalize();
      // velocità sulla superficie 3D (unità del raggio al secondo), solo tangente
      petVel.subVectors(petPos, petPrev).divideScalar(Math.max(dt, 1e-3));
      petVel.addScaledVector(petPos, -petVel.dot(petPos));
      const speed = petVel.length();
      // lento: carezza delicata; moderato: più piega; veloce: piega piena ma stabile
      const fast = smooth01(speed, 0.15, 2.4);
      const moving = smooth01(speed, 0.03, 0.12);
      petCombTarget
        .copy(petVel)
        .normalize()
        .multiplyScalar(moving * (0.8 + 0.15 * fast));
      // verso ammorbidito: i cambi di direzione girano le fibre, non le fanno saltare
      brush.comb.lerp(petCombTarget, 1 - Math.exp(-12 * dt));
      // dito fermo: appoggiato, preme un po' di più; in corsa sfiora
      brush.press = THREE.MathUtils.lerp(
        brush.press,
        0.6 - 0.25 * fast,
        1 - Math.exp(-8 * dt),
      );
      brush.radius = 0.2 + 0.05 * fast;
      brush.from.copy(petPrev);
      brush.to.copy(petPos);
      brush.on = true;

      // Elettricità statica: si carica con la strada fatta accarezzando. Veloce, il pelo
      // comincia a rizzarsi in meno di mezzo secondo ed è tutto dritto in un secondo e mezzo;
      // piano ci vuole molto di più
      charge = Math.min(
        1,
        charge + (Math.min(speed, 1.2) * 0.1 + fast * 0.6) * dt,
      );
      petContact.copy(petPos);
      petAmount = Math.min(1, petAmount + moving * dt * 2.5);
    }
    if (!brush.on) {
      brush.comb.multiplyScalar(Math.exp(-10 * dt));
      brush.press = 0;
      // la carica se ne va da sola, piano (~15 s)
      charge *= Math.exp(-dt / 15);
    }
    groom.step(dt, brush);
    model.fur.uGroom.value = groom.texture();
  };

  /* ---------- input ---------- */
  const pointer = new THREE.Vector2(); // -1..1 sulla finestra
  const pointerTarget = new THREE.Vector2();
  let lastPointerMove = performance.now();
  const onPointerMove = (e: PointerEvent) => {
    // mentre si gira intorno al pupo la testa non insegue il mouse
    if (dragging) return;
    pointerTarget.set(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    );
    lastPointerMove = performance.now();
    invalidate();
  };
  const onPointerLeave = () => {
    pointerTarget.set(0, 0);
    invalidate();
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);

  // Avanzamento dello scroll nel contenitore (0 = inizio, 1 = fine): conta solo se
  // il contenitore è più alto del viewport, altrimenti resta 0 e la testa sta frontale
  let scroll = 0;
  let scrollTarget = 0;
  const onScroll = () => {
    const rect = root.getBoundingClientRect();
    const range = rect.height - window.innerHeight;
    scrollTarget =
      range > 0 ? THREE.MathUtils.clamp(-rect.top / range, 0, 1) : 0;
    invalidate();
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  // Inerzia allo scroll: la velocità della pagina (px/s, ammorbidita) fa restare
  // indietro il pelo e inclinare un po' la testa
  let lastScrollY = window.scrollY;
  let scrollVel = 0;

  // Cerca i link: passando su un elemento cliccabile (o col focus da tastiera)
  // il pupo lo guarda, incuriosito, invece di guardare l'utente
  const LOOK_TARGETS =
    'a[href], button, [role="button"], summary, label, select, input, textarea';
  let focusEl: Element | null = null;
  let focusAmount = 0;
  const focusLook = new THREE.Vector2();
  const focusTarget = new THREE.Vector2();
  const lookable = (node: EventTarget | null) =>
    node instanceof Element ? node.closest(LOOK_TARGETS) : null;
  const onLookOver = (e: Event) => {
    const el = lookable(e.target);
    if (el && !root.contains(el)) {
      focusEl = el;
      invalidate();
    }
  };
  const onLookOut = (e: Event) => {
    const next = (e as FocusEvent).relatedTarget;
    if (focusEl && !(next instanceof Node && focusEl.contains(next))) {
      focusEl = document.activeElement && lookable(document.activeElement);
      if (focusEl && root.contains(focusEl)) focusEl = null;
      invalidate();
    }
  };
  document.addEventListener("pointerover", onLookOver);
  document.addEventListener("pointerout", onLookOut);
  document.addEventListener("focusin", onLookOver);
  document.addEventListener("focusout", onLookOut);

  // Telefono: inclinandolo il pelo cade dalla parte della gravità e la testa
  // si raddrizza per continuare a guardarti. La posizione "dritta" si adatta piano
  // a come tieni il telefono. Su iOS serve il permesso: si chiede al primo tocco.
  const tilt = new THREE.Vector2();
  const tiltTarget = new THREE.Vector2();
  let tiltBaseBeta: number | null = null;
  let tiltAsked = false;
  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    tiltBaseBeta ??= e.beta;
    tiltBaseBeta += (e.beta - tiltBaseBeta) * 0.004;
    tiltTarget.set(
      THREE.MathUtils.clamp(e.gamma / 35, -1, 1),
      THREE.MathUtils.clamp((e.beta - tiltBaseBeta) / 35, -1, 1),
    );
    invalidate();
  };
  type OrientationWithPermission = typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<PermissionState>;
  };
  const Orientation =
    typeof DeviceOrientationEvent === "undefined"
      ? null
      : (DeviceOrientationEvent as OrientationWithPermission);
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  function requestTilt() {
    if (tiltAsked || !coarse || !Orientation?.requestPermission) return;
    tiltAsked = true;
    Orientation.requestPermission()
      .then((state) => {
        if (state === "granted")
          window.addEventListener("deviceorientation", onOrient);
      })
      .catch(() => {});
  }
  if (coarse && Orientation && !Orientation.requestPermission) {
    window.addEventListener("deviceorientation", onOrient);
  }

  /* ---------- animazione ---------- */
  // Timer al posto di Clock (deprecato): con la Page Visibility API niente salto di dt
  // quando si torna sulla scheda
  const timer = new THREE.Timer();
  timer.connect(document);
  let time = 0;
  const saccade = new THREE.Vector2();
  let nextSaccade = 1.2;
  const look = new THREE.Vector2();
  const toViewer = new THREE.Vector3();
  const restViewer = new THREE.Vector3();
  const restDir = new THREE.Vector3();
  const restInverse = new THREE.Matrix4();
  const gazeQuat = new THREE.Quaternion();
  const gazeEuler = new THREE.Euler();
  const gazeYaw = [0, 0];
  const gazePitch = [0, 0];
  // Pelo: gravità nello spazio della testa + inerzia dei movimenti
  const prevRot = new THREE.Vector2();
  let prevY = 0;
  const flowTarget = new THREE.Vector3();
  const gravity = new THREE.Vector3();
  const headQuat = new THREE.Quaternion();
  // caduta: stato letto a ogni frame; aria nel pelo come molla (dopo l'impatto oscilla)
  let fallState: ReturnType<PupoFall["update"]> | null = null;
  let airFlow = 0;
  let airFlowVel = 0;
  let homeShadow = 1;

  const animate = (dt: number) => {
    const still = reducedMotion.matches;
    // in pausa l'orologio dei movimenti spontanei si ferma dov'è (respiro, sguardo, pelo)
    if (!isMotionPaused()) time += dt;
    fallState = fall ? fall.update(performance.now()) : null;
    const falling = fallState?.busy ?? false;
    pose = director?.update(dt, fallState) ?? null;
    // sul prato: quanto del comportamento "di fronte" resta (sguardo, testa col mouse)
    const facing = pose ? 1 - pose.turned : 1;

    // cerca i link: la testa si gira verso l'elemento, gli occhi lo guardano
    if (focusEl?.isConnected) {
      const r = focusEl.getBoundingClientRect();
      // in aria la tela è già tutto lo schermo: si guarda dal riquadro del pupo
      const c = (fallState?.grounded ? canvas : root).getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      pointerTarget.set(
        (cx / window.innerWidth) * 2 - 1,
        -(cy / window.innerHeight) * 2 + 1,
      );
      // dal centro del pupo all'elemento, in larghezze del pupo
      focusTarget.set(
        (cx - (c.left + c.width / 2)) / c.width,
        -(cy - (c.top + c.height * 0.4)) / c.width,
      );
      if (focusTarget.length() > 1) focusTarget.normalize();
      focusAmount = damp(focusAmount, 1, 6, dt);
    } else {
      focusAmount = damp(focusAmount, 0, 4, dt);
    }
    focusLook.x = damp(focusLook.x, focusTarget.x, 8, dt);
    focusLook.y = damp(focusLook.y, focusTarget.y, 8, dt);

    pointer.x = damp(pointer.x, pointerTarget.x, 5, dt);
    pointer.y = damp(pointer.y, pointerTarget.y, 5, dt);
    scroll = damp(scroll, scrollTarget, 6, dt);

    // scroll: velocità della pagina, ±1 a ~2500 px/s
    const sy = window.scrollY;
    scrollVel = damp(scrollVel, (sy - lastScrollY) / Math.max(dt, 1e-3), 8, dt);
    lastScrollY = sy;
    // durante la caduta lo scroll lo guida la sequenza: l'aria nel pelo la fa lei
    const scrollKick =
      still || falling ? 0 : THREE.MathUtils.clamp(scrollVel / 2500, -1, 1);

    tilt.x = damp(tilt.x, still ? 0 : tiltTarget.x, 6, dt);
    tilt.y = damp(tilt.y, still ? 0 : tiltTarget.y, 6, dt);

    // reazioni: elettricità, schiacciata del click
    // molla dell'elettricità: k 40, smorzamento ~0,6 del critico (un piccolo rimbalzo)
    const staticTarget = still
      ? 0
      : THREE.MathUtils.smoothstep(charge, 0.12, 0.9);
    staticVel += ((staticTarget - staticVis) * 40 - staticVel * 7.5) * dt;
    staticVis += staticVel * dt;
    // caduta: con la velocità il pelo si gonfia e si apre (l'aria passa tra le fibre)
    const airFluff = fallState
      ? Math.min(1, Math.abs(fallState.speed) / 5) * 0.32
      : 0;
    model.fur.uStatic.value = staticVis + airFluff;
    // molla della schiacciata: k 170, poco smorzata (rimbalza un paio di volte)
    squashVel += (-squash * 170 - squashVel * 7) * dt;
    squash += squashVel * dt;
    if (still) squash = squashVel = 0;
    surprise = damp(surprise, 0, 2.5, dt);
    // caduta: stupore in aria
    if (fallState) surprise = Math.max(surprise, fallState.surprise);
    // sorriso: carezza o click; con la scossa niente sorriso (occhi spalancati)
    tapJoy = Math.max(0, tapJoy - dt / 1.5);
    const smileTarget = still
      ? 0
      : Math.max(
          0.3 * petHover,
          Math.min(1, petAmount * 1.6),
          Math.min(1, tapJoy * 2),
          fallState?.smile ?? 0,
        ) *
        (1 - Math.min(1, surprise * 2));
    for (let i = 0; i < 2; i++) {
      // i due lati non vanno a tempo: uno arriva un po' prima e un po' più in là
      const target = smileTarget * (i ? 0.93 : 1);
      const rate = target > smile[i] ? (i ? 4.2 : 5) : i ? 1.6 : 1.9;
      smile[i] = damp(smile[i], target, rate, dt);
      if (smile[i] < 1e-3) smile[i] = 0;
    }
    // micro-variazioni: le palpebre e le guance respirano appena, mai in sincrono
    const micro = (i: number) =>
      smile[i] *
      0.05 *
      Math.sin(time * (1.7 + i * 0.4) + i * 2.1) *
      (0.6 + 0.4 * Math.sin(time * 0.53 + i));
    model.setSmile(
      THREE.MathUtils.clamp(smile[0] + micro(0), 0, 1),
      THREE.MathUtils.clamp(smile[1] + micro(1), 0, 1),
    );
    if (
      Math.abs(staticVel) > 1e-3 ||
      Math.abs(squash) > 1e-3 ||
      surprise > 0.01 ||
      Math.abs(smile[0] - smileTarget) > 5e-3 ||
      tapJoy > 0 ||
      petHover > 0.01 ||
      falling
    ) {
      settleFrames = Math.max(settleFrames, 2);
    }

    // Idle: galleggiamento lento + respiro, fermi con prefers-reduced-motion.
    // Fuori dalla hero non galleggia: a terra è appoggiato davvero.
    const home = fallState?.home ?? true;
    const float = still || !home ? 0 : Math.sin(time * 1.05) * 0.045;
    const breath = still ? 0 : Math.sin(time * 1.4 + 0.6) * 0.009;
    model.root.position.y = baseY + float;
    const sq = squash;
    // caduta: schiacciamento e recupero elastico, a volume quasi costante
    const st = fallState?.stretch ?? 1;
    const wide = 1 / Math.sqrt(st);
    model.head.scale.set(
      (1 - breath * 0.6 - sq * 0.55) * wide,
      (1 + breath + sq) * st,
      (1 - breath * 0.6 - sq * 0.55) * wide,
    );
    // caduta: piccole rotazioni del corpo (oscillazioni in aria, dondolio dopo l'impatto)
    model.root.rotation.set(
      fallState?.pitch ?? 0,
      fallState?.yaw ?? 0,
      fallState?.roll ?? 0,
    );
    if (pose) {
      model.root.quaternion.multiply(pose.quaternion);
      model.root.position.y += pose.hop;
      const w = 1 / Math.sqrt(pose.stretch);
      bodyGroup.scale.set(w, pose.stretch, w);
    } else bodyGroup.scale.setScalar(1);

    // Orbita: inerzia dopo il rilascio, poi la camera si piazza.
    // Lasciata la hero torna subito di fronte: il prato si guarda da lì
    const leaving = director?.active ?? false;
    if (leaving) {
      dragging = null;
      releasedAt = Number.NEGATIVE_INFINITY;
      canvas.classList.remove("is-dragging");
    }
    if (!dragging) {
      const friction = Math.exp(-4 * dt);
      orbit.yaw += orbit.velYaw * dt;
      orbit.pitch = THREE.MathUtils.clamp(
        orbit.pitch + orbit.velPitch * dt,
        ORBIT_PITCH_MIN,
        ORBIT_PITCH_MAX,
      );
      orbit.velYaw *= friction;
      orbit.velPitch *= friction;
      if (Math.abs(orbit.velYaw) < 1e-3) orbit.velYaw = 0;
      if (Math.abs(orbit.velPitch) < 1e-3) orbit.velPitch = 0;
      // ritorno di fronte: al giro intero più vicino (niente giri all'indietro)
      if ((performance.now() - releasedAt) / 1000 > RETURN_DELAY) {
        const front = Math.round(orbit.yaw / (Math.PI * 2)) * Math.PI * 2;
        const back = leaving ? 7 : 2.2;
        orbit.yaw = damp(orbit.yaw, front, back, dt);
        orbit.pitch = damp(orbit.pitch, 0, back, dt);
        orbit.velYaw = orbit.velPitch = 0;
      }
    }
    if (!pose) placeCamera();
    // l'ombra di contatto è un'ellisse rivolta alla camera: gira con lei, dietro al pupo
    contact.rotation.y = orbit.yaw;
    contact.position.x = -Math.sin(orbit.yaw) * 0.3;
    contact.position.z = -Math.cos(orbit.yaw) * 0.3;

    // Ombra di contatto: più piccola e chiara quando il pupo sale. Solo nella hero:
    // fuori c'è l'ombra vera sul pavimento della sezione (Landing)
    homeShadow = damp(homeShadow, home ? 1 : 0, 8, dt);
    const lift = (float + 0.045) / 0.09;
    contact.scale.setScalar(1.9 - lift * 0.2);
    (contact.material as THREE.MeshBasicMaterial).opacity =
      (0.5 - lift * 0.12) * homeShadow;
    contact.visible = homeShadow > 0.01;

    // Testa: segue il mouse; con lo scroll parte frontale (come l'SVG) e ruota
    // di tre quarti per mostrare il profilo della visiera
    const scrollTurn = still
      ? 0
      : THREE.MathUtils.smootherstep(scroll, 0, 1) * 0.85;
    let yaw = pointer.x * 0.38 + scrollTurn;
    let pitch =
      -pointer.y * 0.2 + (still ? 0 : Math.sin(scroll * Math.PI) * 0.12);
    // Carezza: la scia si rialza piano; mentre lo accarezzi il pupo si appoggia alla mano
    // (inclina la testa verso il punto toccato) e smette di inseguire il mouse
    petAmount = damp(petAmount, 0, 1.2, dt);
    const lean = still ? 0 : petAmount;
    const follow = 1 - lean * 0.7;
    const roll =
      (still ? 0 : Math.sin(time * 0.6) * 0.025 - pointer.x * 0.05 * follow) -
      petContact.x * -0.04 * lean;
    // il lato toccato si gira verso la mano (verso la camera)
    yaw = yaw * follow - petContact.x * 0.06 * lean;
    pitch = pitch * follow + petContact.y * 0.05 * lean;
    // cerca i link: si sporge un po' verso l'elemento
    yaw += focusLook.x * 0.12 * focusAmount;
    // scroll: la testa "resta indietro" e si inclina nel verso del movimento
    pitch += scrollKick * 0.14;
    if (pose) {
      yaw *= pose.moving ? 0 : facing;
      pitch *= pose.moving ? 0 : facing;
    }
    // telefono: si raddrizza rispetto alla gravità vera e continua a guardarti
    const tiltRoll = tilt.x * 0.35;
    yaw -= tilt.x * 0.18;
    pitch += tilt.y * 0.15;
    model.head.rotation.set(
      damp(model.head.rotation.x, pitch, 4, dt),
      damp(model.head.rotation.y, yaw, 4, dt),
      damp(model.head.rotation.z, roll + tiltRoll, 3, dt),
    );

    updatePet(dt);

    // Pelo: le punte cadono verso il basso e restano indietro quando la testa si muove
    const yawVel = (model.head.rotation.y - prevRot.x) / Math.max(dt, 1e-3);
    const pitchVel = (model.head.rotation.x - prevRot.y) / Math.max(dt, 1e-3);
    const liftVel = (model.root.position.y - prevY) / Math.max(dt, 1e-3);
    prevRot.set(model.head.rotation.y, model.head.rotation.x);
    prevY = model.root.position.y;
    model.head.getWorldQuaternion(headQuat);
    headQuat.invert();
    gravity.set(0, -1, 0).applyQuaternion(headQuat);
    flowTarget
      .copy(gravity)
      .multiplyScalar(0.45)
      .add(gravity.set(-yawVel * 0.35, pitchVel * 0.35 - liftVel * 2.5, 0));
    // scroll: la pagina sale, il pelo resta indietro (verso il basso), e viceversa
    flowTarget.y -= scrollKick * 0.9;
    // caduta: l'aria spinge le punte verso l'alto (cadendo) e, all'impatto, il pelo
    // continua per inerzia verso il basso e oscilla prima di posarsi (molla)
    const airTarget = THREE.MathUtils.clamp(
      (fallState?.speed ?? 0) * 0.22,
      -1.2,
      1.4,
    );
    airFlowVel += ((airTarget - airFlow) * 55 - airFlowVel * 5.5) * dt;
    airFlow += airFlowVel * dt;
    gravity.set(0, airFlow, 0).applyQuaternion(headQuat);
    flowTarget.add(gravity);
    if (pose) flowTarget.add(gravity.copy(pose.wind).applyQuaternion(headQuat));
    // telefono: il pelo cade dalla parte verso cui lo inclini
    flowTarget.x += tilt.x * 0.55;
    flowTarget.z -= tilt.y * 0.35;
    const flow = model.fur.uFlow.value;
    // molla morbida: il pelo insegue il movimento con un leggero ritardo
    // (rotolando la direzione "in basso" gira col corpo: la insegue più in fretta)
    const chase = pose?.moving ? 16 : 6;
    flow.x = damp(flow.x, flowTarget.x, chase, dt);
    flow.y = damp(flow.y, flowTarget.y, chase, dt);
    flow.z = damp(flow.z, flowTarget.z, chase, dt);
    model.fur.uTime.value = still ? 0 : time;

    // Micro-saccadi quando il mouse è fermo: lo sguardo resta vivo
    if (!still && time > nextSaccade) {
      const idle = performance.now() - lastPointerMove > 1800;
      saccade.set(
        idle
          ? THREE.MathUtils.randFloatSpread(0.5)
          : THREE.MathUtils.randFloatSpread(0.08),
        idle
          ? THREE.MathUtils.randFloatSpread(0.35)
          : THREE.MathUtils.randFloatSpread(0.08),
      );
      nextSaccade = time + THREE.MathUtils.randFloat(0.6, 2.2);
    }

    // Pupille: di base guardano sempre l'utente (la camera). Per ogni occhio si calcola
    // dove sta la camera nel suo sistema locale e la pupilla ruota verso di lei.
    // Si misura rispetto alla posa a riposo (testa dritta): a riposo le pupille girano solo
    // in parte verso l'utente (REST_TOWARD) e per il resto compensano le rotazioni della testa.
    // Ruota intorno al centro di curvatura dell'occhio, così scivola sulla superficie
    // senza deformarsi né rimpicciolirsi.
    const PUPIL_MAX = 0.24; // radianti
    // camera nello spazio della testa a riposo (la radice trasla soltanto, non ruota)
    restViewer.copy(camera.position).sub(model.root.position);
    for (const [i, eye] of model.eyes.entries()) {
      eye.rig.updateWorldMatrix(true, false);
      eye.rig.worldToLocal(toViewer.copy(camera.position)).normalize();
      restInverse.copy(eye.rig.matrix).invert();
      restDir.copy(restViewer).applyMatrix4(restInverse).normalize();
      // REST_TOWARD: quanto, a testa dritta, le pupille si girano comunque verso l'utente.
      // Gli occhi sporgono dai lati della testa e la loro sommità guarda un po' in fuori:
      // un po' di rotazione serve per non sembrare divergenti, troppa li rende strabici.
      const REST_TOWARD = 0.55;
      look.set(
        (Math.asin(toViewer.x) - Math.asin(restDir.x) * (1 - REST_TOWARD)) *
          0.85 +
          saccade.x * 0.08,
        (Math.asin(toViewer.y) - Math.asin(restDir.y) * (1 - REST_TOWARD)) *
          0.85 +
          saccade.y * 0.08,
      );
      // cerca i link: lo sguardo va sull'elemento
      look.x += focusLook.x * 0.35 * focusAmount;
      look.y += focusLook.y * 0.35 * focusAmount;
      if (pose)
        look.multiplyScalar(facing).addScaledVector(pose.gaze, 1 - facing);
      if (look.length() > PUPIL_MAX) look.setLength(PUPIL_MAX);
      gazeYaw[i] = damp(gazeYaw[i], look.x, 14, dt);
      gazePitch[i] = damp(gazePitch[i], look.y, 14, dt);
      gazeEuler.set(-gazePitch[i], gazeYaw[i], 0);
      // la pupilla è disegnata nello shader dell'occhio: ruota intorno al centro di curvatura
      eye.setGaze(gazeQuat.setFromEuler(gazeEuler));
      // scarica o curiosità: occhi un po' spalancati
      eye.rig.scale.setScalar(1 + 0.1 * surprise + 0.04 * focusAmount);
    }

    // Battito di palpebre: sospeso per ora (da rifare con palpebre vere)

    // pavimento negli shader (mondo): relativo al centro del corpo
    model.setFloor(
      fallState && !fallState.home
        ? model.root.position.y + fallState.floor
        : -100,
    );
  };

  /* ---------- loop di render intelligente ---------- */
  // Con movimento: loop continuo finché la sezione è visibile.
  // Con prefers-reduced-motion: si renderizza solo quando qualcosa cambia.
  let visible = false;
  let running = false;
  // gli shader si compilano in parallelo (compileAsync) prima del primo frame,
  // così il thread principale non resta bloccato a lungo
  let compiled = false;
  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });
  // coperto dal preloader della home: dopo il primo frame il loop si ferma e
  // riparte quando il sito si apre (niente pelo disegnato sotto un telo opaco)
  const html = document.documentElement;
  const covered = () => html.classList.contains("is-preloading");
  let wasCovered = covered();
  let coveredFrames = 0;
  let settleFrames = 0;
  let frames = 0;
  let frameTimeSum = 0;
  let fps = 0;
  let needsFit = false; // la misura è cambiata: al prossimo frame

  const frame = () => {
    // cambiare misura svuota la tela: si fa qui, e subito dopo si ridisegna
    if (needsFit) {
      needsFit = false;
      if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
      fit();
    }
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    animate(dt);
    if (director?.active) director.render();
    else renderer.render(scene, camera);
    resolveFirstFrame();

    if (covered()) {
      if (++coveredFrames >= 2) stop();
      return;
    }

    // DPR adattivo: se la media scende sotto ~50fps riduce la risoluzione
    frames++;
    frameTimeSum += dt;
    if (frames === 90) {
      fps = Math.round(frames / frameTimeSum);
      if (fps < 50 && dpr > 1) {
        dpr = Math.max(1, dpr - 0.25);
        needsFit = true;
      } else if (fps > 58 && dpr < maxDpr) {
        dpr = Math.min(maxDpr, dpr + 0.25);
        needsFit = true;
      }
      frames = 0;
      frameTimeSum = 0;
    }

    if ((reducedMotion.matches || isMotionPaused()) && --settleFrames <= 0)
      stop();
  };

  const start = () => {
    if (running || !visible || !compiled || (covered() && coveredFrames >= 2))
      return;
    running = true;
    timer.update();
    renderer.setAnimationLoop(frame);
  };
  const stop = () => {
    running = false;
    renderer.setAnimationLoop(null);
  };
  function invalidate() {
    // da fermi (movimento ridotto o pausa) bastano pochi secondi di frame per assestare
    // i damping; in pausa di più, perché il pupo risponde ancora
    settleFrames = isMotionPaused() ? 200 : 90;
    start();
  }

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) invalidate();
    else stop();
  });
  io.observe(canvas);

  // il preloader si apre: il loop riparte
  const coverObserver = new MutationObserver(() => {
    const now = covered();
    if (wasCovered && !now) invalidate();
    wasCovered = now;
  });
  coverObserver.observe(html, { attributes: true, attributeFilter: ["class"] });

  renderer
    .compileAsync(scene, camera)
    .catch(() => {}) // se non riesce, compila il primo render come prima
    .finally(() => {
      compiled = true;
      invalidate();
    });

  // la finestra avvisa prima del frame, quindi tela e pagina cambiano insieme;
  // l'osservatore copre i casi in cui cambia solo il riquadro
  const askFit = () => {
    needsFit = true;
    invalidate();
  };
  window.addEventListener("resize", askFit);
  const ro = new ResizeObserver(askFit);
  ro.observe(canvas);
  fit();
  onScroll();
  reducedMotion.addEventListener("change", invalidate);
  window.addEventListener("motion:change", invalidate);

  return {
    firstFrame,
    stage: {
      canvas,
      renderer,
      scene,
      camera,
      target: TARGET,
      model,
      body: bodyGroup,
      contact,
      lighting,
      lowPower,
      reducedMotion,
      placeCamera,
      fit,
      invalidate,
    },
    setDirector(next) {
      director = next;
    },
    dispose() {
      stop();
      visible = false; // nessuno la fa ripartire
      director?.dispose();
      coverObserver.disconnect();
      window.removeEventListener("motion:change", invalidate);
      reducedMotion.removeEventListener("change", invalidate);
      window.clearTimeout(returnTimer);
      timer.dispose();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", askFit);
      window.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onOrbitDown);
      canvas.removeEventListener("pointermove", onOrbitMove);
      canvas.removeEventListener("pointerup", onOrbitUp);
      canvas.removeEventListener("pointercancel", onOrbitUp);
      canvas.removeEventListener("pointermove", onPet);
      canvas.removeEventListener("pointerdown", onPet);
      canvas.removeEventListener("pointerleave", onPetLeave);
      canvas.removeEventListener("pointercancel", onPetLeave);
      groom.dispose();
      document.removeEventListener("pointerover", onLookOver);
      document.removeEventListener("pointerout", onLookOut);
      document.removeEventListener("focusin", onLookOver);
      document.removeEventListener("focusout", onLookOut);
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeEventListener(
        "pointerleave",
        onPointerLeave,
      );
      model.dispose();
      lighting.dispose();
      contact.geometry.dispose();
      (contact.material as THREE.MeshBasicMaterial).map?.dispose();
      renderer.dispose();
    },
    stats() {
      let triangles = 0;
      for (const m of model.meshes) {
        const idx = m.geometry.getIndex();
        const tris =
          (idx ? idx.count : m.geometry.getAttribute("position").count) / 3;
        triangles += tris * (m instanceof THREE.InstancedMesh ? m.count : 1);
      }
      return {
        triangles,
        calls: renderer.info.render.calls,
        dpr,
        fps,
        petting: brush.on,
        charge,
      };
    },
  };
}

function createContactShadow() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    g.addColorStop(0, "rgba(70,20,60,1)");
    g.addColorStop(0.3, "rgba(70,20,60,0.6)");
    g.addColorStop(1, "rgba(70,20,60,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    // ellisse rivolta alla camera: con la camera quasi orizzontale un piano a terra sparirebbe
    new THREE.PlaneGeometry(1, 0.16),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.position.z = -0.3;
  mesh.renderOrder = -1;
  return mesh;
}
