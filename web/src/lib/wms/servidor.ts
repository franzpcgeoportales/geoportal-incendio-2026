import "server-only";
import { WMS_ORIGEN, type CapaIncendio } from "@/lib/capas";

/**
 * Pide una imagen GetMap PNG al WMS de Ellipsis Drive. El token es opcional
 * y solo se lee en el servidor (ELLIPSIS_WMS_TOKEN).
 */
export async function obtenerImagenWms(
  capa: CapaIncendio,
  bbox: [number, number, number, number],
  ancho: number,
  alto: number,
): Promise<ArrayBuffer> {
  const destino = new URL(WMS_ORIGEN);
  const p = destino.searchParams;
  p.set("service", "WMS");
  p.set("version", "1.3.0");
  p.set("request", "GetMap");
  p.set("layers", capa.capa);
  p.set("styles", "");
  p.set("format", "image/png");
  p.set("transparent", "true");
  p.set("crs", "EPSG:3857");
  p.set("bbox", bbox.map((n) => n.toFixed(6)).join(","));
  p.set("width", String(ancho));
  p.set("height", String(alto));

  const token = process.env.ELLIPSIS_WMS_TOKEN?.trim();
  if (token) p.set("token", token);

  const respuesta = await fetch(destino, {
    cache: "no-store",
    headers: { Accept: "image/png" },
  });
  if (!respuesta.ok) {
    throw new Error("WMS_NO_DISPONIBLE");
  }
  return respuesta.arrayBuffer();
}
