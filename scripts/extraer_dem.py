"""Extrae el DEM de 3 m de Ellipsis Drive y genera la cuadrícula del geoportal.

Uso:
    python scripts/extraer_dem.py

Descarga las teselas ráster crudas (float32, sin estilo) del DEM público
(EPSG:3857, zoom 16), las une, recorta al área con datos, cuantifica las
elevaciones a centímetros y escribe web/src/lib/dem/datos.ts (base64 gzip).
No usa token: la colección del DEM es de acceso público de solo lectura.
"""

from __future__ import annotations

import base64
import gzip
import io
import math
import sys
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
import tifffile

sys.stdout.reconfigure(encoding="utf-8")

RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "web" / "src" / "lib" / "dem" / "datos.ts"

PATH_ID = "1a8aefac-98cd-49ca-8978-49058b54feae"
TS_ID = "6df7da85-7e16-4dcb-898f-07ca9a84918b"
Z = 16
# Extensión del DEM en EPSG:3857 (WMS GetCapabilities del DEM).
XMIN, YMIN, XMAX, YMAX = (
    -8815639.831578711,
    -449828.3397694786,
    -8814909.575719107,
    -449097.9773785191,
)
RADIO = 6378137.0
MUNDO = math.pi * RADIO
BASE = "https://api.ellipsis-drive.com/v3/path"
ELEVACION_BASE = 2000.0
FACTOR = 100.0


def lonlat_a_tile(lon: float, lat: float, z: int) -> tuple[int, int]:
    n = 2**z
    x = int((lon + 180.0) / 360.0 * n)
    lat_r = math.radians(lat)
    y = int((1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0 * n)
    return x, y


def a_4326(x: float, y: float) -> tuple[float, float]:
    lon = math.degrees(x / RADIO)
    lat = math.degrees(2.0 * math.atan(math.exp(y / RADIO)) - math.pi / 2.0)
    return lon, lat


def descargar(url: str) -> bytes:
    req = urllib.request.Request(
        url, headers={"User-Agent": "geoportal-incendio-extraer-dem"}
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            return resp.read()
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"Error HTTP {exc.code} al pedir {url}") from exc


def main() -> int:
    # Esquinas del DEM en 4326 para hallar las teselas del zoom 16.
    lon_o, lat_s = a_4326(XMIN, YMIN)
    lon_e, lat_n = a_4326(XMAX, YMAX)
    tx0, ty0 = lonlat_a_tile(lon_o, lat_n, Z)
    tx1, ty1 = lonlat_a_tile(lon_e, lat_s, Z)
    xs = list(range(tx0, tx1 + 1))
    ys = list(range(ty0, ty1 + 1))
    if len(xs) * len(ys) > 16:
        raise SystemExit("Demasiadas teselas para el DEM; revisar extensión/zoom.")

    span = (2.0 * MUNDO) / (2**Z)
    res = span / 256.0
    mosaico = np.zeros((len(ys) * 256, len(xs) * 256), dtype=np.float32)
    for ty in ys:
        for tx in xs:
            url = (
                f"{BASE}/{PATH_ID}/raster/timestamp/{TS_ID}/tile/"
                f"{Z}/{tx}/{ty}?applyStyle=false"
            )
            body = descargar(url)
            with tifffile.TiffFile(io.BytesIO(body)) as tf:
                arr = tf.pages[0].asarray().astype(np.float32)
            r0 = (ty - ys[0]) * 256
            c0 = (tx - xs[0]) * 256
            mosaico[r0 : r0 + 256, c0 : c0 + 256] = arr
            print(f"tesela {Z}/{tx}/{ty}: {len(body)} bytes")

    validos = mosaico > 1000.0
    filas = np.where(validos.any(axis=1))[0]
    cols = np.where(validos.any(axis=0))[0]
    r0, r1 = int(filas[0]), int(filas[-1])
    c0, c1 = int(cols[0]), int(cols[-1])
    recorte = mosaico[r0 : r1 + 1, c0 : c1 + 1]
    # Quitar bordes con celdas sin dato (0) para no dejar franjas nodata.
    # En este DEM las celdas 0 están en la última columna del recorte; se
    # recortan primero columnas y luego filas hasta tener solo datos.
    while recorte.size and (recorte[:, -1] == 0).any():
        recorte = recorte[:, :-1]
        c1 -= 1
    while recorte.size and (recorte[:, 0] == 0).any():
        recorte = recorte[:, 1:]
        c0 += 1
    while recorte.size and (recorte[0] == 0).any():
        recorte = recorte[1:, :]
        r0 += 1
    while recorte.size and (recorte[-1] == 0).any():
        recorte = recorte[:-1, :]
        r1 -= 1
    if (recorte <= 0).any():
        raise SystemExit("El recorte todavía tiene celdas sin dato (0).")

    x0 = -MUNDO + xs[0] * span + c0 * res
    x1 = -MUNDO + xs[0] * span + (c1 + 1) * res
    y_max = MUNDO - ys[0] * span - r0 * res
    y_min = MUNDO - ys[0] * span - (r1 + 1) * res

    cuant = np.rint((recorte - ELEVACION_BASE) * FACTOR).astype("<u2")
    reconstruido = cuant.astype(np.float32) / FACTOR + ELEVACION_BASE
    error_max = float(np.abs(reconstruido - recorte).max())
    if float(cuant.min()) < 0 or float(cuant.max()) > 65535:
        raise SystemExit("Las elevaciones no caben en uint16 con esta base.")

    gz = gzip.compress(cuant.tobytes(), compresslevel=9)
    b64 = base64.b64encode(gz).decode("ascii")
    lineas = [b64[i : i + 8000] for i in range(0, len(b64), 8000)]
    cadena = " +\n    ".join(f'"{linea}"' for linea in lineas)

    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    contenido = f'''/**
 * DEM de 3 m (Ellipsis Drive, colección pública "DEM") muestreado en la
 * cuadrícula de teselas ráster crudas z{ Z } (EPSG:3857, ~{res:.4f} m/px).
 * Archivo generado por scripts/extraer_dem.py; no editar a mano.
 *
 * Valores: uint16 little-endian con elevación = {ELEVACION_BASE:.0f} + valor / {FACTOR:.0f} m.
 * Orden: fila por fila de norte a sur, de oeste a este. Sin celdas sin dato.
 */

export const DEM_GRID = {{
  ancho: {recorte.shape[1]},
  alto: {recorte.shape[0]},
  resolucion3857: {res!r},
  /** [xmin, ymin, xmax, ymax] en EPSG:3857. */
  bounds3857: [{x0!r}, {y_min!r}, {x1!r}, {y_max!r}] as const,
  elevacionBase: {ELEVACION_BASE},
  factor: {FACTOR},
  datosBase64:
    {cadena},
}} as const;
'''
    DESTINO.write_text(contenido, encoding="utf-8", newline="\n")
    print(
        f"Cuadrícula {recorte.shape[1]}×{recorte.shape[0]} celdas "
        f"({res:.3f} m/px); elevación {float(recorte.min()):.2f}–"
        f"{float(recorte.max()):.2f} m; error cuantización ≤ {error_max:.4f} m"
    )
    print(
        f"Bounds 3857: [{x0}, {y_min}, {x1}, {y_max}]\n"
        f"Bounds 4326 SW/NE: {a_4326(x0, y_min)} / {a_4326(x1, y_max)}"
    )
    print(f"datos.ts: {DESTINO.stat().st_size} bytes (gzip {len(gz)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
