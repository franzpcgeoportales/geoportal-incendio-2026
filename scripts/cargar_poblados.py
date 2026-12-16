"""Carga en Supabase los poblados dentro de 1 km de las ortofotos del incendio.

Uso:
    python scripts/cargar_poblados.py
    python scripts/cargar_poblados.py --shp "E:\\Temp\\Drone_incendio\\poblados4326.shp"
    python scripts/cargar_poblados.py --radio 1000

Lee el shapefile de poblados (EPSG:4326), calcula la distancia de cada punto a
la extensión de las ortofotos 2024/2025 en UTM 18S (EPSG:32718, zona de Loja)
y se queda solo con los que están a <= radio metros. Reemplaza el contenido de
public.incendio_poblados; no toca ninguna otra tabla de la base compartida.
"""
from __future__ import annotations

import argparse
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8")

import geopandas as gpd
import pandas as pd
from shapely.geometry import box

from conexion import conectar

# Unión de las extensiones de las ortofotos 2024 y 2025 (EPSG:4326):
# [minx, miny, maxx, maxy]. Debe coincidir con web/src/lib/capas.ts.
EXTENSION = (-79.1922, -4.0375123, -79.18569, -4.0310173)
RADIO_POR_DEFECTO_M = 1000.0
CRS_METRICO = "EPSG:32718"  # UTM 18S: Loja está en la zona 18
SHP_POR_DEFECTO = pathlib.Path(r"E:\Temp\Drone_incendio\poblados4326.shp")
TABLA = "public.incendio_poblados"


def texto(valor) -> str | None:
    if valor is None:
        return None
    try:
        if pd.isna(valor):
            return None
    except (TypeError, ValueError):
        pass
    return str(valor)


def entero(valor) -> int | None:
    if valor is None:
        return None
    try:
        if pd.isna(valor):
            return None
    except (TypeError, ValueError):
        pass
    return int(valor)


def real(valor) -> float | None:
    if valor is None:
        return None
    try:
        if pd.isna(valor):
            return None
    except (TypeError, ValueError):
        pass
    return float(valor)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shp", type=pathlib.Path, default=SHP_POR_DEFECTO)
    parser.add_argument("--radio", type=float, default=RADIO_POR_DEFECTO_M)
    args = parser.parse_args()

    if not args.shp.exists():
        print(f"No existe el shapefile: {args.shp}")
        return 1

    capa = gpd.read_file(args.shp)
    if capa.crs is None:
        print("El shapefile no declara sistema de referencia.")
        return 1
    if capa.crs.to_epsg() != 4326:
        capa = capa.to_crs(4326)
    if not all(g.geom_type == "Point" for g in capa.geometry):
        print("La capa debe contener solo puntos.")
        return 1

    extension = box(*EXTENSION)
    en_metros = capa.to_crs(CRS_METRICO)
    extension_metros = gpd.GeoSeries([extension], crs=4326).to_crs(CRS_METRICO).iloc[0]
    distancias = en_metros.geometry.distance(extension_metros)
    seleccion = capa.assign(distancia_m=distancias.values)
    seleccion = seleccion[distancias <= args.radio].sort_values("distancia_m")

    print(f"Shapefile: {args.shp.name}")
    print(f"Puntos revisados: {len(capa)}")
    print(f"Dentro de {args.radio:g} m de las ortofotos: {len(seleccion)}")

    con = conectar()
    # Autocommit + transaction() explícita: sin esto el bloque quedaría como
    # savepoint de una transacción implícita y se perdería al cerrar.
    con.autocommit = True
    try:
        with con.cursor() as c:
            c.execute(
                "SELECT to_regclass(%s) IS NOT NULL",
                (TABLA,),
            )
            if not c.fetchone()[0]:
                print(
                    f"Falta la tabla {TABLA}. Ejecuta antes: "
                    "python scripts/aplicar_migraciones.py"
                )
                return 1

        with con.transaction():
            con.execute(f"TRUNCATE TABLE {TABLA} RESTART IDENTITY")
            for _, fila in seleccion.iterrows():
                lon = float(fila.geometry.x)
                lat = float(fila.geometry.y)
                distancia = max(0.0, float(fila["distancia_m"]))
                con.execute(
                    f"""INSERT INTO {TABLA}
                        (geom, fcode, descripcion, acc, acc_desc, ela, ela_desc,
                         zvh, txt, distancia_m)
                        VALUES (
                          ST_SetSRID(ST_MakePoint(%s, %s), 4326),
                          %s, %s, %s, %s, %s, %s, %s, %s, %s
                        )""",
                    (
                        lon,
                        lat,
                        texto(fila.get("fcode")),
                        texto(fila.get("descripcio")),
                        entero(fila.get("acc")),
                        texto(fila.get("acc_desc")),
                        entero(fila.get("ela")),
                        texto(fila.get("ela_desc")),
                        real(fila.get("zvh")),
                        texto(fila.get("txt")),
                        round(distancia, 1),
                    ),
                )
                print(
                    f"  ({lat:.6f}, {lon:.6f})  zvh={real(fila.get('zvh'))}  "
                    f"ela={texto(fila.get('ela_desc'))}  distancia={distancia:.1f} m"
                )
    finally:
        con.close()

    print("Carga terminada.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
