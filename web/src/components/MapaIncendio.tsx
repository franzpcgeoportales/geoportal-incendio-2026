"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import PerfilElevacion from "@/components/PerfilElevacion";
import { BOUNDS_UNION, CENTRO, type Anio } from "@/lib/capas";
import type { PerfilElevacion as DatosPerfil } from "@/lib/dem";
import {
  colorPoblado,
  type ColeccionPoblados,
  type PropiedadesPoblado,
} from "@/lib/poblados";

export type ModoMapa = "comparar" | Anio;
export type MapaBase = "claro" | "satelite";

type Props = {
  modo: ModoMapa;
  base: MapaBase;
  porcentaje: number;
  reinicio: number;
  poblados: ColeccionPoblados | null;
  verPoblados: boolean;
  onPorcentaje: (valor: number) => void;
  perfilActivo: boolean;
  perfil: DatosPerfil | null;
  cargandoPerfil: boolean;
  errorPerfil: string | null;
  senalLimpiarPerfil: number;
  onCalcularPerfil: (puntos: [number, number][]) => void;
  onCancelarPerfil: () => void;
  onCerrarPerfil: () => void;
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
  pobladosA: Leaflet.LayerGroup;
  pobladosB: Leaflet.LayerGroup;
  perfilA: Leaflet.LayerGroup;
  perfilB: Leaflet.LayerGroup;
};

const FORMATO_NUMERO = new Intl.NumberFormat("es-EC", {
  maximumFractionDigits: 0,
});

function formatearNumero(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor)) return "Sin dato";
  return FORMATO_NUMERO.format(valor);
}

function distanciaTexto(distancia: number | null): string {
  if (distancia === null || !Number.isFinite(distancia)) return "Sin dato";
  if (distancia <= 0.5) return "Dentro del área de las ortofotos";
  return `≈ ${formatearNumero(distancia)} m`;
}

/**
 * El popup del poblado se dibuja como HTML propio por encima de la cortina:
 * el popup nativo de Leaflet quedaría debajo del mapa B (z-index 500) y se
 * vería cortado al comparar.
 */
type PopupPoblado = {
  propiedades: PropiedadesPoblado;
  lat: number;
  lon: number;
  x: number;
  y: number;
};

export default function MapaIncendio({
  modo,
  base,
  porcentaje,
  reinicio,
  poblados,
  verPoblados,
  onPorcentaje,
  perfilActivo,
  perfil,
  cargandoPerfil,
  errorPerfil,
  senalLimpiarPerfil,
  onCalcularPerfil,
  onCancelarPerfil,
  onCerrarPerfil,
}: Props) {
  const contA = useRef<HTMLDivElement | null>(null);
  const contB = useRef<HTMLDivElement | null>(null);
  const area = useRef<HTMLDivElement | null>(null);
  const mapas = useRef<Mapas | null>(null);
  const arrastrando = useRef(false);
  const [listo, setListo] = useState(false);
  const [popup, setPopup] = useState<PopupPoblado | null>(null);
  const [puntosPerfil, setPuntosPerfil] = useState<[number, number][]>([]);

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
        pobladosA: mod.layerGroup().addTo(a),
        pobladosB: mod.layerGroup().addTo(b),
        perfilA: mod.layerGroup().addTo(a),
        perfilB: mod.layerGroup().addTo(b),
      };

      const sincronizar = () => {
        const r = mapas.current;
        if (!r) return;
        r.b.setView(r.a.getCenter(), r.a.getZoom(), { animate: false });
        setPopup((previo) => {
          if (!previo) return previo;
          const punto = r.a.latLngToContainerPoint([previo.lat, previo.lon]);
          if (
            Math.abs(punto.x - previo.x) < 0.5 &&
            Math.abs(punto.y - previo.y) < 0.5
          ) {
            return previo;
          }
          return { ...previo, x: punto.x, y: punto.y };
        });
      };
      a.on("move zoom resize", sincronizar);
      a.on("click", () => setPopup(null));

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

  // Poblados cercanos (Supabase/PostGIS): se dibujan en ambos mapas para que
  // se vean a izquierda y derecha de la cortina. Solo el mapa A es interactivo.
  useEffect(() => {
    const r = mapas.current;
    if (!listo || !r) return;
    const { L } = r;
    setPopup(null);
    r.pobladosA.clearLayers();
    r.pobladosB.clearLayers();
    if (!verPoblados || !poblados) return;

    for (const feature of poblados.features) {
      const [lon, lat] = feature.geometry.coordinates;
      const propiedades = feature.properties;
      const estilo = {
        radius: 6,
        color: "#232323",
        weight: 0.8,
        fillColor: colorPoblado(propiedades.ela_desc),
        fillOpacity: 0.95,
      };

      const marcadorA = L.circleMarker([lat, lon], {
        ...estilo,
        bubblingMouseEvents: false,
      });
      marcadorA.on("click", (evento) => {
        const e = evento as Leaflet.LeafletMouseEvent;
        setPopup({
          propiedades,
          lat,
          lon,
          x: e.containerPoint.x,
          y: e.containerPoint.y,
        });
      });
      marcadorA.addTo(r.pobladosA);

      const marcadorB = L.circleMarker([lat, lon], {
        ...estilo,
        interactive: false,
      });
      marcadorB.addTo(r.pobladosB);
    }
  }, [listo, verPoblados, poblados]);

  // Perfil de elevación: limpia la línea cuando el panel lo pide.
  const [senalAnterior, setSenalAnterior] = useState(senalLimpiarPerfil);
  if (senalLimpiarPerfil !== senalAnterior) {
    setSenalAnterior(senalLimpiarPerfil);
    setPuntosPerfil([]);
  }

  // Dibuja la línea y sus vértices en ambos mapas para que se vean a los dos
  // lados de la cortina. Solo el mapa A recibe clics.
  useEffect(() => {
    const r = mapas.current;
    if (!listo || !r) return;
    const { L } = r;
    r.perfilA.clearLayers();
    r.perfilB.clearLayers();
    if (puntosPerfil.length === 0) return;

    if (puntosPerfil.length >= 2) {
      for (const grupo of [r.perfilA, r.perfilB]) {
        L.polyline(puntosPerfil, {
          color: "#ffffff",
          weight: 6,
          opacity: 0.85,
          interactive: false,
        }).addTo(grupo);
        L.polyline(puntosPerfil, {
          color: "#ea580c",
          weight: 3,
          opacity: 1,
          interactive: false,
        }).addTo(grupo);
      }
    }

    puntosPerfil.forEach(([lat, lon], indice) => {
      const estilo = {
        radius: indice === 0 ? 5 : 4,
        color: "#ea580c",
        weight: 2,
        fillColor: indice === 0 ? "#16a34a" : "#ffffff",
        fillOpacity: 1,
        interactive: false,
      };
      L.circleMarker([lat, lon], estilo).addTo(r.perfilA);
      L.circleMarker([lat, lon], estilo).addTo(r.perfilB);
    });
  }, [listo, puntosPerfil]);

  // Mientras la herramienta está activa, cada clic agrega un vértice.
  useEffect(() => {
    const r = mapas.current;
    if (!listo || !r || !perfilActivo) return;
    const { a } = r;
    const alHacerClic = (evento: Leaflet.LeafletMouseEvent) => {
      setPopup(null);
      setPuntosPerfil((previos) => [
        ...previos,
        [evento.latlng.lat, evento.latlng.lng],
      ]);
    };
    a.on("click", alHacerClic);
    a.doubleClickZoom.disable();
    return () => {
      a.off("click", alHacerClic);
      a.doubleClickZoom.enable();
    };
  }, [listo, perfilActivo]);

  // Enter calcula el perfil y Escape cancela el dibujo.
  useEffect(() => {
    if (!perfilActivo) return;
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        onCancelarPerfil();
      } else if (
        evento.key === "Enter" &&
        !cargandoPerfil &&
        puntosPerfil.length >= 2
      ) {
        onCalcularPerfil(
          puntosPerfil.map(([lat, lon]) => [lon, lat]),
        );
      }
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [
    perfilActivo,
    cargandoPerfil,
    puntosPerfil,
    onCalcularPerfil,
    onCancelarPerfil,
  ]);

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
      className={`relative h-full w-full overflow-hidden bg-[#eef1f5] ${
        perfilActivo ? "modo-dibujo" : ""
      }`}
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

      {popup && verPoblados && (
        <div
          role="dialog"
          aria-label="Datos del poblado"
          className="absolute z-[660] w-60 -translate-x-1/2 -translate-y-full pb-2"
          style={{ left: popup.x, top: popup.y }}
        >
          <div className="relative rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-xl">
            <button
              type="button"
              onClick={() => setPopup(null)}
              aria-label="Cerrar datos del poblado"
              className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
            <p className="pr-6 text-[13px] font-semibold text-slate-900">
              Poblado
            </p>
            <dl className="mt-1.5 space-y-1">
              {(
                [
                  [
                    "Elevación",
                    popup.propiedades.zvh === null
                      ? "Sin dato"
                      : `${formatearNumero(popup.propiedades.zvh)} m`,
                  ],
                  ["Exactitud elevación", popup.propiedades.ela_desc ?? "Sin dato"],
                  ["Exactitud ubicación", popup.propiedades.acc_desc ?? "Sin dato"],
                  ["A las ortofotos", distanciaTexto(popup.propiedades.distancia_m)],
                ] as [string, string][]
              ).map(([etiqueta, valor]) => (
                <div
                  key={etiqueta}
                  className="flex items-baseline justify-between gap-3"
                >
                  <dt className="text-slate-500">{etiqueta}</dt>
                  <dd className="text-right font-medium text-slate-800">
                    {valor}
                  </dd>
                </div>
              ))}
            </dl>
            {popup.propiedades.descripcion && (
              <p className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] leading-snug text-slate-400">
                {popup.propiedades.descripcion}
              </p>
            )}
            <div className="pointer-events-none absolute left-1/2 top-full h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b border-r border-slate-200 bg-white" />
          </div>
        </div>
      )}

      {perfilActivo && (
        <div className="absolute bottom-3 left-1/2 z-[670] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-xl backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 basis-44 text-[11px] leading-snug text-slate-600">
              <span className="font-semibold text-slate-900">
                Perfil de elevación:
              </span>{" "}
              haz clic en el mapa para agregar vértices
              {puntosPerfil.length > 0 ? ` (${puntosPerfil.length})` : ""}.
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={puntosPerfil.length === 0 || cargandoPerfil}
                onClick={() =>
                  setPuntosPerfil((previos) => previos.slice(0, -1))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Deshacer
              </button>
              <button
                type="button"
                disabled={puntosPerfil.length < 2 || cargandoPerfil}
                onClick={() =>
                  onCalcularPerfil(
                    puntosPerfil.map(([lat, lon]) => [lon, lat]),
                  )
                }
                className="rounded-lg bg-orange-600 px-3 py-1 text-[11px] font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {cargandoPerfil ? "Calculando…" : "Calcular perfil"}
              </button>
              <button
                type="button"
                disabled={cargandoPerfil}
                onClick={onCancelarPerfil}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Cancelar
              </button>
            </div>
          </div>
          {errorPerfil && (
            <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-snug text-amber-800">
              {errorPerfil}
            </p>
          )}
        </div>
      )}

      {perfil && !perfilActivo && (
        <div className="absolute inset-x-2 bottom-2 z-[670] mx-auto max-w-3xl sm:inset-x-4 sm:bottom-4">
          <PerfilElevacion perfil={perfil} onCerrar={onCerrarPerfil} />
        </div>
      )}
    </div>
  );
}
