# Geoportal Incendio Forestal 2024–2025 · Loja, Ecuador

**Sitio publicado:** <https://geoportal-incendio-2026.vercel.app>

Geoportal público que muestra dos ortofotos de dron de una zona afectada por
un incendio forestal en **Loja, Ecuador**, una de **2024** y otra de **2025**.
Permite alternar cada año y compararlos con una cortina deslizante sobre el
mapa. Además muestra los **poblados a ≤ 1 km** de las ortofotos.

- **Frontend:** Next.js 16 (App Router) + React 19 + Tailwind CSS 4 + Leaflet.
- **Ortofotos:** dos capas ráster publicadas por Ellipsis Drive como
  **WMS 1.3.0**. El navegador no habla directo con el proveedor: pide las
  teselas a `/api/wms`, un proxy del servidor que arma la petición `GetMap`.
- **Poblados:** capa de puntos guardada en Supabase/PostGIS (tabla propia
  `public.incendio_poblados`) y servida como GeoJSON por `/api/poblados`.
- **Mapa base:** teselas de Esri (claro y satélite), sin clave.
- **Sin cuentas de usuario:** geoportal público de solo lectura.

## Estructura

```
web/                         Aplicación Next.js (raíz de despliegue en Vercel)
  src/lib/capas.ts           Capas WMS, extensiones y configuración
  src/lib/poblados.ts        Tipos y colores de la capa de poblados
  src/lib/servidor.ts        Conexión a Supabase/PostGIS (solo servidor)
  src/app/api/wms/           Proxy GetMap con caché de teselas
  src/app/api/poblados/      GeoJSON de poblados desde PostGIS
  src/app/api/estado/        Ruta de salud (pública)
  src/components/            Mapa Leaflet doble + cortina y panel
scripts/                     Migraciones, carga de poblados y verificación de secretos
db/migrations/               SQL de la tabla incendio_poblados
```

`ARQUITECTURA.md` y `FICHA_PROYECTO.md` son documentos locales y están en
`.gitignore`.

## Puesta en marcha local

Requisitos: Node.js 20+ y Python 3 con `geopandas`, `psycopg` y `pg` (este
último como dependencia de la web).

```bash
cd web
npm install
npm run dev -- --port 3200
```

Abrir <http://localhost:3200>.

El mapa y las ortofotos funcionan sin `.env.local` (el WMS es de acceso
público). Para la capa de poblados:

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

## Rutas API

| Ruta | Contenido |
|---|---|
| `GET /api/estado` | Salud del servicio y capas disponibles (pública) |
| `GET /api/wms` | Proxy `GetMap` del WMS: acepta `layers=2024` o `2025`, `bbox`, `width`, `height` |
| `GET /api/poblados` | GeoJSON de poblados a ≤ 1 km de las ortofotos (lee `incendio_poblados`) |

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
cd web && npm run build                # build de producción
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
