/** Utilidades para teselas XYZ en EPSG:3857 (Web Mercator). */

export const MUNDO_3857 = 20037508.342789244;

/** Límites [minx, miny, maxx, maxy] en EPSG:3857 de la tesela XYZ (z, x, y). */
export function limitesTesela3857(
  z: number,
  x: number,
  y: number,
): [number, number, number, number] {
  const span = (2 * MUNDO_3857) / 2 ** z;
  const minX = -MUNDO_3857 + x * span;
  const maxY = MUNDO_3857 - y * span;
  return [minX, maxY - span, minX + span, maxY];
}

export function lonLatA3857(lon: number, lat: number): [number, number] {
  const x = 6378137 * (lon * Math.PI / 180);
  const y =
    6378137 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return [x, y];
}
