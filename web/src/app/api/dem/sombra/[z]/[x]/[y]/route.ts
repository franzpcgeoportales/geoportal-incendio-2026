import { connection } from "next/server";
import { codificarPngRgba } from "@/lib/dem/png";
import {
  DEM_EXTENT_3857,
  DEM_RESOLUCION,
  elevacionEnDem,
} from "@/lib/dem/servidor";
import { limitesTesela3857 } from "@/lib/teselas";

const CACHE_TESELA =
  "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";
const LADO = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 19;

// PNG transparente de 1 × 1 px para teselas fuera del DEM.
const PNG_TRANSPARENTE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

// Luz desde el noroeste (315°) con 45° de altitud, convención cartográfica.
const AZIMUT = (315 * Math.PI) / 180;
const ALTITUD = (45 * Math.PI) / 180;
const LUZ_X = Math.cos(ALTITUD) * Math.sin(AZIMUT);
const LUZ_Y = Math.cos(ALTITUD) * Math.cos(AZIMUT);
const LUZ_Z = Math.sin(ALTITUD);
// Valor de iluminación de un terreno horizontal (sombreado neutro).
const PLANO = LUZ_Z;
const PASO = DEM_RESOLUCION;

function errorJson(mensaje: string, status: number) {
  return Response.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Tesela RGBA de sombreado del relieve calculada a partir del DEM de 3 m.
 * Se usa como capa raster en la vista 3D en lugar de una capa hillshade de
 * MapLibre, que genera franjas en los bordes de la cuadrícula local.
 * Zonas en sombra: negro con alfa; laderas iluminadas: blanco con alfa.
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
    return errorJson("Tesela de sombreado inválida.", 400);
  }

  const [minX, minY, maxX, maxY] = limitesTesela3857(z, x, y);
  const [demMinX, demMinY, demMaxX, demMaxY] = DEM_EXTENT_3857;
  const tocaDem =
    maxX > demMinX && minX < demMaxX && maxY > demMinY && minY < demMaxY;
  if (!tocaDem) {
    return new Response(PNG_TRANSPARENTE, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": CACHE_TESELA,
      },
    });
  }

  const paso = (maxX - minX) / LADO;
  const rgba = new Uint8Array(LADO * LADO * 4);
  let destino = 0;
  for (let fila = 0; fila < LADO; fila++) {
    const y3857 = maxY - (fila + 0.5) * paso;
    for (let columna = 0; columna < LADO; columna++) {
      const x3857 = minX + (columna + 0.5) * paso;
      if (
        x3857 < demMinX ||
        x3857 > demMaxX ||
        y3857 < demMinY ||
        y3857 > demMaxY
      ) {
        destino += 4;
        continue;
      }
      const este = elevacionEnDem(x3857 + PASO, y3857, true) ?? 0;
      const oeste = elevacionEnDem(x3857 - PASO, y3857, true) ?? 0;
      const norte = elevacionEnDem(x3857, y3857 + PASO, true) ?? 0;
      const sur = elevacionEnDem(x3857, y3857 - PASO, true) ?? 0;
      const nx = -(este - oeste) / (2 * PASO);
      const ny = -(norte - sur) / (2 * PASO);
      const modulo = Math.hypot(nx, ny, 1);
      const luz = Math.max(
        0,
        Math.min(1, (nx * LUZ_X + ny * LUZ_Y + LUZ_Z) / modulo),
      );
      const diferencia = luz - PLANO;

      if (diferencia < 0) {
        // Sombra: negro con alfa proporcional.
        rgba[destino] = 0;
        rgba[destino + 1] = 0;
        rgba[destino + 2] = 12;
        rgba[destino + 3] = Math.round(
          Math.min(1, -diferencia / 0.6) * 150,
        );
      } else {
        // Ladera iluminada: blanco cálido con alfa proporcional.
        rgba[destino] = 255;
        rgba[destino + 1] = 250;
        rgba[destino + 2] = 240;
        rgba[destino + 3] = Math.round(
          Math.min(1, diferencia / 0.32) * 105,
        );
      }
      destino += 4;
    }
  }

  const png = codificarPngRgba(LADO, LADO, rgba);
  return new Response(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": CACHE_TESELA,
    },
  });
}
