"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapaLibre, StyleSpecification } from "maplibre-gl";
import { CAPAS, CENTRO, type Anio } from "@/lib/capas";
import { DEM_BOUNDS } from "@/lib/dem";

type Props = {
  anio: Anio;
  exageracion: number;
  sombreado: boolean;
  reinicio: number;
};

const TESELAS_SATELITE =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const LIMITES: [[number, number], [number, number]] = [
  [-79.23, -4.075],
  [-79.148, -3.995],
];

function boundsFuente(
  bounds: [[number, number], [number, number]],
): [number, number, number, number] {
  return [bounds[0][1], bounds[0][0], bounds[1][1], bounds[1][0]];
}

function crearEstilo(
  origen: string,
  anioInicial: Anio,
  sombreadoInicial: boolean,
): StyleSpecification {
  return {
    version: 8,
    sky: {
      "sky-color": "#7fb1df",
      "horizon-color": "#e2e8f0",
      "fog-color": "#e2e8f0",
      "fog-ground-blend": 0.9,
      "horizon-fog-blend": 0.75,
      "sky-horizon-blend": 0.55,
      "atmosphere-blend": 0.85,
    },
    sources: {
      satelite: {
        type: "raster",
        tiles: [TESELAS_SATELITE],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Esri, Maxar, Earthstar Geographics",
      },
      dem: {
        type: "raster-dem",
        tiles: [`${origen}/api/dem/terrarium/{z}/{x}/{y}`],
        tileSize: 256,
        encoding: "terrarium",
        minzoom: 12,
        maxzoom: 17,
      },
      // Sombreado precalculado en el servidor a partir del DEM (RGBA con alfa).
      sombra: {
        type: "raster",
        tiles: [`${origen}/api/dem/sombra/{z}/{x}/{y}`],
        tileSize: 256,
        minzoom: 12,
        maxzoom: 18,
        bounds: boundsFuente(DEM_BOUNDS),
      },
      orto2024: {
        type: "raster",
        tiles: [`${origen}/api/orto/2024/{z}/{x}/{y}`],
        tileSize: 256,
        minzoom: 13,
        maxzoom: 21,
        bounds: boundsFuente(CAPAS["2024"].bounds),
      },
      orto2025: {
        type: "raster",
        tiles: [`${origen}/api/orto/2025/{z}/{x}/{y}`],
        tileSize: 256,
        minzoom: 13,
        maxzoom: 21,
        bounds: boundsFuente(CAPAS["2025"].bounds),
      },
    },
    layers: [
      {
        id: "fondo",
        type: "background",
        paint: { "background-color": "#dbe4ec" },
      },
      {
        id: "satelite",
        type: "raster",
        source: "satelite",
        paint: { "raster-fade-duration": 0 },
      },
      {
        id: "orto-2024",
        type: "raster",
        source: "orto2024",
        layout: {
          visibility: anioInicial === "2024" ? "visible" : "none",
        },
        paint: { "raster-fade-duration": 0 },
      },
      {
        id: "orto-2025",
        type: "raster",
        source: "orto2025",
        layout: {
          visibility: anioInicial === "2025" ? "visible" : "none",
        },
        paint: { "raster-fade-duration": 0 },
      },
      {
        id: "sombreado",
        type: "raster",
        source: "sombra",
        layout: {
          visibility: sombreadoInicial ? "visible" : "none",
        },
        paint: {
          "raster-opacity": 1,
          "raster-fade-duration": 0,
          "raster-resampling": "linear",
        },
      },
    ],
  };
}

export default function Mapa3D({
  anio,
  exageracion,
  sombreado,
  reinicio,
}: Props) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<MapaLibre | null>(null);
  const propsRef = useRef({ exageracion, anio, sombreado });
  const [listo, setListo] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    propsRef.current = { anio, exageracion, sombreado };
  }, [anio, exageracion, sombreado]);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        if (cancelado || !contenedorRef.current || mapaRef.current) return;

        // El worker se sirve desde public/ (ver scripts/copiar-worker-maplibre.mjs):
        // el chunk empaquetado por Next no conserva el nombre relativo original.
        maplibre.setWorkerUrl(
          new URL("/maplibre-gl-worker.mjs", window.location.href).href,
        );

        const actual = propsRef.current;
        const map = new maplibre.Map({
          container: contenedorRef.current,
          style: crearEstilo(
            window.location.origin,
            actual.anio,
            actual.sombreado,
          ),
          bounds: boundsFuente(DEM_BOUNDS),
          fitBoundsOptions: { padding: 40, pitch: 62, bearing: -20 },
          center: [CENTRO[1], CENTRO[0]],
          minZoom: 13,
          maxZoom: 21,
          maxPitch: 85,
          maxBounds: LIMITES,
          attributionControl: false,
          canvasContextAttributes: { antialias: true },
        });
        mapaRef.current = map;

        map.addControl(
          new maplibre.NavigationControl({ visualizePitch: true }),
          "top-right",
        );
        map.addControl(
          new maplibre.ScaleControl({ unit: "metric", maxWidth: 100 }),
          "bottom-left",
        );
        map.addControl(
          new maplibre.AttributionControl({
            compact: true,
            customAttribution:
              'Ortofotos y DEM: <a href="https://ellipsis-drive.com" target="_blank" rel="noopener noreferrer">Ellipsis Drive</a>',
          }),
          "bottom-right",
        );

        map.on("load", () => {
          if (cancelado) return;
          const ultimo = propsRef.current;
          map.setTerrain({
            source: "dem",
            exaggeration: ultimo.exageracion,
          });
          map.setLayoutProperty(
            "orto-2024",
            "visibility",
            ultimo.anio === "2024" ? "visible" : "none",
          );
          map.setLayoutProperty(
            "orto-2025",
            "visibility",
            ultimo.anio === "2025" ? "visible" : "none",
          );
          map.setLayoutProperty(
            "sombreado",
            "visibility",
            ultimo.sombreado ? "visible" : "none",
          );
          setListo(true);
        });
        map.once("idle", () => {
          if (!cancelado) setCargando(false);
        });
      } catch {
        if (!cancelado) {
          setError(
            "No se pudo iniciar la vista 3D. Verifica que el navegador tenga WebGL disponible.",
          );
          setCargando(false);
        }
      }
    })();

    return () => {
      cancelado = true;
      mapaRef.current?.remove();
      mapaRef.current = null;
      setListo(false);
    };
  }, []);

  // Oculta el aviso de carga aunque alguna tesela tarde o falle.
  useEffect(() => {
    if (!listo) return;
    const temporizador = window.setTimeout(() => setCargando(false), 6000);
    return () => window.clearTimeout(temporizador);
  }, [listo]);

  useEffect(() => {
    const map = mapaRef.current;
    if (!listo || !map) return;
    map.setLayoutProperty(
      "orto-2024",
      "visibility",
      anio === "2024" ? "visible" : "none",
    );
    map.setLayoutProperty(
      "orto-2025",
      "visibility",
      anio === "2025" ? "visible" : "none",
    );
  }, [anio, listo]);

  useEffect(() => {
    const map = mapaRef.current;
    if (!listo || !map) return;
    map.setTerrain({ source: "dem", exaggeration: exageracion });
  }, [exageracion, listo]);

  useEffect(() => {
    const map = mapaRef.current;
    if (!listo || !map) return;
    map.setLayoutProperty(
      "sombreado",
      "visibility",
      sombreado ? "visible" : "none",
    );
  }, [sombreado, listo]);

  useEffect(() => {
    const map = mapaRef.current;
    if (!listo || !map || reinicio === 0) return;
    map.fitBounds(boundsFuente(DEM_BOUNDS), {
      padding: 40,
      pitch: 62,
      bearing: -20,
      duration: 800,
    });
  }, [reinicio, listo]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eef1f5]">
      {/* MapLibre aplica .maplibregl-map { position: relative } y, al estar
          fuera de capas, pisa a las utilidades de Tailwind; damos tamaño
          explícito con clases de alto/ancho al 100 %. */}
      <div ref={contenedorRef} className="h-full w-full" />

      <span className="pointer-events-none absolute left-3 top-3 z-[600] flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white shadow-sm backdrop-blur-sm">
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3 3.5 8v8L12 21l8.5-5V8L12 3Z" />
          <path d="M3.5 8 12 13l8.5-5M12 13v8" />
        </svg>
        Relieve 3D · {anio}
      </span>

      {error ? (
        <div className="absolute inset-0 z-[650] grid place-items-center bg-slate-100 p-6 text-center text-sm text-slate-600">
          {error}
        </div>
      ) : (
        cargando && (
          <div className="pointer-events-none absolute inset-0 z-[640] grid place-items-center bg-slate-100/85">
            <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-slate-600 shadow-lg">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-orange-600 border-t-transparent" />
              Cargando relieve 3D…
            </div>
          </div>
        )
      )}
    </div>
  );
}
