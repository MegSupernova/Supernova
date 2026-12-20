import * as THREE from "three";

/*
 * Simulazione della pettinatura del pelo (carezza), tutta sulla GPU.
 *
 * Il campo vive in una texture ottaedrica: ogni texel è una direzione sulla testa
 * (lo stesso modo in cui il pelo trova i suoi peli). Per ogni direzione:
 *   stato     rgb = piega del pelo (vettore tangente, spazio della testa), a = pressione
 *   velocità  rgb = velocità della piega
 * Ogni frame (solo mentre serve) un passo di simulazione:
 *   - molla smorzata verso il riposo, appena sotto lo smorzamento critico: il pelo torna
 *     su con un minimo di rimbalzo, come una fibra elastica;
 *   - rigidità che varia piano sulla superficie: le zone non tornano tutte insieme;
 *   - accoppiamento tra vicini (laplaciano): una fibra piegata trascina un po' quelle
 *     accanto, la deformazione si allarga morbida;
 *   - il "dito": un segmento (da dove era a dove è, così anche i movimenti veloci non
 *     lasciano buchi) con impronta morbida; trascina la piega verso il verso del gesto
 *     e preme, aprendo le fibre a raggiera intorno al punto di contatto.
 * Due render target a 2 uscite (stato + velocità) in ping-pong: nessuna lettura sulla
 * CPU, nessuna allocazione per frame.
 */

const OCTA = /* glsl */ `
  vec2 octEncode(vec3 n) {
    n /= abs(n.x) + abs(n.y) + abs(n.z);
    vec2 p = n.xy;
    if (n.z < 0.0) {
      p = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
    }
    return p * 0.5 + 0.5;
  }
  vec3 octDecode(vec2 uv) {
    vec2 f = uv * 2.0 - 1.0;
    vec3 n = vec3(f, 1.0 - abs(f.x) - abs(f.y));
    float t = max(-n.z, 0.0);
    n.x += n.x >= 0.0 ? -t : t;
    n.y += n.y >= 0.0 ? -t : t;
    return normalize(n);
  }
`;

/** Da usare negli shader che leggono il campo (il pelo) */
export const GROOM_GLSL = OCTA;

export interface Brush {
  /** Il dito è sul pelo */
  on: boolean;
  /** Inizio e fine del tratto di questo frame (direzioni sulla testa) */
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Verso e intensità della piega che il dito impone (tangente, |v| ≤ 0.9) */
  comb: THREE.Vector3;
  /** Pressione 0..1 */
  press: number;
  /** Raggio dell'impronta (corda sulla sfera unitaria) */
  radius: number;
}

export function createGroom(renderer: THREE.WebGLRenderer, lowPower: boolean) {
  const size = lowPower ? 64 : 128;
  // half float: filtrabile in WebGL2; per scriverci serve EXT_color_buffer_float/half
  const supported =
    renderer.extensions.has("EXT_color_buffer_float") ||
    renderer.extensions.has("EXT_color_buffer_half_float");

  const makeTarget = () =>
    new THREE.WebGLRenderTarget(size, size, {
      count: 2,
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      generateMipmaps: false,
    });
  let read = makeTarget();
  let write = makeTarget();

  const uniforms = {
    uState: { value: read.textures[0] },
    uVel: { value: read.textures[1] },
    uTexel: { value: 1 / size },
    uDt: { value: 0 },
    uBrushOn: { value: 0 },
    uBrushA: { value: new THREE.Vector3(0, 0, 1) },
    uBrushB: { value: new THREE.Vector3(0, 0, 1) },
    uBrushComb: { value: new THREE.Vector3() },
    uBrushPress: { value: 0 },
    uBrushRadius: { value: 0.22 },
  };

  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      in vec3 position;
      out vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uState;
      uniform sampler2D uVel;
      uniform float uTexel;
      uniform float uDt;
      uniform float uBrushOn;
      uniform vec3 uBrushA;
      uniform vec3 uBrushB;
      uniform vec3 uBrushComb;
      uniform float uBrushPress;
      uniform float uBrushRadius;
      in vec2 vUv;
      layout(location = 0) out vec4 oState;
      layout(location = 1) out vec4 oVel;
      ${OCTA}

      // ritorno elastico: il pelo tiene la piega per un attimo e si rialza in ~2 s,
      // con un rimbalzo appena visibile (smorzamento ~0,85 del critico)
      const float STIFF = 2.6;
      const float DAMP = 2.7;
      const float COUPLE = 6.0;   // influenza delle fibre vicine
      // attrito tra fibre vicine: smorza le pieghe strette (senza, vibrano a lungo)
      const float VISC = 5.0;
      const float DRAG = 140.0;    // quanto il dito trascina le fibre che tocca

      void main() {
        vec3 n = octDecode(vUv);
        vec4 s = texture(uState, vUv);
        vec3 d = s.rgb;
        float press = s.a;
        vec3 v = texture(uVel, vUv).rgb;

        // vicini: la piega si propaga morbida alle fibre accanto
        vec3 lap =
          texture(uState, vUv + vec2(uTexel, 0.0)).rgb +
          texture(uState, vUv - vec2(uTexel, 0.0)).rgb +
          texture(uState, vUv + vec2(0.0, uTexel)).rgb +
          texture(uState, vUv - vec2(0.0, uTexel)).rgb - 4.0 * d;
        vec3 lapV =
          texture(uVel, vUv + vec2(uTexel, 0.0)).rgb +
          texture(uVel, vUv - vec2(uTexel, 0.0)).rgb +
          texture(uVel, vUv + vec2(0.0, uTexel)).rgb +
          texture(uVel, vUv - vec2(0.0, uTexel)).rgb - 4.0 * v;

        // rigidità che cambia piano sulla superficie: il ritorno non è sincronizzato
        float vary = 0.5 + 0.5 * sin(dot(n, vec3(9.1, 12.7, 7.3))) * sin(dot(n, vec3(-6.3, 4.9, 11.2)));
        float k = STIFF * (0.75 + 0.5 * vary);

        // il dito: distanza dal tratto percorso in questo frame
        vec3 ab = uBrushB - uBrushA;
        float h = clamp(dot(n - uBrushA, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
        vec3 c = uBrushA + ab * h;
        float dist = length(n - c);
        float w = uBrushOn * (1.0 - smoothstep(uBrushRadius * 0.2, uBrushRadius, dist));
        w *= w * (3.0 - 2.0 * w); // bordo ancora più morbido

        // sotto la pressione le fibre si aprono a raggiera intorno al dito
        vec3 out_ = n - c;
        out_ -= n * dot(out_, n);
        float ol = length(out_);
        vec3 splay = ol > 1e-5 ? out_ / ol : vec3(0.0);
        vec3 target = uBrushComb + splay * uBrushPress * 0.6 * smoothstep(0.0, uBrushRadius * 0.6, dist);

        vec3 acc = -k * d - DAMP * v + COUPLE * lap + VISC * lapV;
        // dove il dito tocca, la piega insegue il gesto (con smorzamento proprio)
        acc += (target - d) * DRAG * w - v * 22.0 * w;

        // semi-implicito: stabile anche con dt variabili
        v += acc * uDt;
        d += v * uDt;
        // solo tangente: le fibre si piegano sulla pelle, non dentro
        d -= n * dot(d, n);
        v -= n * dot(v, n);
        float len = length(d);
        if (len > 0.95) {
          d *= 0.95 / len;
          v *= 0.5;
        }

        // pressione: si appoggia in fretta, si rialza più piano (e non tutta insieme)
        float pt = w * uBrushPress;
        press = pt > press
          ? mix(press, pt, 1.0 - exp(-16.0 * uDt))
          : press * exp(-(1.6 + 0.8 * vary) * uDt);

        oState = vec4(d, press);
        oVel = vec4(v, 0.0);
      }`,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.Camera();

  const clearColor = new THREE.Color();
  const clear = (target: THREE.WebGLRenderTarget) => {
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.setClearColor(clearColor, alpha);
    renderer.setRenderTarget(null);
  };
  if (supported) {
    clear(read);
    clear(write);
  }

  // la simulazione gira solo mentre c'è qualcosa da muovere
  let restIn = 0;

  const step = (dt: number, brush: Brush) => {
    if (!supported) return;
    if (brush.on) restIn = 6;
    else if (restIn <= 0) return;
    restIn -= dt;
    // passi da al massimo 1/60 s: stabilità uguale a qualsiasi frame rate
    const steps = Math.min(4, Math.ceil(dt * 60));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      // il tratto del dito si distribuisce sui sotto-passi
      uniforms.uBrushA.value.lerpVectors(brush.from, brush.to, i / steps);
      uniforms.uBrushB.value.lerpVectors(brush.from, brush.to, (i + 1) / steps);
      uniforms.uBrushOn.value = brush.on ? 1 : 0;
      uniforms.uBrushComb.value.copy(brush.comb);
      uniforms.uBrushPress.value = brush.press;
      uniforms.uBrushRadius.value = brush.radius;
      uniforms.uDt.value = h;
      uniforms.uState.value = read.textures[0];
      uniforms.uVel.value = read.textures[1];
      renderer.setRenderTarget(write);
      renderer.render(scene, camera);
      [read, write] = [write, read];
    }
    renderer.setRenderTarget(null);
  };

  return {
    /** Stato corrente da leggere nel pelo (null se il browser non può simulare) */
    texture: () => (supported ? read.textures[0] : null),
    step,
    dispose() {
      read.dispose();
      write.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
