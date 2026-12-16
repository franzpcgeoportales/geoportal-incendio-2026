# Geoportal Incendio Forestal 2024–2025 · Loja, Ecuador

**Sitio publicado:** <https://geoportal-incendio-2026.vercel.app>

Geoportal público que muestra dos ortofotos de dron de una zona afectada por
un incendio forestal en **Loja, Ecuador**, una de **2024** y otra de **2025**.
Permite alternar cada año y compararlos con una cortina deslizante sobre el
mapa. Además muestra los **poblados a ≤ 1 km** de las ortofotos, el
**relieve en 3D** a partir de un **DEM de 3 m** y un **perfil de elevación**
de cualquier línea trazada sobre las ortofotos.

- **Frontend:** Next.js 16 (App Router) + React 19 + Tailwind CSS 4 +
  Leaflet (mapa 2D) + MapLibre GL JS (vista 3D).
- **Ortofotos:** dos capas ráster publicadas por Ellipsis Drive como
  **WMS 1.3.0**. El navegador no habla directo con el proveedor: pide las
  teselas a `/api/wms` (proxy `GetMap`) o, en la vista 3D, a
  `/api/orto/{anio}/{z}/{x}/{y}` (teselas XYZ 256 × 256).
- **Relieve (DEM):** DEM de 3 m de la colección pública `DEM` de Ellipsis
  Drive, empaquetado en el servidor y servido como `/api/dem/perfil` (perfil
  de elevación), `/api/dem/terrarium/{z}/{x}/{y}` (teselas Terrarium para
  MapLibre) y `/api/dem/sombra/{z}/{x}/{y}` (sombreado del relieve).
- **Vista 3D:** ortofoto 2024/2025 drapeada sobre el terreno, con exageración
  vertical ajustable (1–3×), sombreado opcional y mapa base satelital Esri.
- **Perfil de elevación:** se dibuja una línea haciendo clic en el mapa; el
  servidor muestrea el DEM cada ~5 m y devuelve distancias, elevaciones,
  ascenso y descenso para graficarlos en un SVG propio.
- **Poblados:** capa de puntos guardada en Supabase/PostGIS (tabla propia
  `public.incendio_poblados`) y servida como GeoJSON por `/api/poblados`.
- **Mapa base 2D:** teselas de Esri (claro y satélite), sin clave.
- **Sin cuentas de usuario:** geoportal público de solo lectura.

## Estructura

```
web/                         Aplicación Next.js (raíz de despliegue en Vercel)
  scripts/copiar-worker-maplibre.mjs  copia el worker de MapLibre a public/
  src/lib/capas.ts           Capas WMS, extensiones y configuración
  src/lib/dem.ts             Tipos y utilidades del DEM/perfil (cliente)
  src/lib/dem/datos.ts       Cuadrícula DEM empaquetada (generada, solo servidor)
  src/lib/dem/servidor.ts    Decodificación, muestreo bilineal y perfil
  src/lib/dem/png.ts         Codificador PNG propio (RGB/RGBA, sin dependencias)
  src/lib/teselas.ts         Cálculo de límites XYZ en EPSG:3857
  src/lib/wms/servidor.ts    Helper compartido de GetMap al WMS
  src/lib/poblados.ts        Tipos y colores de la capa de poblados
  src/lib/servidor.ts        Conexión a Supabase/PostGIS (solo servidor)
  src/app/api/wms/           Proxy GetMap con caché de teselas
  src/app/api/orto/          Teselas XYZ de ortofotos 2024/2025 para 3D
  src/app/api/dem/perfil/    Perfil de elevación de una polilínea (POST)
  src/app/api/dem/terrarium/ Teselas Terrarium del DEM (relieve 3D)
  src/app/api/dem/sombra/    Teselas RGBA de sombreado del relieve
  src/app/api/poblados/      GeoJSON de poblados desde PostGIS
  src/app/api/estado/        Ruta de salud (pública)
  src/components/            Mapa 2D Leaflet, vista 3D MapLibre, perfil y panel
scripts/                     Migraciones, carga de poblados, extracción del DEM
                             y verificación de secretos
db/migrations/               SQL de la tabla incendio_poblados
```

`ARQUITECTURA.md` y `FICHA_PROYECTO.md` son documentos locales y están en
`.gitignore`.

## Puesta en marcha local

Requisitos: Node.js 20+ y Python 3 con `geopandas`, `psycopg` y `pg` (este
último como dependencia de la web). El DEM ya está empaquetado en
`web/src/lib/dem/datos.ts`; no hace falta descargarlo para levantar el sitio.

```bash
cd web
npm install
npm run dev -- --port 3200
```

Abrir <http://localhost:3200>. Antes de `next dev` y `next build` se ejecuta
automáticamente `web/scripts/copiar-worker-maplibre.mjs`, que copia el worker
de MapLibre a `web/public/maplibre-gl-worker.mjs` (archivo generado e ignorado
por Git). Sin ese archivo la vista 3D no carga.

El mapa, las ortofotos, el perfil y la vista 3D funcionan sin `.env.local`
(el WMS y el DEM son de acceso público). Para la capa de poblados:

1. Copiar `web/.env.example` a `web/.env.local` y poner la cadena de conexión
   de Supabase/PostGIS en `DATABASE_URL` (solo servidor, nunca con prefijo
   `NEXT_PUBLIC_`).
2. Crear la tabla y cargar los puntos desde raíz:

   ```bash
   python scripts/aplicar_migraciones.py
   python scripts/cargar_poblados.py --shp "E:\Temp\Drone_incendio\poblados4326.shp"
   ```

El cargador lee el shapefile de poblados (`EPSG:4326`), calcula la distancia
de cada punto a la extensión de las ortofotos en UTM 18S (`EPSG:32718`) y se
queda con los que están a ≤ 1 km (`--radio 1000` por defecto). De los 74.426
puntos del shapefile, queda **1 punto**, que cae dentro de las ortofotos; el
siguiente más cercano está a ≈ 1,18 km. Si se quiere otro radio, se pasa por
parámetro y se recarga.

Las credenciales de la base viven solo en `.env.supabase` (raíz) y
`web/.env.local`, ambos ignorados por Git.

### Regenerar la cuadrícula del DEM (opcional)

`web/src/lib/dem/datos.ts` se genera desde las teselas ráster públicas del DEM
con `numpy` y `tifffile`:

```bash
python scripts/extraer_dem.py
```

El script descarga las 4 teselas z16 del DEM (sin token), recorta los bordes
sin dato, cuantifica las elevaciones a centímetros (`uint16`, offset 2000 m) y
escribe la cuadrícula en base64 gzip. Solo debe ejecutarse si se necesita
actualizar el DEM empaquetado.

## Rutas API

| Ruta | Contenido |
|---|---|
| `GET /api/estado` | Salud del servicio y capas disponibles (pública) |
| `GET /api/wms` | Proxy `GetMap` del WMS: acepta `layers=2024` o `2025`, `bbox`, `width`, `height` |
| `GET /api/poblados` | GeoJSON de poblados a ≤ 1 km de las ortofotos (lee `incendio_poblados`) |
| `GET /api/orto/{anio}/{z}/{x}/{y}` | Tesela PNG 256 × 256 de la ortofoto (`2024` o `2025`) para MapLibre; transparente fuera de extensión |
| `POST /api/dem/perfil` | Perfil de elevación de una polilínea: cuerpo `{"puntos":[[lon,lat],...]}` (2–100 puntos); 422 si no cruza el DEM |
| `GET /api/dem/terrarium/{z}/{x}/{y}` | Tesela PNG Terrarium (elevación = `(R×256 + G + B/256) − 32768` m), z 10–19 |
| `GET /api/dem/sombra/{z}/{x}/{y}` | Tesela PNG RGBA de sombreado del relieve derivada del DEM, z 10–19 |

Las rutas de teselas (`/api/orto`, `/api/dem/terrarium`, `/api/dem/sombra`)
son dinámicas y usan caché larga de CDN
(`public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400`).

## Datos

### Ortofotos (WMS)

- Proveedor: Ellipsis Drive, colección `Incendio` (cuenta `franzpc`).
- Servicio: WMS 1.3.0, `EPSG:3857`, `image/png` transparente, máximo
  1024 × 1024 por petición, un solo `layer` por `GetMap`.
- `GetFeatureInfo` devuelve solo valores RGB del píxel; no hay atributos.
- Capas: ortofotos RGB `uint8` de ~0,05 m/px, extensión ≈ 700 × 700 m en
  Loja, Ecuador.
- El servicio no exige token; aun así el proxy soporta uno opcional guardado
  solo en el servidor (`ELLIPSIS_WMS_TOKEN`).

### Relieve (DEM)

- Proveedor: Ellipsis Drive, colección pública `DEM` (capa de 3 m en escala
  de grises; el WMS original devuelve solo tonos grises, no alturas).
- Alturas reales: teselas ráster crudas float32 vía REST
  (`/raster/timestamp/.../tile/{z}/{x}/{y}?applyStyle=false`), sin token,
  georreferenciadas en XYZ Web Mercator (EPSG:3857), zoom 16.
- Cuadrícula empaquetada: **300 × 312** celdas, resolución **2,389 m/px**,
  extensión EPSG:3857 `[-8815640.12, -449843.85, -8814923.53, -449098.59]`
  (≈ 717 × 745 m), elevaciones **2240,5–2495,8 m**.
- Cuantización: `uint16` little-endian con `elevación = 2000 + valor / 100`
  (error máximo 0,005 m), comprimida con gzip y base64 en
  `web/src/lib/dem/datos.ts`. Es solo de servidor (`server-only`), por lo que
  no se incluye en el bundle del navegador.
- Perfil: el servidor interpola bilinealmente la cuadrícula cada ~5 m a lo
  largo de la línea (haversine), descarta tramos fuera del DEM y devuelve
  puntos, distancia total, elevación mínima/máxima y ascenso/descenso
  acumulados.
- Teselas Terrarium: se generan al vuelo desde la cuadrícula (256 × 256 RGB);
  fuera del DEM se repite el borde para no dejar huecos en el relieve.
- Sombreado: se calcula en el servidor con luz desde el noroeste (315°, 45°
  de altitud) y se sirve como PNG RGBA (negro con alfa en sombras, blanco
  cálido con alfa en laderas iluminadas; transparente fuera del DEM).

### Poblados

- Origen: shapefile `poblados4326.shp` (puntos, `EPSG:4326`, 74.426 registros,
  campo de elevación `zvh` y exactitud `ela_desc`).
- Filtro: distancia ≤ 1 km a la extensión de las ortofotos; resultado actual:
  1 punto (`zvh` = 2.499 m).
- Almacenamiento: Supabase/PostGIS, tabla `public.incendio_poblados` (propia
  de este proyecto, separada de las tablas del geoportal de elecciones).
- Simbología: círculo con los colores del SLD original según `ela_desc`
  (verde `#aed86e` = EXACTA, azul `#3ea2e9` = APROXIMADA). Al hacer clic se
  muestran elevación, exactitud y distancia a las ortofotos.

## Verificación y despliegue

```bash
python scripts/verificar_secretos.py   # antes de cada push
cd web
npm run lint                           # ESLint
npm run build                          # build de producción (copia el worker antes)
```

Despliegue en Vercel (Root Directory `web/` o CLI desde `web/`):

```bash
cd web
npx vercel@latest deploy --prod --yes
```

Si se importa el repositorio en un proyecto nuevo de Vercel, configurar
**Root Directory** = `web/`. Variables de entorno, todas solo de servidor
(ninguna con `NEXT_PUBLIC_`):

- `DATABASE_URL`: obligatoria para `/api/poblados` (Supabase/PostGIS).
- `ELLIPSIS_WMS_TOKEN`: opcional.
