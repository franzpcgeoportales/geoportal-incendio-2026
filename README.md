# Geoportal Incendio Forestal 2024–2025 · Loja, Ecuador

**Sitio publicado:** <https://geoportal-incendio-2026.vercel.app>

Geoportal público que muestra dos ortofotos de dron de una zona afectada por
un incendio forestal en **Loja, Ecuador**, una de **2024** y otra de **2025**.
Permite alternar cada año y compararlos con una cortina deslizante sobre el
mapa.

- **Frontend:** Next.js 16 (App Router) + React 19 + Tailwind CSS 4 + Leaflet.
- **Datos:** dos capas ráster publicadas porEllipsis Drive como **WMS 1.3.0**.
  El navegador no habla directo con el proveedor: pide las teselas a
  `/api/wms`, un proxy del servidor que arma la petición `GetMap`.
- **Mapa base:** teselas de Esri (claro y satélite), sin clave.
- **Sin base de datos ni cuentas:** camino sencillo de geoportal público.

## Estructura

```
web/                     Aplicación Next.js (raíz de despliegue en Vercel)
  src/lib/capas.ts       Capas WMS, extensiones y configuración
  src/app/api/wms/       Proxy GetMap con caché de teselas
  src/app/api/estado/    Ruta de salud (pública)
  src/components/        Mapa Leaflet doble + cortina y panel
scripts/                 Verificación de secretos antes de publicar
```

`ARQUITECTURA.md` y `FICHA_PROYECTO.md` son documentos locales y están en
`.gitignore`.

## Puesta en marcha local

Requisitos: Node.js 20+.

```bash
cd web
npm install
npm run dev -- --port 3200
```

Abrir <http://localhost:3200>.

No hace falta `.env.local`: el servicio WMS es de acceso público. Si Ellipsis
Drive pidiera un token, copiar `web/.env.example` a `web/.env.local`, poner el
valor en `ELLIPSIS_WMS_TOKEN` (sin prefijo `NEXT_PUBLIC_`) y reiniciar. El
token solo lo usa `/api/wms` en el servidor.

## Rutas API

| Ruta | Contenido |
|---|---|
| `GET /api/estado` | Salud del servicio y capas disponibles (pública) |
| `GET /api/wms` | Proxy `GetMap` del WMS: acepta `layers=2024` o `2025`, `bbox`, `width`, `height` |

## Datos del WMS

- Proveedor: Ellipsis Drive, colección `Incendio` (cuenta `franzpc`).
- Servicio: WMS 1.3.0, `EPSG:3857`, `image/png` transparente, máximo
  1024 × 1024 por petición, un solo `layer` por `GetMap`.
- `GetFeatureInfo` devuelve solo valores RGB del píxel; no hay atributos.
- Capas: ortofotos RGB `uint8` de ~0,05 m/px, extensión ≈ 700 × 700 m en
  Loja, Ecuador.
- El servicio no exige token; aun así el proxy soporta uno opcional guardado
  solo en el servidor.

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
**Root Directory** = `web/`. Las únicas variables posibles son de servidor
(`ELLIPSIS_WMS_TOKEN`, opcional); ninguna con `NEXT_PUBLIC_`.
