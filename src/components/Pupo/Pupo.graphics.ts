const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Serve WebGL 2 e una scheda grafica vera: senza, il 3D lo disegna il processore, un fotogramma
 *  ogni qualche secondo con la pagina bloccata. Lì resta il sito senza 3D. */
export function canDraw3D(canvas: HTMLCanvasElement | OffscreenCanvas) {
  try {
    const gl = canvas.getContext("webgl2", {
      failIfMajorPerformanceCaveat: true,
    }) as WebGL2RenderingContext | null;
    if (!gl) return false;
    let name = String(gl.getParameter(gl.RENDERER));
    // Chrome e Safari dicono il nome vero solo qui; Firefox l'ha già detto, e qui darebbe un avviso
    if (/^webkit/i.test(name)) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !SOFTWARE.test(name);
  } catch {
    return false;
  }
}
