import { connection } from "next/server";
import { CAPAS, type Anio } from "@/lib/capas";
import { limitesTesela3857 } from "@/lib/teselas";
import { obtenerImagenWms } from "@/lib/wms/servidor";

const CACHE_TESELA =
  "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";
const MAX_ZOOM = 22;

// PNG transparente de 1 × 1 px para teselas fuera del área de la ortofoto.
const PNG_TRANSPARENTE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

function errorJson(mensaje: string, status: number) {
  return Response.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Teselas XYZ (EPSG:3857) de las ortofotos 2024/2025 para MapLibre en la
 * vista 3D. Cada tesela se pide al WMS como GetMap de 256 × 256 y se cachea
 * en el CDN igual que /api/wms.
 */
export async function GET(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{ anio: string; z: string; x: string; y: string }>;
  },
) {
  await connection();
  const { anio, z: zTexto, x: xTexto, y: yTexto } = await params;
  const clave = anio as Anio;
  if (!Object.hasOwn(CAPAS, clave)) {
    return errorJson("Año no permitido.", 400);
  }
  const capa = CAPAS[clave];

  const z = Number(zTexto);
  const x = Number(xTexto);
  const y = Number(yTexto);
  const maximo = 2 ** z;
  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 0 ||
    z > MAX_ZOOM ||
    x < 0 ||
    y < 0 ||
    x >= maximo ||
    y >= maximo
  ) {
    return errorJson("Tesela inválida.", 400);
  }

  const bbox = limitesTesela3857(z, x, y);
  const [xMin, yMin, xMax, yMax] = capa.extent3857;
  const tocaCapa =
    bbox[2] > xMin && bbox[0] < xMax && bbox[3] > yMin && bbox[1] < yMax;
  if (!tocaCapa) {
    return new Response(PNG_TRANSPARENTE, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": CACHE_TESELA,
      },
    });
  }

  try {
    const imagen = await obtenerImagenWms(capa, bbox, 256, 256);
    return new Response(imagen, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": CACHE_TESELA,
      },
    });
  } catch {
    return errorJson("No se pudo obtener la tesela de la ortofoto.", 502);
  }
}
