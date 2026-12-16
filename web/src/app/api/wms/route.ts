import { CAPAS, type Anio } from "@/lib/capas";
import { obtenerImagenWms } from "@/lib/wms/servidor";

const LIMITE_MUNDO = 20037508.34;
const CACHE_TESELA =
  "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";
const CLAVES_PERMITIDAS = new Set<string>(Object.keys(CAPAS));

// PNG transparente de 1 × 1 px: se responde fuera del área de la ortofoto
// para que Leaflet no registre errores en consola al pedir teselas vecinas.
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

function claveMinuscula(parametros: URLSearchParams) {
  const mapa = new Map<string, string>();
  parametros.forEach((valor, clave) => {
    mapa.set(clave.toLowerCase(), valor);
  });
  return mapa;
}

/**
 * Proxy de GetMap del WMS de Ellipsis Drive.
 *
 * El navegador solo pide /api/wms?layers=2024|2025... y este servidor arma la
 * petición al proveedor. Si existe ELLIPSIS_WMS_TOKEN, se agrega aquí y nunca
 * se expone al cliente. Las teselas son imágenes estáticas, así que se cachean
 * en el CDN para no gastar la cuota del servicio en cada visita.
 */
export async function GET(request: Request) {
  const q = claveMinuscula(new URL(request.url).searchParams);

  if ((q.get("request") ?? "").toLowerCase() !== "getmap") {
    return errorJson("Solo se admite GetMap.", 400);
  }

  const clave = (q.get("layers") ?? "").trim() as Anio;
  const capa = CLAVES_PERMITIDAS.has(clave) ? CAPAS[clave] : null;
  if (!capa) {
    return errorJson("Capa no permitida.", 400);
  }

  const bboxTexto = q.get("bbox") ?? "";
  const bbox = bboxTexto.split(",").map(Number);
  if (
    bbox.length !== 4 ||
    bbox.some((n) => !Number.isFinite(n)) ||
    Math.abs(bbox[0]) > LIMITE_MUNDO ||
    Math.abs(bbox[1]) > LIMITE_MUNDO ||
    Math.abs(bbox[2]) > LIMITE_MUNDO ||
    Math.abs(bbox[3]) > LIMITE_MUNDO ||
    bbox[0] >= bbox[2] ||
    bbox[1] >= bbox[3]
  ) {
    return errorJson("BBox inválido.", 400);
  }

  const ancho = Number(q.get("width"));
  const alto = Number(q.get("height"));
  if (
    !Number.isInteger(ancho) ||
    !Number.isInteger(alto) ||
    ancho < 1 ||
    alto < 1 ||
    ancho > 1024 ||
    alto > 1024
  ) {
    return errorJson("Dimensiones inválidas (máximo 1024 × 1024).", 400);
  }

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
    const imagen = await obtenerImagenWms(
      capa,
      [bbox[0], bbox[1], bbox[2], bbox[3]],
      ancho,
      alto,
    );
    return new Response(imagen, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": CACHE_TESELA,
      },
    });
  } catch (error) {
    const mensaje =
      error instanceof Error && error.message === "WMS_NO_DISPONIBLE"
        ? "El servicio WMS no está disponible."
        : "No se pudo contactar con el servicio WMS.";
    return errorJson(mensaje, 502);
  }
}
