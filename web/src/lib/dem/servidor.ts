import "server-only";
import { gunzipSync } from "node:zlib";
import { DEM_GRID } from "@/lib/dem/datos";
import type { PerfilElevacion, PuntoPerfil } from "@/lib/dem";
import { lonLatA3857 } from "@/lib/teselas";

const [X_MIN, Y_MIN, X_MAX, Y_MAX] = DEM_GRID.bounds3857;
const ANCHO = DEM_GRID.ancho;
const ALTO = DEM_GRID.alto;
const RES = DEM_GRID.resolucion3857;

let cuadricula: Float32Array | null = null;

/** Decodifica (una sola vez por proceso) la cuadrícula del DEM empaquetada. */
function obtenerCuadricula(): Float32Array {
  if (cuadricula) return cuadricula;
  const bytes = gunzipSync(Buffer.from(DEM_GRID.datosBase64, "base64"));
  const valores = new Uint16Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 2,
  );
  const datos = new Float32Array(valores.length);
  for (let i = 0; i < valores.length; i++) {
    datos[i] = DEM_GRID.elevacionBase + valores[i] / DEM_GRID.factor;
  }
  cuadricula = datos;
  return datos;
}

/**
 * Elevación interpolada bilinealmente en EPSG:3857.
 * Devuelve null fuera de la extensión del DEM salvo que `extrapolar` sea true
 * (en ese caso repite el valor del borde, útil para teselas del relieve).
 */
export function elevacionEnDem(
  x: number,
  y: number,
  extrapolar = false,
): number | null {
  if (!extrapolar) {
    if (x < X_MIN || x > X_MAX || y < Y_MIN || y > Y_MAX) return null;
  }
  const col = (x - X_MIN) / RES - 0.5;
  const fila = (Y_MAX - y) / RES - 0.5;
  const c = Math.min(ANCHO - 1, Math.max(0, col));
  const r = Math.min(ALTO - 1, Math.max(0, fila));
  const c0 = Math.floor(c);
  const r0 = Math.floor(r);
  const c1 = Math.min(c0 + 1, ANCHO - 1);
  const r1 = Math.min(r0 + 1, ALTO - 1);
  const fc = c - c0;
  const fr = r - r0;
  const datos = obtenerCuadricula();
  const v00 = datos[r0 * ANCHO + c0];
  const v01 = datos[r0 * ANCHO + c1];
  const v10 = datos[r1 * ANCHO + c0];
  const v11 = datos[r1 * ANCHO + c1];
  const arriba = v00 * (1 - fc) + v01 * fc;
  const abajo = v10 * (1 - fc) + v11 * fc;
  return arriba * (1 - fr) + abajo * fr;
}

export const DEM_EXTENT_3857 = [X_MIN, Y_MIN, X_MAX, Y_MAX] as const;
export const DEM_RESOLUCION = RES;

function distanciaHaversine(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number,
): number {
  const radio = 6371008.8;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) *
      Math.cos(lat2 * rad) *
      Math.sin(dLon / 2) ** 2;
  return 2 * radio * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Calcula el perfil de elevación de una polilínea [lon, lat]...
 * Muestrea cada ~5 m sobre la cuadrícula del DEM. Devuelve null si la línea
 * no tiene al menos dos muestras dentro de la cobertura del DEM.
 */
export function calcularPerfil(
  puntos: [number, number][],
): PerfilElevacion | null {
  const muestras: PuntoPerfil[] = [];
  let acumulado = 0;

  for (let i = 0; i < puntos.length - 1; i++) {
    const [lon1, lat1] = puntos[i];
    const [lon2, lat2] = puntos[i + 1];
    const largo = distanciaHaversine(lon1, lat1, lon2, lat2);
    const pasos = Math.max(1, Math.ceil(largo / 5));
    const inicio = i === 0 ? 0 : 1;
    for (let k = inicio; k <= pasos; k++) {
      const t = k / pasos;
      const lon = lon1 + (lon2 - lon1) * t;
      const lat = lat1 + (lat2 - lat1) * t;
      const [x, y] = lonLatA3857(lon, lat);
      const elevacion = elevacionEnDem(x, y, false);
      if (elevacion === null) continue;
      muestras.push({
        distancia: Math.round((acumulado + largo * t) * 10) / 10,
        elevacion: Math.round(elevacion * 10) / 10,
        lon,
        lat,
      });
    }
    acumulado += largo;
  }

  if (muestras.length < 2) return null;

  let elevacionMin = Infinity;
  let elevacionMax = -Infinity;
  let ascenso = 0;
  let descenso = 0;
  for (let i = 0; i < muestras.length; i++) {
    const e = muestras[i].elevacion;
    elevacionMin = Math.min(elevacionMin, e);
    elevacionMax = Math.max(elevacionMax, e);
    if (i > 0) {
      const diff = e - muestras[i - 1].elevacion;
      if (diff > 0) ascenso += diff;
      else descenso += -diff;
    }
  }

  return {
    puntos: muestras,
    distanciaTotal: Math.round(acumulado * 10) / 10,
    elevacionMin: Math.round(elevacionMin * 10) / 10,
    elevacionMax: Math.round(elevacionMax * 10) / 10,
    ascenso: Math.round(ascenso * 10) / 10,
    descenso: Math.round(descenso * 10) / 10,
  };
}
