"use client";

import { useCallback, useEffect, useState } from "react";
import Mapa3D from "@/components/Mapa3D";
import MapaIncendio, {
  type MapaBase,
  type ModoMapa,
} from "@/components/MapaIncendio";
import type { Anio } from "@/lib/capas";
import { formatearMetros, type PerfilElevacion } from "@/lib/dem";
import {
  COLOR_POBLADO,
  RADIO_POBLADOS_KM,
  type ColeccionPoblados,
} from "@/lib/poblados";

const OPCIONES_MODO: { valor: ModoMapa; etiqueta: string }[] = [
  { valor: "comparar", etiqueta: "Comparar" },
  { valor: "2024", etiqueta: "2024" },
  { valor: "2025", etiqueta: "2025" },
];

const OPCIONES_BASE: { valor: MapaBase; etiqueta: string }[] = [
  { valor: "claro", etiqueta: "Claro" },
  { valor: "satelite", etiqueta: "Satélite" },
];

const ANIOS_3D: Anio[] = ["2024", "2025"];

export default function GeoportalIncendio() {
  const [modo, setModo] = useState<ModoMapa>("comparar");
  const [base, setBase] = useState<MapaBase>("claro");
  const [porcentaje, setPorcentaje] = useState(50);
  const [reinicio, setReinicio] = useState(0);
  const [poblados, setPoblados] = useState<ColeccionPoblados | null>(null);
  const [errorPoblados, setErrorPoblados] = useState(false);
  const [verPoblados, setVerPoblados] = useState(true);

  const [vista3d, setVista3d] = useState(false);
  const [anio3d, setAnio3d] = useState<Anio>("2025");
  const [exageracion, setExageracion] = useState(1.5);
  const [sombreado, setSombreado] = useState(true);
  const [reinicio3d, setReinicio3d] = useState(0);

  const [perfilActivo, setPerfilActivo] = useState(false);
  const [perfil, setPerfil] = useState<PerfilElevacion | null>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(false);
  const [errorPerfil, setErrorPerfil] = useState<string | null>(null);
  const [senalLimpiarPerfil, setSenalLimpiarPerfil] = useState(0);

  useEffect(() => {
    let cancelado = false;
    fetch("/api/poblados")
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error("Respuesta no válida");
        return (await respuesta.json()) as ColeccionPoblados;
      })
      .then((datos) => {
        if (!cancelado) setPoblados(datos);
      })
      .catch(() => {
        if (!cancelado) setErrorPoblados(true);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  const calcularPerfil = useCallback(async (puntos: [number, number][]) => {
    setCargandoPerfil(true);
    setErrorPerfil(null);
    try {
      const respuesta = await fetch("/api/dem/perfil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puntos }),
      });
      const datos = (await respuesta.json().catch(() => null)) as
        | PerfilElevacion
        | { error?: string }
        | null;
      if (!respuesta.ok || !datos || !("puntos" in datos)) {
        const mensaje =
          datos &&
          "error" in datos &&
          typeof datos.error === "string" &&
          datos.error
            ? datos.error
            : "No se pudo calcular el perfil de elevación.";
        throw new Error(mensaje);
      }
      setPerfil(datos);
      setPerfilActivo(false);
    } catch (error) {
      setErrorPerfil(
        error instanceof Error
          ? error.message
          : "No se pudo calcular el perfil de elevación.",
      );
    } finally {
      setCargandoPerfil(false);
    }
  }, []);

  const cancelarPerfil = useCallback(() => {
    setPerfilActivo(false);
    setErrorPerfil(null);
    setCargandoPerfil(false);
    setSenalLimpiarPerfil((n) => n + 1);
  }, []);

  const cerrarPerfil = useCallback(() => {
    setPerfil(null);
    setPerfilActivo(false);
    setErrorPerfil(null);
    setCargandoPerfil(false);
    setSenalLimpiarPerfil((n) => n + 1);
  }, []);

  const iniciarPerfil = () => {
    setPerfil(null);
    setErrorPerfil(null);
    setCargandoPerfil(false);
    setSenalLimpiarPerfil((n) => n + 1);
    setPerfilActivo(true);
  };

  const activar3d = () => {
    if (modo !== "comparar") setAnio3d(modo);
    setPerfil(null);
    setPerfilActivo(false);
    setErrorPerfil(null);
    setCargandoPerfil(false);
    setSenalLimpiarPerfil((n) => n + 1);
    setVista3d(true);
  };

  const conteoPoblados = { EXACTA: 0, APROXIMADA: 0 };
  if (poblados) {
    for (const feature of poblados.features) {
      if (feature.properties.ela_desc === "EXACTA") {
        conteoPoblados.EXACTA += 1;
      } else {
        conteoPoblados.APROXIMADA += 1;
      }
    }
  }
  const totalPoblados = poblados?.features.length ?? 0;

  return (
    <div className="flex h-dvh flex-col bg-[#f4f6f8]">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 md:px-5">
        <div
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-orange-600 text-white shadow-sm"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-[18px] w-[18px]"
            fill="currentColor"
          >
            <path d="M12.7 2.2c.3 2.5-1 4.2-2.4 5.8-1.6 1.8-3.3 3.6-3.3 6.6A5.4 5.4 0 0 0 12.5 20a5.1 5.1 0 0 0 5.2-5.2c0-2.1-1-3.7-2.1-5.1-.3 1.1-.9 2-1.8 2.5.4-2.1.2-4.8-.9-7.2-.6-1.3-1.3-2.3-2.2-2.8Zm-.2 10.6c.9 0 1.7.8 1.7 1.9s-.8 2.2-1.9 2.2-1.9-.9-1.9-2.2c0-.8.5-1.3 1-1.7.3-.3.7-.2 1.1-.2Z" />
          </svg>
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-semibold leading-tight text-slate-900">
            Incendio forestal 2024–2025
          </h1>
          <p className="truncate text-[11px] leading-tight text-slate-500">
            Loja, Ecuador · Ortofotos de dron
          </p>
        </div>
        <span className="ml-auto hidden shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
          Loja, Ecuador
        </span>
      </header>

      <main className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="order-2 max-h-[46dvh] w-full shrink-0 overflow-y-auto border-t border-slate-200 bg-white md:order-1 md:max-h-none md:h-full md:w-[370px] md:border-r md:border-t-0">
          <div className="space-y-5 p-4 md:p-5">
            <p className="text-[13px] leading-relaxed text-slate-600">
              Ortofotos de dron de la zona afectada por un incendio forestal en
              Loja. Compara el estado del terreno en <strong>2024</strong> y{" "}
              <strong>2025</strong> con la cortina, explora el relieve en{" "}
              <strong>3D</strong> y traza una línea para ver el{" "}
              <strong>perfil de elevación</strong> con el DEM de 3 m.
            </p>

            <section aria-label="Vista del mapa">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Vista
              </h2>
              <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                {OPCIONES_MODO.map((opcion) => {
                  const activo = !vista3d && modo === opcion.valor;
                  return (
                    <button
                      key={opcion.valor}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => {
                        setVista3d(false);
                        setModo(opcion.valor);
                      }}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                        activo
                          ? "bg-slate-900 text-white shadow-sm"
                          : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                      }`}
                    >
                      {opcion.etiqueta}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={vista3d}
                  onClick={activar3d}
                  className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                    vista3d
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                  }`}
                >
                  3D
                </button>
              </div>

              {vista3d ? (
                <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                  Ortofoto <strong className="text-slate-900">{anio3d}</strong>{" "}
                  drapeada sobre el DEM. Arrastra para girar y usa el botón
                  derecho (o dos dedos) para inclinar.
                </p>
              ) : modo === "comparar" ? (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Cortina de comparación</span>
                    <span className="tabular-nums text-slate-500">
                      {Math.round(porcentaje)} %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(porcentaje)}
                    onChange={(e) => setPorcentaje(Number(e.target.value))}
                    aria-label="Posición de la cortina entre 2024 y 2025"
                    className="mt-2 w-full cursor-ew-resize accent-orange-600"
                  />
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    A la izquierda se ve <strong>2024</strong> y a la derecha{" "}
                    <strong>2025</strong>. Arrastra la línea vertical del mapa o
                    mueve este control.
                  </p>
                </div>
              ) : (
                <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                  Mostrando la ortofoto completa de{" "}
                  <strong className="text-slate-900">{modo}</strong>.
                </p>
              )}
            </section>

            {vista3d && (
              <section aria-label="Relieve 3D">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Relieve 3D (DEM)
                </h2>
                <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <p className="text-xs font-medium text-slate-700">
                      Ortofoto
                    </p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-0.5">
                      {ANIOS_3D.map((anio) => {
                        const activo = anio3d === anio;
                        return (
                          <button
                            key={anio}
                            type="button"
                            aria-pressed={activo}
                            onClick={() => setAnio3d(anio)}
                            className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                              activo
                                ? "bg-white text-slate-900 shadow-sm"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {anio}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <label htmlFor="exageracion">Exageración vertical</label>
                      <span className="tabular-nums text-slate-500">
                        {exageracion.toFixed(1).replace(".", ",")}×
                      </span>
                    </div>
                    <input
                      id="exageracion"
                      type="range"
                      min={1}
                      max={3}
                      step={0.1}
                      value={exageracion}
                      onChange={(e) => setExageracion(Number(e.target.value))}
                      className="mt-1 w-full cursor-pointer accent-orange-600"
                    />
                    <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                      1× es la escala real del terreno.
                    </p>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={sombreado}
                      onChange={(e) => setSombreado(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-orange-600"
                    />
                    <span className="text-xs text-slate-700">
                      <span className="font-medium">Sombreado del relieve</span>
                      <span className="block text-[10px] leading-relaxed text-slate-500">
                        Realza laderas y barrancos sobre la ortofoto.
                      </span>
                    </span>
                  </label>
                </div>
              </section>
            )}

            {!vista3d && (
              <>
                <section aria-label="Mapa base">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Mapa base
                  </h2>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                    {OPCIONES_BASE.map((opcion) => {
                      const activo = base === opcion.valor;
                      return (
                        <button
                          key={opcion.valor}
                          type="button"
                          aria-pressed={activo}
                          onClick={() => setBase(opcion.valor)}
                          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                            activo
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {opcion.etiqueta}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section aria-label="Capas">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Capas
                  </h2>
                  <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <input
                      type="checkbox"
                      checked={verPoblados}
                      onChange={(e) => setVerPoblados(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-orange-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          Poblados cercanos
                        </span>
                        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600 ring-1 ring-slate-200">
                          {poblados
                            ? `${totalPoblados} ${totalPoblados === 1 ? "punto" : "puntos"}`
                            : errorPoblados
                              ? "sin datos"
                              : "cargando…"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">
                        A ≤ {RADIO_POBLADOS_KM} km de las ortofotos. Clic en un
                        punto para ver su elevación.
                      </span>
                    </span>
                  </label>

                  {errorPoblados && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                      No se pudo cargar la capa de poblados desde la base de
                      datos.
                    </p>
                  )}

                  {verPoblados && poblados && totalPoblados > 0 && (
                    <div className="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Exactitud de la elevación
                      </p>
                      <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600">
                        <li className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-slate-800"
                            style={{ background: COLOR_POBLADO.EXACTA }}
                          />
                          EXACTA
                          <span className="ml-auto tabular-nums text-slate-400">
                            {conteoPoblados.EXACTA}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-slate-800"
                            style={{ background: COLOR_POBLADO.APROXIMADA }}
                          />
                          APROXIMADA
                          <span className="ml-auto tabular-nums text-slate-400">
                            {conteoPoblados.APROXIMADA}
                          </span>
                        </li>
                      </ul>
                      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
                        Color según el campo <code>ela_desc</code> del shapefile
                        de poblados.
                      </p>
                    </div>
                  )}
                </section>

                <section aria-label="Perfil de elevación">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Perfil de elevación (DEM)
                  </h2>
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      Traza una línea sobre las ortofotos y consulta la
                      elevación del terreno a lo largo de ella con el DEM de
                      3 m.
                    </p>
                    {perfilActivo ? (
                      <div className="mt-2.5 flex items-center gap-2">
                        <span className="flex-1 text-[11px] font-medium text-orange-700">
                          Dibujando línea en el mapa…
                        </span>
                        <button
                          type="button"
                          onClick={cancelarPerfil}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={iniciarPerfil}
                          className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="h-3.5 w-3.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M3 17 8 11l4 3 4-7 5 4" />
                          </svg>
                          {perfil ? "Dibujar otra línea" : "Dibujar línea"}
                        </button>
                        {perfil && (
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              Perfil calculado:{" "}
                              {formatearMetros(perfil.distanciaTotal)}
                            </span>
                            <button
                              type="button"
                              onClick={cerrarPerfil}
                              className="font-semibold text-slate-600 underline-offset-2 hover:underline"
                            >
                              Cerrar
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>
              </>
            )}

            <section aria-label="Datos de las ortofotos">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Datos
              </h2>
              <dl className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-xs">
                {[
                  ["Ubicación", "Loja, Ecuador"],
                  ["Extensión", "≈ 700 × 700 m"],
                  ["Ortofotos", "2 capas (2024 y 2025)"],
                  ["Resolución", "≈ 0,05 m/px (RGB)"],
                  ["DEM", "Ellipsis Drive · 3 m"],
                  ["Poblados", "Supabase/PostGIS · ≤ 1 km"],
                ].map(([etiqueta, valor]) => (
                  <div
                    key={etiqueta}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <dt className="text-slate-500">{etiqueta}</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {valor}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <button
              type="button"
              onClick={() => {
                if (vista3d) setReinicio3d((n) => n + 1);
                else setReinicio((n) => n + 1);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
              </svg>
              Restablecer vista
            </button>

            <p className="border-t border-slate-100 pt-3 text-[10px] leading-relaxed text-slate-400">
              Ortofotos y DEM: Ellipsis Drive · Teselas: Esri · Límites
              referenciales.
            </p>
          </div>
        </aside>

        <section
          className="relative order-1 min-h-[300px] flex-1 border-t-0 md:order-2"
          aria-label={
            vista3d
              ? "Vista 3D de las ortofotos sobre el DEM"
              : "Mapa de ortofotos del incendio"
          }
        >
          {vista3d ? (
            <Mapa3D
              anio={anio3d}
              exageracion={exageracion}
              sombreado={sombreado}
              reinicio={reinicio3d}
            />
          ) : (
            <MapaIncendio
              modo={modo}
              base={base}
              porcentaje={porcentaje}
              reinicio={reinicio}
              poblados={poblados}
              verPoblados={verPoblados}
              onPorcentaje={setPorcentaje}
              perfilActivo={perfilActivo}
              perfil={perfil}
              cargandoPerfil={cargandoPerfil}
              errorPerfil={errorPerfil}
              senalLimpiarPerfil={senalLimpiarPerfil}
              onCalcularPerfil={calcularPerfil}
              onCancelarPerfil={cancelarPerfil}
              onCerrarPerfil={cerrarPerfil}
            />
          )}
        </section>
      </main>
    </div>
  );
}
