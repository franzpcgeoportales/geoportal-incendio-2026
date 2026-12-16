/**
 * Capa de poblados cercanos a las ortofotos del incendio.
 * Los puntos viven en Supabase/PostGIS (public.incendio_poblados) y se sirven
 * al navegador desde /api/poblados.
 */

export const RADIO_POBLADOS_KM = 1;

/** Colores del SLD original, según exactitud de la elevación (ela_desc). */
export const COLOR_POBLADO = {
  EXACTA: "#aed86e",
  APROXIMADA: "#3ea2e9",
} as const;

export function colorPoblado(elaDesc: string | null | undefined): string {
  return elaDesc === "EXACTA"
    ? COLOR_POBLADO.EXACTA
    : COLOR_POBLADO.APROXIMADA;
}

export type PropiedadesPoblado = {
  id: number;
  descripcion: string | null;
  acc_desc: string | null;
  ela_desc: string | null;
  zvh: number | null;
  distancia_m: number | null;
};

export type PobladoFeature = {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: PropiedadesPoblado;
};

export type ColeccionPoblados = {
  type: "FeatureCollection";
  features: PobladoFeature[];
};
