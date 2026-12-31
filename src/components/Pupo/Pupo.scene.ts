import * as THREE from "three";
import { isMotionPaused, isStill } from "../../scripts/motion";
import { pace } from "../../scripts/pace";
import type { EntranceState, PupoEntrance } from "./Pupo.entrance";
import { type Brush, createGroom } from "./Pupo.groom";
import { createLighting } from "./Pupo.lighting";
import {
  buildPupo,
  type PupoModel,
  QUALITY_HIGH,
  QUALITY_LOW,
} from "./Pupo.model";
import { createTilt } from "./Pupo.tilt";

export interface PupoPose {
  quaternion: THREE.Quaternion;
  hop: number;
  stretch: number;
  moving: boolean;
  turned: number;
  gaze: THREE.Vector2;
  wind: THREE.Vector3;
}

export interface PupoDirector {
  readonly active: boolean;
  /** qualcosa si sta muovendo: non è il momento di cambiare misura alla tela */
  readonly busy: boolean;
  update: (dt: number, entrance: EntranceState | null) => PupoPose | null;
  render: () => void;
  resize: () => void;
  /** il contesto WebGL è tornato, vuoto */
  restore: () => void;
  dispose: () => void;
}

export interface PupoStage {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  model: PupoModel;
  body: THREE.Group;
  contact: THREE.Object3D;
  lighting: Awaited<ReturnType<typeof createLighting>>;
  lowPower: boolean;
  reducedMotion: MediaQueryList;
  placeCamera: (front?: boolean) => void;
  fit: () => void;
  invalidate: () => void;
}

export interface PupoScene {
  stage: PupoStage;
  setDirector: (director: PupoDirector | null) => void;
  firstFrame: Promise<void>;
  dispose: () => void;
  stats: () => {
    triangles: number;
    calls: number;
    dpr: number;
    fps: number;
    petting: boolean;
    charge: number;
  };
}

/** Dov'è il prato, visto dal centro del pupo (1 = il suo raggio) */
export const PUPO_FLOOR = -1.05;

const damp = THREE.MathUtils.damp;

export async function createPupoScene(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  entrance: PupoEntrance | null = null,
): Promise<PupoScene> {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lowPower =
    window.matchMedia("(pointer: coarse)").matches ||
    (navigator.hardwareConcurrency ?? 8) <= 4;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    stencil: true,
    powerPreference: "high-performance",
  });
  const maxDpr = Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  const lighting = await createLighting(renderer, scene, lowPower);
  await pace();

  const model = buildPupo(lowPower ? QUALITY_LOW : QUALITY_HIGH, renderer);
  await pace();
  const bodyGroup = new THREE.Group();
  bodyGroup.add(model.root);
  scene.add(bodyGroup);
  let director: PupoDirector | null = null;
  let pose: PupoPose | null = null;

  const contact = createContactShadow();
  contact.position.y = -1.16;
  scene.add(contact);

  const SUBJECT_RADIUS = 1.45;
  const TARGET = new THREE.Vector3(0, -0.05, 0);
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

  const orbit = { yaw: 0, pitch: 0, velYaw: 0, velPitch: 0 };
  const ORBIT_PITCH_MIN = -0.3;
  const ORBIT_PITCH_MAX = 1.0;
  let dragging: { id: number; x: number; y: number; t: number } | null = null;
  let pressStart: { x: number; y: number; t: number } | null = null;
  const RETURN_DELAY = 2.5;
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
    if (e.button !== 0 || stay?.busy) return;
    if (director?.active) {
      petClient = { x: e.clientX, y: e.clientY };
      if (!pose?.moving && touchPoint()) onTap();
      return;
    }
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    pressStart = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    orbit.velYaw = orbit.velPitch = 0;
    window.clearTimeout(returnTimer);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
  };
  const onOrbitMove = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== dragging.id) return;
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
    if (e.timeStamp - dragging.t > 80) orbit.velYaw = orbit.velPitch = 0;
    dragging = null;
    canvas.classList.remove("is-dragging");
    releasedAt = performance.now();
    invalidate();
    window.clearTimeout(returnTimer);
    returnTimer = window.setTimeout(invalidate, RETURN_DELAY * 1000);
  };
  canvas.addEventListener("pointerdown", onOrbitDown);
  canvas.addEventListener("pointermove", onOrbitMove);
  canvas.addEventListener("pointerup", onOrbitUp);
  canvas.addEventListener("pointercancel", onOrbitUp);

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
  let charge = 0;
  let staticVis = 0;
  let staticVel = 0;
  let squash = 0;
  let squashVel = 0;
  let surprise = 0;
  const smile = [0, 0];
  let petHover = 0;
  let tapJoy = 0;
  const onTap = () => {
    squashVel -= 3.2;
    tapJoy = 1;
    if (charge > 0.3) {
      surprise = 1;
      staticVel -= 6;
      charge = 0;
    }
    invalidate();
  };
  let petHas = false;
  let petAmount = 0;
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

  const touchPoint = () => {
    if (!petClient || stay?.busy || pose?.moving) return null;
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
      petPos.lerp(hit, 1 - Math.exp(-28 * dt)).normalize();
      petVel.subVectors(petPos, petPrev).divideScalar(Math.max(dt, 1e-3));
      petVel.addScaledVector(petPos, -petVel.dot(petPos));
      const speed = petVel.length();
      const fast = smooth01(speed, 0.15, 2.4);
      const moving = smooth01(speed, 0.03, 0.12);
      petCombTarget
        .copy(petVel)
        .normalize()
        .multiplyScalar(moving * (0.8 + 0.15 * fast));
      brush.comb.lerp(petCombTarget, 1 - Math.exp(-12 * dt));
      brush.press = THREE.MathUtils.lerp(
        brush.press,
        0.6 - 0.25 * fast,
        1 - Math.exp(-8 * dt),
      );
      brush.radius = 0.2 + 0.05 * fast;
      brush.from.copy(petPrev);
      brush.to.copy(petPos);
      brush.on = true;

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
      charge *= Math.exp(-dt / 15);
    }
    groom.step(dt, brush);
    model.fur.uGroom.value = groom.texture();
  };

  const pointer = new THREE.Vector2();
  const pointerTarget = new THREE.Vector2();
  let lastPointerMove = performance.now();
  const onPointerMove = (e: PointerEvent) => {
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

  let lastScrollY = window.scrollY;
  let scrollVel = 0;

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

  const tilt = new THREE.Vector2();
  const tiltTarget = new THREE.Vector2();
  const readTilt = createTilt();
  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    const { x, y } = readTilt(e.beta, e.gamma, screen.orientation?.angle ?? 0);
    tiltTarget.set(x, y);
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
  let disposed = false;
  // iPhone e iPad chiedono il permesso, e solo a tocco finito: mentre il dito scende rifiutano da soli.
  // Si chiede toccando il pupo nella hero, non mentre si scende sul prato o si sceglie una porta
  const askTilt = () => {
    if (director?.active) return;
    canvas.removeEventListener("click", askTilt);
    Orientation?.requestPermission?.()
      .then((state) => {
        if (state === "granted" && !disposed)
          window.addEventListener("deviceorientation", onOrient);
      })
      .catch(() => {
        // il tocco non è bastato: si riprova al prossimo
        if (!disposed) canvas.addEventListener("click", askTilt);
      });
  };
  if (coarse && Orientation?.requestPermission)
    canvas.addEventListener("click", askTilt);
  else if (coarse && Orientation)
    window.addEventListener("deviceorientation", onOrient);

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
  const prevRot = new THREE.Vector2();
  let prevY = 0;
  const flowTarget = new THREE.Vector3();
  const gravity = new THREE.Vector3();
  const headQuat = new THREE.Quaternion();
  let stay: EntranceState | null = null;
  let homeShadow = 1;

  const animate = (dt: number) => {
    const still = isStill();
    // in pausa il respiro resta a metà, dov'è: col movimento ridotto non c'è mai stato
    const calm = reducedMotion.matches;
    if (!isMotionPaused()) time += dt;
    stay = entrance ? entrance.update(performance.now()) : null;
    const entering = stay?.busy ?? false;
    const home = stay?.home ?? true;
    pose = director?.update(dt, stay) ?? null;
    const facing = pose ? 1 - pose.turned : 1;

    if (focusEl?.isConnected && !still) {
      const r = focusEl.getBoundingClientRect();
      const c = (home ? root : canvas).getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      pointerTarget.set(
        (cx / window.innerWidth) * 2 - 1,
        -(cy / window.innerHeight) * 2 + 1,
      );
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

    pointer.x = damp(pointer.x, still ? 0 : pointerTarget.x, 5, dt);
    pointer.y = damp(pointer.y, still ? 0 : pointerTarget.y, 5, dt);
    scroll = damp(scroll, scrollTarget, 6, dt);

    const sy = window.scrollY;
    scrollVel = damp(scrollVel, (sy - lastScrollY) / Math.max(dt, 1e-3), 8, dt);
    lastScrollY = sy;
    const scrollKick =
      still || entering ? 0 : THREE.MathUtils.clamp(scrollVel / 2500, -1, 1);

    tilt.x = damp(tilt.x, still ? 0 : tiltTarget.x, 6, dt);
    tilt.y = damp(tilt.y, still ? 0 : tiltTarget.y, 6, dt);

    const staticTarget = still
      ? 0
      : THREE.MathUtils.smoothstep(charge, 0.12, 0.9);
    staticVel += ((staticTarget - staticVis) * 40 - staticVel * 7.5) * dt;
    staticVis += staticVel * dt;
    model.fur.uStatic.value = staticVis;
    squashVel += (-squash * 170 - squashVel * 7) * dt;
    squash += squashVel * dt;
    if (still) squash = squashVel = 0;
    surprise = damp(surprise, 0, 2.5, dt);
    tapJoy = Math.max(0, tapJoy - dt / 1.5);
    const smileTarget = still
      ? 0
      : Math.max(
          0.3 * petHover,
          Math.min(1, petAmount * 1.6),
          Math.min(1, tapJoy * 2),
        ) *
        (1 - Math.min(1, surprise * 2));
    for (let i = 0; i < 2; i++) {
      const target = smileTarget * (i ? 0.93 : 1);
      const rate = target > smile[i] ? (i ? 4.2 : 5) : i ? 1.6 : 1.9;
      smile[i] = damp(smile[i], target, rate, dt);
      if (smile[i] < 1e-3) smile[i] = 0;
    }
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
      entering
    ) {
      settleFrames = Math.max(settleFrames, 2);
    }

    const float = calm || !home ? 0 : Math.sin(time * 1.05) * 0.045;
    const breath = calm ? 0 : Math.sin(time * 1.4 + 0.6) * 0.009;
    model.root.position.y = baseY + float;
    const sq = squash;
    model.head.scale.set(
      1 - breath * 0.6 - sq * 0.55,
      1 + breath + sq,
      1 - breath * 0.6 - sq * 0.55,
    );
    model.root.rotation.set(0, 0, 0);
    if (pose) {
      model.root.quaternion.multiply(pose.quaternion);
      model.root.position.y += pose.hop;
      const w = 1 / Math.sqrt(pose.stretch);
      bodyGroup.scale.set(w, pose.stretch, w);
    } else bodyGroup.scale.setScalar(1);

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
      if ((performance.now() - releasedAt) / 1000 > RETURN_DELAY) {
        const front = Math.round(orbit.yaw / (Math.PI * 2)) * Math.PI * 2;
        const back = leaving ? 7 : 2.2;
        orbit.yaw = damp(orbit.yaw, front, back, dt);
        orbit.pitch = damp(orbit.pitch, 0, back, dt);
        orbit.velYaw = orbit.velPitch = 0;
      }
    }
    if (!pose) placeCamera();
    contact.rotation.y = orbit.yaw;
    contact.position.x = -Math.sin(orbit.yaw) * 0.3;
    contact.position.z = -Math.cos(orbit.yaw) * 0.3;

    homeShadow = damp(homeShadow, home ? 1 : 0, 8, dt);
    const lift = (float + 0.045) / 0.09;
    contact.scale.setScalar(1.9 - lift * 0.2);
    (contact.material as THREE.MeshBasicMaterial).opacity =
      (0.5 - lift * 0.12) * homeShadow;
    contact.visible = homeShadow > 0.01;

    const scrollTurn = still
      ? 0
      : THREE.MathUtils.smootherstep(scroll, 0, 1) * 0.85;
    let yaw = pointer.x * 0.38 + scrollTurn;
    let pitch =
      -pointer.y * 0.2 + (still ? 0 : Math.sin(scroll * Math.PI) * 0.12);
    petAmount = damp(petAmount, 0, 1.2, dt);
    const lean = still ? 0 : petAmount;
    const follow = 1 - lean * 0.7;
    const roll =
      (still ? 0 : Math.sin(time * 0.6) * 0.025 - pointer.x * 0.05 * follow) -
      petContact.x * -0.04 * lean;
    yaw = yaw * follow - petContact.x * 0.06 * lean;
    pitch = pitch * follow + petContact.y * 0.05 * lean;
    yaw += focusLook.x * 0.12 * focusAmount;
    pitch += scrollKick * 0.14;
    if (pose) {
      yaw *= pose.moving ? 0 : facing;
      pitch *= pose.moving ? 0 : facing;
    }
    // si piega e guarda dalla parte che scende; seduto nelle stanze, meno
    const tilted = !pose ? 1 : pose.moving ? 0 : 0.4;
    const tiltRoll = -tilt.x * 0.38 * tilted;
    yaw += tilt.x * 0.22 * tilted;
    pitch += tilt.y * 0.35 * tilted;
    model.head.rotation.set(
      damp(model.head.rotation.x, pitch, 4, dt),
      damp(model.head.rotation.y, yaw, 4, dt),
      damp(model.head.rotation.z, roll + tiltRoll, 3, dt),
    );

    updatePet(dt);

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
    flowTarget.y -= scrollKick * 0.9;
    if (pose) flowTarget.add(gravity.copy(pose.wind).applyQuaternion(headQuat));
    flowTarget.x += tilt.x * 0.55;
    flowTarget.z -= tilt.y * 0.35;
    const flow = model.fur.uFlow.value;
    const chase = pose?.moving ? 16 : 6;
    flow.x = damp(flow.x, flowTarget.x, chase, dt);
    flow.y = damp(flow.y, flowTarget.y, chase, dt);
    flow.z = damp(flow.z, flowTarget.z, chase, dt);
    model.fur.uTime.value = calm ? 0 : time;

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

    const PUPIL_MAX = 0.24;
    restViewer.copy(camera.position).sub(model.root.position);
    for (const [i, eye] of model.eyes.entries()) {
      eye.rig.updateWorldMatrix(true, false);
      eye.rig.worldToLocal(toViewer.copy(camera.position)).normalize();
      restInverse.copy(eye.rig.matrix).invert();
      restDir.copy(restViewer).applyMatrix4(restInverse).normalize();
      const REST_TOWARD = 0.55;
      look.set(
        (Math.asin(toViewer.x) - Math.asin(restDir.x) * (1 - REST_TOWARD)) *
          0.85 +
          saccade.x * 0.08,
        (Math.asin(toViewer.y) - Math.asin(restDir.y) * (1 - REST_TOWARD)) *
          0.85 +
          saccade.y * 0.08,
      );
      look.x += focusLook.x * 0.35 * focusAmount;
      look.y += focusLook.y * 0.35 * focusAmount;
      look.x += tilt.x * 0.2 * tilted;
      look.y -= tilt.y * 0.16 * tilted;
      if (pose)
        look.multiplyScalar(facing).addScaledVector(pose.gaze, 1 - facing);
      if (look.length() > PUPIL_MAX) look.setLength(PUPIL_MAX);
      gazeYaw[i] = damp(gazeYaw[i], look.x, 14, dt);
      gazePitch[i] = damp(gazePitch[i], look.y, 14, dt);
      gazeEuler.set(-gazePitch[i], gazeYaw[i], 0);
      eye.setGaze(gazeQuat.setFromEuler(gazeEuler));
      eye.rig.scale.setScalar(1 + 0.1 * surprise + 0.04 * focusAmount);
    }

    model.setFloor(home ? -100 : model.root.position.y + PUPO_FLOOR);
  };

  let visible = false;
  let running = false;
  // gli shader si compilano in parallelo (compileAsync) prima del primo frame,
  // così il thread principale non resta bloccato a lungo
  let compiled = false;
  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });
  const html = document.documentElement;
  const covered = () => html.classList.contains("is-preloading");
  let wasCovered = covered();
  let coveredFrames = 0;
  let settleFrames = 0;
  let frames = 0;
  let frameTimeSum = 0;
  let fps = 0;
  let needsFit = false;
  let slow = false;
  let tired = 0;

  const frame = () => {
    if (needsFit || (slow && !stay?.busy && !director?.busy)) {
      if (slow) dpr = Math.max(1, dpr - 0.25);
      needsFit = slow = false;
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

    frames++;
    frameTimeSum += dt;
    if (frames === 90) {
      fps = Math.round(frames / frameTimeSum);
      // si scende e basta: risalire vorrebbe dire rallentare di nuovo, avanti e indietro
      // Due misure lente di fila: un intoppo solo non basta
      tired = fps < 50 ? tired + 1 : 0;
      slow ||= tired > 1 && dpr > 1;
      frames = 0;
      frameTimeSum = 0;
    }

    // spento a metà di un viaggio: si finisce, poi ci si ferma
    if (isStill() && --settleFrames <= 0 && !director?.busy) stop();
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
    settleFrames = isMotionPaused() ? 200 : 90;
    start();
  }

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) invalidate();
    else stop();
  });
  io.observe(canvas);

  const coverObserver = new MutationObserver(() => {
    const now = covered();
    if (wasCovered && !now) invalidate();
    wasCovered = now;
  });
  coverObserver.observe(html, { attributes: true, attributeFilter: ["class"] });

  renderer
    .compileAsync(scene, camera)
    .catch(() => {})
    .finally(() => {
      compiled = true;
      invalidate();
    });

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

  // three.js ricarica da sé ciò che ha una copia in memoria: quello che è stato disegnato
  // sulla scheda grafica va ridisegnato
  const onRestored = () => {
    lighting.bake();
    model.bake();
    groom.reset();
    director?.restore();
    invalidate();
  };
  canvas.addEventListener("webglcontextrestored", onRestored);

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
      disposed = true;
      stop();
      visible = false;
      director?.dispose();
      coverObserver.disconnect();
      window.removeEventListener("motion:change", invalidate);
      reducedMotion.removeEventListener("change", invalidate);
      canvas.removeEventListener("webglcontextrestored", onRestored);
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
      canvas.removeEventListener("click", askTilt);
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
