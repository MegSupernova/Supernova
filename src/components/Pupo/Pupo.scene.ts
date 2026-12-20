import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildPupo, QUALITY_HIGH, QUALITY_LOW } from "./Pupo.model";

/*
 * Scena del pupo rosa: luci, ombre, camera e animazione.
 *
 * Gerarchia animata:
 *   root  → galleggiamento (y) e ombra di contatto
 *   head  → rotazione verso il mouse e con lo scroll, respiro (squash & stretch)
 * rig   → battito di ciglia (scale y sul centro della perlina)
 *   pupil → sguardo sempre rivolto all'utente (pupilla + riflessi traslati nel piano dell'occhio)
 */

export interface PupoScene {
  dispose: () => void;
  stats: () => { triangles: number; calls: number; dpr: number; fps: number };
}

const damp = THREE.MathUtils.damp;

export function createPupoScene(canvas: HTMLCanvasElement, root: HTMLElement): PupoScene {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lowPower =
    window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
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
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  /* ---------- illuminazione ---------- */
  // Ambiente da studio generato al volo (nessun HDR da scaricare): riflessi credibili sulla lacca
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();

  // Key: calda, alta a sinistra, ombre morbide
  const key = new THREE.DirectionalLight("#fff1e4", 2.4);
  key.position.set(-2.6, 3.4, 3.6);
  key.castShadow = true;
  key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -1.4;
  key.shadow.camera.right = key.shadow.camera.top = 1.4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 9;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  // Fill: fredda e debole da destra, apre le ombre senza appiattirle
  const fill = new THREE.DirectionalLight("#ffe6fb", 0.9);
  fill.position.set(3.5, 0.6, 2.5);
  // Rim: da dietro in alto, stacca la silhouette dallo sfondo (il ruolo del contorno nell'SVG)
  const rim = new THREE.DirectionalLight("#ffffff", 2.6);
  rim.position.set(1.8, 2.6, -3.8);
  const rimLow = new THREE.DirectionalLight("#ffd0f6", 1.1);
  rimLow.position.set(-2.4, -1.4, -3);
  scene.add(key, key.target, fill, rim, rimLow);

  /* ---------- modello ---------- */
  const model = buildPupo(lowPower ? QUALITY_LOW : QUALITY_HIGH);
  scene.add(model.root);

  // Ombra di contatto: texture radiale morbida sotto il pupo, reagisce al galleggiamento
  const contact = createContactShadow();
  contact.position.y = -1.16;
  scene.add(contact);

  /* ---------- camera responsive ---------- */
  const SUBJECT_RADIUS = 1.45; // corpo + galleggiamento + margine
  let baseY = 0;
  const fit = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const dist = SUBJECT_RADIUS / Math.sin(Math.min(vFov, hFov) / 2);
    // leggermente dall'alto: si legge il volume della visiera
    camera.position.set(0, dist * 0.12, dist);
    camera.lookAt(0, -0.05, 0);
    camera.updateProjectionMatrix();
    baseY = 0;
    invalidate();
  };

  /* ---------- input ---------- */
  const pointer = new THREE.Vector2(); // -1..1 sulla finestra
  const pointerTarget = new THREE.Vector2();
  let lastPointerMove = performance.now();
  const onPointerMove = (e: PointerEvent) => {
    pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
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
    scrollTarget = range > 0 ? THREE.MathUtils.clamp(-rect.top / range, 0, 1) : 0;
    invalidate();
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- animazione ---------- */
  const clock = new THREE.Clock();
  let time = 0;
  let nextBlink = 1.8;
  let blink = 0; // 0 aperto → 1 chiuso
  let blinkPhase = -1;
  let doubleBlink = false;
  const saccade = new THREE.Vector2();
  let nextSaccade = 1.2;
  const look = new THREE.Vector2();
  const toViewer = new THREE.Vector3();
  const restViewer = new THREE.Vector3();
  const restDir = new THREE.Vector3();
  const restInverse = new THREE.Matrix4();
  // perno della pupilla: centro di curvatura della perlina, dietro la sua sommità
  const pivot = new THREE.Vector3(0, 0, -model.eyeCurvature);
  const gazeTmp = new THREE.Vector3();
  const gazeEuler = new THREE.Euler();
  const gazeYaw = [0, 0];
  const gazePitch = [0, 0];
  // Pelo: gravità nello spazio della testa + inerzia dei movimenti
  const prevRot = new THREE.Vector2();
  let prevY = 0;
  const flowTarget = new THREE.Vector3();
  const gravity = new THREE.Vector3();
  const headQuat = new THREE.Quaternion();

  const animate = (dt: number) => {
    const still = reducedMotion.matches;
    time += dt;

    pointer.x = damp(pointer.x, pointerTarget.x, 5, dt);
    pointer.y = damp(pointer.y, pointerTarget.y, 5, dt);
    scroll = damp(scroll, scrollTarget, 6, dt);

    // Idle: galleggiamento lento + respiro, fermi con prefers-reduced-motion
    const float = still ? 0 : Math.sin(time * 1.05) * 0.045;
    const breath = still ? 0 : Math.sin(time * 1.4 + 0.6) * 0.009;
    model.root.position.y = baseY + float;
    model.head.scale.set(1 - breath * 0.6, 1 + breath, 1 - breath * 0.6);

    // Ombra di contatto: più piccola e chiara quando il pupo sale
    const lift = (float + 0.045) / 0.09;
    contact.scale.setScalar(1.9 - lift * 0.2);
    (contact.material as THREE.MeshBasicMaterial).opacity = 0.5 - lift * 0.12;

    // Testa: segue il mouse; con lo scroll parte frontale (come l'SVG) e ruota
    // di tre quarti per mostrare il profilo della visiera
    const scrollTurn = still ? 0 : THREE.MathUtils.smootherstep(scroll, 0, 1) * 0.85;
    const yaw = pointer.x * 0.38 + scrollTurn;
    const pitch = -pointer.y * 0.2 + (still ? 0 : Math.sin(scroll * Math.PI) * 0.12);
    const roll = still ? 0 : Math.sin(time * 0.6) * 0.025 - pointer.x * 0.05;
    model.head.rotation.set(
      damp(model.head.rotation.x, pitch, 4, dt),
      damp(model.head.rotation.y, yaw, 4, dt),
      damp(model.head.rotation.z, roll, 3, dt),
    );

    // Pelo: le punte cadono verso il basso e restano indietro quando la testa si muove
    const yawVel = (model.head.rotation.y - prevRot.x) / Math.max(dt, 1e-3);
    const pitchVel = (model.head.rotation.x - prevRot.y) / Math.max(dt, 1e-3);
    const liftVel = (model.root.position.y - prevY) / Math.max(dt, 1e-3);
    prevRot.set(model.head.rotation.y, model.head.rotation.x);
    prevY = model.root.position.y;
    model.head.getWorldQuaternion(headQuat);
    gravity.set(0, -1, 0).applyQuaternion(headQuat.invert());
    flowTarget
      .copy(gravity)
      .multiplyScalar(0.45)
      .add(gravity.set(-yawVel * 0.35, pitchVel * 0.35 - liftVel * 2.5, 0));
    const flow = model.fur.uFlow.value;
    // molla morbida: il pelo insegue il movimento con un leggero ritardo
    flow.x = damp(flow.x, flowTarget.x, 6, dt);
    flow.y = damp(flow.y, flowTarget.y, 6, dt);
    flow.z = damp(flow.z, flowTarget.z, 6, dt);
    model.fur.uTime.value = still ? 0 : time;

    // Micro-saccadi quando il mouse è fermo: lo sguardo resta vivo
    if (!still && time > nextSaccade) {
      const idle = performance.now() - lastPointerMove > 1800;
      saccade.set(
        idle ? THREE.MathUtils.randFloatSpread(0.5) : THREE.MathUtils.randFloatSpread(0.08),
        idle ? THREE.MathUtils.randFloatSpread(0.35) : THREE.MathUtils.randFloatSpread(0.08),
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
        (Math.asin(toViewer.x) - Math.asin(restDir.x) * (1 - REST_TOWARD)) * 0.85 + saccade.x * 0.08,
        (Math.asin(toViewer.y) - Math.asin(restDir.y) * (1 - REST_TOWARD)) * 0.85 + saccade.y * 0.08,
      );
      if (look.length() > PUPIL_MAX) look.setLength(PUPIL_MAX);
      gazeYaw[i] = damp(gazeYaw[i], look.x, 14, dt);
      gazePitch[i] = damp(gazePitch[i], look.y, 14, dt);
      gazeEuler.set(-gazePitch[i], gazeYaw[i], 0);
      eye.pupil.quaternion.setFromEuler(gazeEuler);
      // rotazione intorno al perno: posizione = P - q·P
      eye.pupil.position.copy(pivot).sub(gazeTmp.copy(pivot).applyQuaternion(eye.pupil.quaternion));
    }

    // Battito di ciglia: chiusura rapida, riapertura più lenta, ogni tanto doppio
    if (!still) {
      if (blinkPhase < 0 && time > nextBlink) {
        blinkPhase = 0;
        doubleBlink = Math.random() < 0.22;
      }
      if (blinkPhase >= 0) {
        blinkPhase += dt;
        const close = 0.07;
        const open = 0.14;
        blink =
          blinkPhase < close
            ? blinkPhase / close
            : Math.max(0, 1 - (blinkPhase - close) / open);
        if (blinkPhase > close + open) {
          if (doubleBlink) {
            doubleBlink = false;
            blinkPhase = -0.0001;
            nextBlink = time + 0.09;
          } else {
            blinkPhase = -1;
            nextBlink = time + THREE.MathUtils.randFloat(2.4, 5.5);
          }
          blink = 0;
        }
      }
    }
    const lid = 1 - THREE.MathUtils.smoothstep(blink, 0, 1) * 0.9;
    for (const eye of model.eyes) eye.rig.scale.y = lid;
  };

  /* ---------- loop di render intelligente ---------- */
  // Con movimento: loop continuo finché la sezione è visibile.
  // Con prefers-reduced-motion: si renderizza solo quando qualcosa cambia.
  let visible = false;
  let running = false;
  let settleFrames = 0;
  let frames = 0;
  let frameTimeSum = 0;
  let fps = 0;

  const frame = () => {
    const dt = Math.min(clock.getDelta(), 1 / 20);
    animate(dt);
    renderer.render(scene, camera);

    // DPR adattivo: se la media scende sotto ~50fps riduce la risoluzione
    frames++;
    frameTimeSum += dt;
    if (frames === 90) {
      fps = Math.round(frames / frameTimeSum);
      if (fps < 50 && dpr > 1) {
        dpr = Math.max(1, dpr - 0.25);
        renderer.setPixelRatio(dpr);
        fit();
      } else if (fps > 58 && dpr < maxDpr) {
        dpr = Math.min(maxDpr, dpr + 0.25);
        renderer.setPixelRatio(dpr);
        fit();
      }
      frames = 0;
      frameTimeSum = 0;
    }

    if (reducedMotion.matches && --settleFrames <= 0) stop();
  };

  const start = () => {
    if (running || !visible) return;
    running = true;
    clock.getDelta();
    renderer.setAnimationLoop(frame);
  };
  const stop = () => {
    running = false;
    renderer.setAnimationLoop(null);
  };
  function invalidate() {
    // in reduced-motion bastano ~1.5s di frame per assestare i damping
    settleFrames = 90;
    start();
  }

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) invalidate();
    else stop();
  });
  io.observe(canvas);

  const ro = new ResizeObserver(fit);
  ro.observe(canvas);
  fit();
  onScroll();
  reducedMotion.addEventListener("change", invalidate);

  return {
    dispose() {
      stop();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      model.dispose();
      envRT.dispose();
      contact.geometry.dispose();
      (contact.material as THREE.MeshBasicMaterial).map?.dispose();
      renderer.dispose();
    },
    stats() {
      let triangles = 0;
      for (const m of model.meshes) {
        const idx = m.geometry.getIndex();
        const tris = (idx ? idx.count : m.geometry.getAttribute("position").count) / 3;
        triangles += tris * (m instanceof THREE.InstancedMesh ? m.count : 1);
      }
      return { triangles, calls: renderer.info.render.calls, dpr, fps };
    },
  };
}

function createContactShadow() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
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
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.z = -0.3;
  mesh.renderOrder = -1;
  return mesh;
}
