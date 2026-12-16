"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { BOUNDS_UNION, CENTRO, type Anio } from "@/lib/capas";

export type ModoMapa = "comparar" | Anio;
export type MapaBase = "claro" | "satelite";

type Props = {
  modo: ModoMapa;
  base: MapaBase;
  porcentaje: number;
  reinicio: number;
  onPorcentaje: (valor: number) => void;
};

const TESELAS: Record<MapaBase, string> = {
  claro:
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
  satelite:
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
};

const ATRIBUCION: Record<MapaBase, string> = {
  claro:
    'Teselas &copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
  satelite:
    'Teselas &copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
};

const MAX_NATIVO: Record<MapaBase, number> = {
  claro: 16,
  satelite: 19,
};

const LIMITES = [
  [-4.075, -79.23],
  [-3.995, -79.148],
] as [[number, number], [number, number]];

const OPCIONES_WMS = {
  styles: "",
  format: "image/png",
  transparent: true,
  version: "1.3.0",
  maxZoom: 21,
  tileSize: 256,
  keepBuffer: 2,
};

type Mapas = {
  L: typeof Leaflet;
  a: Leaflet.Map;
  b: Leaflet.Map;
  baseA: Leaflet.TileLayer | null;
  baseB: Leaflet.TileLayer | null;
  capasA: Partial<Record<Anio, Leaflet.TileLayer.WMS>>;
  capaB: Leaflet.TileLayer.WMS | null;
};

export default function MapaIncendio({
  modo,
  base,
  porcentaje,
  reinicio,
  onPorcentaje,
}: Props) {
  const contA = useRef<HTMLDivElement | null>(null);
  const contB = useRef<HTMLDivElement | null>(null);
  const area = useRef<HTMLDivElement | null>(null);
  const mapas = useRef<Mapas | null>(null);
  const arrastrando = useRef(false);
  const [listo, setListo] = useState(false);

  // Crea los dos mapas Leaflet: A es el interactivo y B la capa 2025 que se
  // recorta con la cortina. Se importa Leaflet dentro del efecto porque
  // necesita el navegador.
  useEffect(() => {
    let cancelado = false;
    (async () => {
      const cargado = await import("leaflet");
      const mod = (
        (cargado as unknown as { default?: typeof cargado }).default ??
        cargado
      ) as typeof Leaflet;
      if (cancelado || !contA.current || !contB.current || mapas.current) return;

      const comunes: Leaflet.MapOptions = {
        zoomControl: false,
        minZoom: 13,
        maxZoom: 21,
        zoomSnap: 0.25,
        maxBounds: LIMITES,
        maxBoundsViscosity: 0.8,
      };

      const a = mod
        .map(contA.current, {
          ...comunes,
          attributionControl: true,
        })
        .setView(CENTRO, 17);
      a.attributionControl.setPrefix(false);
      a.attributionControl.addAttribution(
        'Ortofotos &copy; <a href="https://ellipsis-drive.com" target="_blank" rel="noopener noreferrer">Ellipsis Drive</a>',
      );
      mod.control.zoom({ position: "bottomright" }).addTo(a);
      mod.control.scale({ position: "bottomleft", imperial: false }).addTo(a);

      const b = mod
        .map(contB.current, {
          ...comunes,
          attributionControl: false,
          zoomAnimation: false,
          fadeAnimation: false,
          markerZoomAnimation: false,
          dragging: false,
          touchZoom: false,
          scrollWheelZoom: false,
          doubleClickZoom: false,
          boxZoom: false,
          keyboard: false,
        })
        .setView(CENTRO, 17);

      const limites = mod.latLngBounds(BOUNDS_UNION);
      a.fitBounds(limites, { padding: [20, 20], animate: false });
      b.fitBounds(limites, { padding: [20, 20], animate: false });

      mapas.current = {
        L: mod,
        a,
        b,
        baseA: null,
        baseB: null,
        capasA: {},
        capaB: null,
      };

      const sincronizar = () => {
        const r = mapas.current;
        if (!r) return;
        r.b.setView(r.a.getCenter(), r.a.getZoom(), { animate: false });
      };
      a.on("move zoom resize", sincronizar);

      setListo(true);
    })();

    return () => {
      cancelado = true;
      const r = mapas.current;
      if (r) {
        r.a.remove();
        r.b.remove();
      }
      mapas.current = null;
      setListo(false);
    };
  }, []);

  // Mapa base Claro / Satélite (teselas Esri, sin clave).
  useEffect(() => {
    const r = mapas.current;
    if (!listo || !r) return;
    const { L, a, b } = r;
    if (r.baseA) a.removeLayer(r.baseA);
    if (r.baseB) b.removeLayer(r.baseB);
    r.baseA = L.tileLayer(TESELAS[base], {
      attribution: ATRIBUCION[base],
      maxZoom: 21,
      maxNativeZoom: MAX_NATIVO[base],
    }).addTo(a);
    r.baseB = L.tileLayer(TESELAS[base], {
      maxZoom: 21,
      maxNativeZoom: MAX_NATIVO[base],
    }).addTo(b);
  }, [base, listo]);

  // Capas WMS según el modo: comparar (A=2024, B=2025), 2024 o 2025.
  useEffect(() => {
    const r = mapas.current;
    if (!listo || !r) return;
    const { L, a, b } = r;

    if (!r.capasA["2024"]) {
      r.capasA["2024"] = L.tileLayer.wms("/api/wms", {
        ...OPCIONES_WMS,
        layers: "2024",
      });
    }
    if (!r.capasA["2025"]) {
      r.capasA["2025"] = L.tileLayer.wms("/api/wms", {
        ...OPCIONES_WMS,
        layers: "2025",
      });
    }
    if (!r.capaB) {
      r.capaB = L.tileLayer.wms("/api/wms", {
        ...OPCIONES_WMS,
        layers: "2025",
      });
    }

    for (const capa of Object.values(r.capasA)) {
      if (capa && a.hasLayer(capa)) a.removeLayer(capa);
    }
    if (r.capaB && b.hasLayer(r.capaB)) b.removeLayer(r.capaB);

    if (modo === "comparar") {
      r.capasA["2024"]?.addTo(a);
      r.capaB?.addTo(b);
      requestAnimationFrame(() => {
        const actual = mapas.current;
        if (!actual) return;
        actual.b.invalidateSize();
        actual.b.setView(actual.a.getCenter(), actual.a.getZoom(), {
          animate: false,
        });
      });
    } else {
      r.capasA[modo]?.addTo(a);
    }
  }, [modo, listo]);

  // Restablecer encuadre inicial.
  useEffect(() => {
    const r = mapas.current;
    if (!listo || !r || reinicio === 0) return;
    const limites = r.L.latLngBounds(BOUNDS_UNION);
    r.a.fitBounds(limites, { padding: [20, 20], animate: false });
    r.b.fitBounds(limites, { padding: [20, 20], animate: false });
  }, [reinicio, listo]);

  const moverCortina = (clientX: number) => {
    const el = area.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    const limitado = Math.min(100, Math.max(0, pct));
    onPorcentaje(Math.round(limitado * 10) / 10);
  };

  const comparando = modo === "comparar";

  return (
    <div
      ref={area}
      className="relative h-full w-full overflow-hidden bg-[#eef1f5]"
    >
      <div ref={contA} className="absolute inset-0" />
      <div
        className="absolute inset-0"
        style={{
          zIndex: 500,
          clipPath: comparando ? `inset(0 0 0 ${porcentaje}%)` : undefined,
          visibility: comparando ? "visible" : "hidden",
          pointerEvents: "none",
        }}
      >
        <div
          ref={contB}
          className="absolute inset-0"
          style={{ pointerEvents: "none" }}
        />
      </div>

      {comparando && (
        <>
          <span className="pointer-events-none absolute left-3 top-3 z-[600] rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white shadow-sm backdrop-blur-sm">
            2024
          </span>
          <span className="pointer-events-none absolute right-3 top-3 z-[600] rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white shadow-sm backdrop-blur-sm">
            2025
          </span>

          <div
            role="slider"
            aria-label="Cortina de comparación entre las ortofotos 2024 y 2025"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(porcentaje)}
            tabIndex={0}
            className="absolute inset-y-0 z-[650] w-9 -translate-x-1/2 cursor-ew-resize touch-none select-none outline-none focus-visible:bg-orange-500/10"
            style={{ left: `${porcentaje}%` }}
            onPointerDown={(e) => {
              arrastrando.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              moverCortina(e.clientX);
              e.preventDefault();
            }}
            onPointerMove={(e) => {
              if (arrastrando.current) moverCortina(e.clientX);
            }}
            onPointerUp={(e) => {
              arrastrando.current = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={() => {
              arrastrando.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                onPorcentaje(Math.max(0, Math.round(porcentaje) - 5));
              } else if (e.key === "ArrowRight") {
                onPorcentaje(Math.min(100, Math.round(porcentaje) + 5));
              }
            }}
          >
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(15,23,42,0.25)]" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-orange-600 text-white shadow-lg">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 6 4 12l5 6M15 6l5 6-5 6" />
              </svg>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
