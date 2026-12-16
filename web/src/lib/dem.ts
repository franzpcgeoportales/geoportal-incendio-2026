/**
 * Tipos y datos públicos del DEM de 3 m de Ellipsis Drive usado para el
 * perfil de elevación y la vista 3D del geoportal.
 */

export type PuntoPerfil = {
  /** Distancia recorrida desde el inicio de la línea, en metros. */
  distancia: number;
  /** Elevación del terreno, en metros. */
  elevacion: number;
  lon: number;
  lat: number;
};

export type PerfilElevacion = {
  puntos: PuntoPerfil[];
  distanciaTotal: number;
  elevacionMin: number;
  elevacionMax: number;
  ascenso: number;
  descenso: number;
};

/** Extensión del DEM en EPSG:4326: [[latSW, lonSW], [latNE, lonNE]]. */
export const DEM_BOUNDS: [[number, number], [number, number]] = [
  [-4.03767, -79.19224],
  [-4.03099, -79.18581],
];

export const DEM_INFO = {
  resolucionM: 3,
  anchoM: 717,
  altoM: 745,
  elevacionMin: 2240.5,
  elevacionMax: 2495.8,
} as const;

const FORMATO_ENTERO = new Intl.NumberFormat("es-EC", {
  maximumFractionDigits: 0,
});

const FORMATO_UN_DECIMAL = new Intl.NumberFormat("es-EC", {
  maximumFractionDigits: 1,
});

export function formatearMetros(valor: number, decimales = 0): string {
  if (!Number.isFinite(valor)) return "Sin dato";
  if (Math.abs(valor) >= 1000) {
    const km = new Intl.NumberFormat("es-EC", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${km.format(valor / 1000)} km`;
  }
  return `${decimales > 0 ? FORMATO_UN_DECIMAL.format(valor) : FORMATO_ENTERO.format(valor)} m`;
}

export function formatearElevacion(valor: number, decimales = 0): string {
  if (!Number.isFinite(valor)) return "Sin dato";
  return `${decimales > 0 ? FORMATO_UN_DECIMAL.format(valor) : FORMATO_ENTERO.format(valor)} m`;
}
