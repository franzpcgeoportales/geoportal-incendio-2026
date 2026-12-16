import { calcularPerfil } from "@/lib/dem/servidor";

function errorJson(mensaje: string, status: number) {
  return Response.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Perfil de elevación de una línea dibujada en el mapa.
 * Cuerpo: { "puntos": [[lon, lat], ...] }.
 */
export async function POST(request: Request) {
  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return errorJson("Cuerpo JSON inválido.", 400);
  }

  const puntos = (cuerpo as { puntos?: unknown } | null)?.puntos;
  if (!Array.isArray(puntos) || puntos.length < 2 || puntos.length > 100) {
    return errorJson("Se requieren entre 2 y 100 puntos.", 400);
  }

  const validos: [number, number][] = [];
  for (const punto of puntos) {
    if (
      !Array.isArray(punto) ||
      punto.length !== 2 ||
      !Number.isFinite(punto[0]) ||
      !Number.isFinite(punto[1]) ||
      Math.abs(punto[0]) > 180 ||
      Math.abs(punto[1]) > 85
    ) {
      return errorJson("Coordenadas inválidas.", 400);
    }
    validos.push([punto[0], punto[1]]);
  }

  const perfil = calcularPerfil(validos);
  if (!perfil) {
    return errorJson(
      "La línea no cruza el área del DEM. Dibújala sobre las ortofotos.",
      422,
    );
  }

  return Response.json(perfil, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
