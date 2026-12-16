/**
 * Configuración de las dos capas WMS del geoportal de incendio.
 * Solo se usa en el servidor (ruta /api/wms); el navegador pide la capa
 * por su año ("2024" o "2025") y nunca ve el nombre interno ni un token.
 */

export type Anio = "2024" | "2025";

export type CapaIncendio = {
  clave: Anio;
  /** Nombre exacto de la capa en el servicio WMS de Ellipsis Drive. */
  capa: string;
  /** Extensión en EPSG:4326: [suroeste, noreste]. */
  bounds: [[number, number], [number, number]];
  /** Extensión de la capa en EPSG:3857: [minx, miny, maxx, maxy]. */
  extent3857: [number, number, number, number];
};

export const WMS_ORIGEN =
  "https://api.ellipsis-drive.com/v3/ogc/wms/af3698a9-2ef8-4dd4-852b-80b3ee1741c9";

export const CAPAS: Record<Anio, CapaIncendio> = {
  "2024": {
    clave: "2024",
    capa: "fd3e93d1-8d2e-45a2-af5c-561221303130_0dd3a543-efd5-44b2-95e3-6ba232a2d300",
    bounds: [
      [-4.0375123, -79.1922],
      [-4.0310173, -79.18569],
    ],
    extent3857: [-8815635.37879908, -449826.2529157522, -8814910.688914014, -449101.4368408895],
  },
  "2025": {
    clave: "2025",
    capa: "8ea91e49-c089-4e06-b9bb-5bb861730cfd_0dd3a543-efd5-44b2-95e3-6ba232a2d300",
    bounds: [
      [-4.037432, -79.19201],
      [-4.031352, -79.18592],
    ],
    extent3857: [-8815614.228095828, -449817.29172088526, -8814936.292396897, -449138.78788333444],
  },
};

export const ANIOS: Anio[] = ["2024", "2025"];

/** Unión de ambas extensiones: encuadre inicial del mapa. */
export const BOUNDS_UNION: [[number, number], [number, number]] = [
  [-4.0375123, -79.1922],
  [-4.0310173, -79.18569],
];

/** Centro aproximado de la zona (Loja, Ecuador). */
export const CENTRO: [number, number] = [-4.03427, -79.18895];
