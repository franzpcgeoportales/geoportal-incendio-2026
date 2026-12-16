import { connection } from "next/server";
import { codificarPngRgb } from "@/lib/dem/png";
import { elevacionEnDem } from "@/lib/dem/servidor";
import { limitesTesela3857 } from "@/lib/teselas";

const CACHE_TESELA =
  "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";
const LADO = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 19;

function errorJson(mensaje: string, status: number) {
  return Response.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Tesela de relieve en codificación Terrarium (RGB) para la vista 3D:
 * elevación = (R × 256 + G + B / 256) − 32768 metros.
 * Fuera del DEM se repite el borde de la cuadrícula para no dejar huecos.
 */
export async function GET(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{ z: string; x: string; y: string }>;
  },
) {
  await connection();
  const { z: zTexto, x: xTexto, y: yTexto } = await params;
  const z = Number(zTexto);
  const x = Number(xTexto);
  const y = Number(yTexto);
  const maximo = 2 ** z;
  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < MIN_ZOOM ||
    z > MAX_ZOOM ||
    x < 0 ||
    y < 0 ||
    x >= maximo ||
    y >= maximo
  ) {
    return errorJson("Tesela de DEM inválida.", 400);
  }

  const [minX, , maxX, maxY] = limitesTesela3857(z, x, y);
  const paso = (maxX - minX) / LADO;
  const rgb = new Uint8Array(LADO * LADO * 3);

  let destino = 0;
  for (let fila = 0; fila < LADO; fila++) {
    const y3857 = maxY - (fila + 0.5) * paso;
    for (let columna = 0; columna < LADO; columna++) {
      const x3857 = minX + (columna + 0.5) * paso;
      const elevacion = elevacionEnDem(x3857, y3857, true) ?? 0;
      const valor = Math.max(0, Math.min(65535.99, elevacion + 32768));
      const entero = Math.floor(valor);
      rgb[destino++] = (entero >> 8) & 0xff;
      rgb[destino++] = entero & 0xff;
      rgb[destino++] = Math.floor((valor - entero) * 256) & 0xff;
    }
  }

  const png = codificarPngRgb(LADO, LADO, rgb);
  return new Response(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": CACHE_TESELA,
    },
  });
}
