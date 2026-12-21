import type { APIRoute } from "astro";
import sharp from "sharp";
import { faviconSvg } from "../scripts/favicon";

/* Stessa favicon in PNG, per Safari e per l'icona della schermata Home */
export const GET: APIRoute = async () => {
  const png = await sharp(Buffer.from(faviconSvg()), { density: 300 })
    .resize(180, 180, { fit: "contain", background: "#ffffff00" })
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
};
