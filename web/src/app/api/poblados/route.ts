import { connection } from "next/server";
import { consultar } from "@/lib/servidor";
import type { ColeccionPoblados } from "@/lib/poblados";

type FilaPoblado = {
  id: number;
  lon: number;
  lat: number;
  descripcion: string | null;
  acc_desc: string | null;
  ela_desc: string | null;
  zvh: number | null;
  distancia_m: number | null;
};

/**
 * Poblados dentro de 1 km de las ortofotos (public.incendio_poblados).
 * Devuelve GeoJSON; la conexión a Supabase ocurre solo en el servidor.
 */
export async function GET() {
  await connection();

  try {
    const filas = await consultar<FilaPoblado>(
      `SELECT id,
              ST_X(geom)::float8 AS lon,
              ST_Y(geom)::float8 AS lat,
              descripcion,
              acc_desc,
              ela_desc,
              zvh,
              distancia_m
         FROM public.incendio_poblados
        ORDER BY distancia_m, id`,
    );

    const cuerpo: ColeccionPoblados = {
      type: "FeatureCollection",
      features: filas.map((fila) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [fila.lon, fila.lat],
        },
        properties: {
          id: fila.id,
          descripcion: fila.descripcion,
          acc_desc: fila.acc_desc,
          ela_desc: fila.ela_desc,
          zvh: fila.zvh,
          distancia_m: fila.distancia_m,
        },
      })),
    };

    return Response.json(cuerpo, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return Response.json(
      { error: "No se pudo consultar la capa de poblados." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
