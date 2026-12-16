/**
 * Copia el worker de MapLibre a public/ para servirlo desde el mismo origen.
 *
 * MapLibre 6 resuelve el worker con `new URL("./maplibre-gl-worker.mjs",
 * import.meta.url)`, pero al empaquetar Next/Turbopack el chunk queda con otro
 * nombre y la URL relativa no existe. Con setWorkerUrl apuntamos a este archivo.
 * Se ejecuta automáticamente antes de `next dev` y `next build`.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const paquete = require.resolve("maplibre-gl/package.json");
const origen = join(dirname(paquete), "dist", "maplibre-gl-worker.mjs");
const publico = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const destino = join(publico, "maplibre-gl-worker.mjs");

mkdirSync(publico, { recursive: true });
copyFileSync(origen, destino);
console.log("Worker de MapLibre copiado a public/maplibre-gl-worker.mjs");
