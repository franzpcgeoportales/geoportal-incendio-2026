"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatearElevacion,
  formatearMetros,
  type PerfilElevacion as DatosPerfil,
  type PuntoPerfil,
} from "@/lib/dem";

type Props = {
  perfil: DatosPerfil;
  onCerrar: () => void;
};

type PuntoTrazado = PuntoPerfil & { x: number; y: number };

const ALTO = 172;
const MARGEN_IZQUIERDA = 46;
const MARGEN_DERECHA = 12;
const MARGEN_SUPERIOR = 12;
const MARGEN_INFERIOR = 26;

export default function PerfilElevacion({ perfil, onCerrar }: Props) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [ancho, setAncho] = useState(560);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const elemento = contenedorRef.current;
    if (!elemento) return;
    const actualizar = () => {
      const medido = Math.round(elemento.getBoundingClientRect().width);
      if (medido > 0) setAncho(Math.max(240, medido));
    };
    actualizar();
    const observador = new ResizeObserver(actualizar);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const datos = useMemo(() => {
    const puntos = perfil.puntos;
    const anchoPlot = Math.max(
      40,
      ancho - MARGEN_IZQUIERDA - MARGEN_DERECHA,
    );
    const altoPlot = ALTO - MARGEN_SUPERIOR - MARGEN_INFERIOR;
    const primero = puntos[0];
    const ultimo = puntos[puntos.length - 1];
    const xMin = primero?.distancia ?? 0;
    const xMax =
      ultimo && ultimo.distancia > xMin ? ultimo.distancia : xMin + 1;

    let yMin = perfil.elevacionMin;
    let yMax = perfil.elevacionMax;
    if (yMax - yMin < 1) {
      yMin -= 1;
      yMax += 1;
    }
    const relleno = Math.max((yMax - yMin) * 0.08, 1.5);
    const y0 = yMin - relleno;
    const y1 = yMax + relleno;

    const escalarX = (distancia: number) =>
      MARGEN_IZQUIERDA + ((distancia - xMin) / (xMax - xMin)) * anchoPlot;
    const escalarY = (elevacion: number) =>
      MARGEN_SUPERIOR +
      (1 - (elevacion - y0) / (y1 - y0)) * altoPlot;

    const trazado: PuntoTrazado[] = puntos.map((punto) => ({
      ...punto,
      x: escalarX(punto.distancia),
      y: escalarY(punto.elevacion),
    }));

    const linea = trazado
      .map(
        (punto, indice) =>
          `${indice === 0 ? "M" : "L"}${punto.x.toFixed(1)} ${punto.y.toFixed(1)}`,
      )
      .join(" ");
    const base = MARGEN_SUPERIOR + altoPlot;
    const area =
      trazado.length > 0
        ? `${linea} L${trazado[trazado.length - 1].x.toFixed(1)} ${base} L${trazado[0].x.toFixed(1)} ${base} Z`
        : "";

    const ticksY = [0, 1, 2, 3].map((indice) => {
      const valor = y0 + ((y1 - y0) * indice) / 3;
      return {
        valor,
        y: escalarY(valor),
        etiqueta: formatearElevacion(valor),
      };
    });

    const ticksX = [0, 0.5, 1].map((fraccion) => {
      const valor = xMin + (xMax - xMin) * fraccion;
      return {
        valor,
        x: MARGEN_IZQUIERDA + fraccion * anchoPlot,
        etiqueta: formatearMetros(valor),
        ancla: (fraccion === 0
          ? "start"
          : fraccion === 1
            ? "end"
            : "middle") as "start" | "middle" | "end",
      };
    });

    return {
      trazado,
      linea,
      area,
      ticksY,
      ticksX,
      base,
      anchoPlot,
    };
  }, [perfil, ancho]);

  const activo = hover !== null ? datos.trazado[hover] : null;

  const alMover = (evento: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || datos.trazado.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = ((evento.clientX - rect.left) / rect.width) * ancho;
    let indice = 0;
    let menor = Infinity;
    for (let i = 0; i < datos.trazado.length; i++) {
      const distancia = Math.abs(datos.trazado[i].x - x);
      if (distancia < menor) {
        menor = distancia;
        indice = i;
      }
    }
    setHover(indice);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xl shadow-slate-900/20 backdrop-blur-sm sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold leading-tight text-slate-900">
            Perfil de elevación
          </h3>
          <p className="mt-0.5 text-[10px] leading-tight text-slate-500">
            DEM de 3 m · {formatearMetros(perfil.distanciaTotal)} de recorrido
          </p>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar perfil de elevación"
          className="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <dl className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {(
          [
            ["Distancia", formatearMetros(perfil.distanciaTotal)],
            [
              "Elevación",
              `${formatearElevacion(perfil.elevacionMin)} – ${formatearElevacion(perfil.elevacionMax)}`,
            ],
            ["Ascenso", `+${formatearElevacion(perfil.ascenso)}`],
            ["Descenso", `−${formatearElevacion(perfil.descenso)}`],
          ] as [string, string][]
        ).map(([etiqueta, valor]) => (
          <div
            key={etiqueta}
            className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1"
          >
            <dt className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              {etiqueta}
            </dt>
            <dd className="truncate text-[11px] font-semibold tabular-nums text-slate-800">
              {valor}
            </dd>
          </div>
        ))}
      </dl>

      <div ref={contenedorRef} className="relative mt-2 w-full select-none">
        <svg
          ref={svgRef}
          width={ancho}
          height={ALTO}
          viewBox={`0 0 ${ancho} ${ALTO}`}
          className="block w-full touch-none"
          role="img"
          aria-label={`Perfil de elevación de ${formatearMetros(perfil.distanciaTotal)}; mínima ${formatearElevacion(perfil.elevacionMin)}, máxima ${formatearElevacion(perfil.elevacionMax)}`}
          onPointerMove={alMover}
          onPointerDown={alMover}
          onPointerLeave={() => setHover(null)}
          onPointerCancel={() => setHover(null)}
        >
          <defs>
            <linearGradient id="perfil-relleno" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ea580c" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {datos.ticksY.map((tick) => (
            <g key={`y-${tick.valor}`}>
              <line
                x1={MARGEN_IZQUIERDA}
                x2={ancho - MARGEN_DERECHA}
                y1={tick.y}
                y2={tick.y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={MARGEN_IZQUIERDA - 6}
                y={tick.y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[9px]"
              >
                {tick.etiqueta}
              </text>
            </g>
          ))}

          {datos.ticksX.map((tick, indice) => (
            <g key={`x-${indice}`}>
              <line
                x1={tick.x}
                x2={tick.x}
                y1={MARGEN_SUPERIOR}
                y2={datos.base}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
              <text
                x={tick.x}
                y={ALTO - 7}
                textAnchor={tick.ancla}
                className="fill-slate-400 text-[9px]"
              >
                {tick.etiqueta}
              </text>
            </g>
          ))}

          {datos.area && <path d={datos.area} fill="url(#perfil-relleno)" />}
          {datos.linea && (
            <path
              d={datos.linea}
              fill="none"
              stroke="#ea580c"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {activo && (
            <g>
              <line
                x1={activo.x}
                x2={activo.x}
                y1={MARGEN_SUPERIOR}
                y2={datos.base}
                stroke="#94a3b8"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activo.x}
                cy={activo.y}
                r="4.2"
                fill="#ffffff"
                stroke="#ea580c"
                strokeWidth="2.2"
              />
            </g>
          )}
        </svg>

        {activo && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-1 text-[10px] font-medium tabular-nums text-white shadow-lg"
            style={{
              left: Math.min(Math.max(activo.x, 78), ancho - 78),
              top: Math.max(activo.y - 8, 2),
            }}
          >
            {formatearMetros(activo.distancia)} ·{" "}
            {formatearElevacion(activo.elevacion, 1)}
          </div>
        )}
      </div>
    </div>
  );
}
