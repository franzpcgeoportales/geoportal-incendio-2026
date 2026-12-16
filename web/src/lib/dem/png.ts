import "server-only";
import { deflateSync } from "node:zlib";

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabla[n] = c >>> 0;
  }
  return tabla;
})();

function crc32(datos: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < datos.length; i++) {
    c = TABLA_CRC[(c ^ datos[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function bloque(tipo: string, datos: Buffer): Buffer {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length, 0);
  const contenido = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(contenido), 0);
  return Buffer.concat([largo, contenido, crc]);
}

function codificarPng(
  ancho: number,
  alto: number,
  datos: Uint8Array,
  canales: 3 | 4,
): Buffer {
  if (datos.length !== ancho * alto * canales) {
    throw new Error("Tamaño de píxeles inválido para PNG.");
  }
  const firma = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0);
  ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8; // profundidad de bits
  ihdr[9] = canales === 3 ? 2 : 6; // tipo de color: RGB o RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const fila = ancho * canales;
  const crudo = Buffer.alloc((fila + 1) * alto);
  for (let y = 0; y < alto; y++) {
    const destino = y * (fila + 1);
    crudo[destino] = 0; // filtro None
    crudo.set(datos.subarray(y * fila, (y + 1) * fila), destino + 1);
  }
  const idat = deflateSync(crudo, { level: 6 });
  return Buffer.concat([
    firma,
    bloque("IHDR", ihdr),
    bloque("IDAT", idat),
    bloque("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Codifica una imagen RGB de 8 bits por canal (sin transparencia) como PNG.
 * Se usa para las teselas Terrarium del DEM sin agregar dependencias.
 */
export function codificarPngRgb(
  ancho: number,
  alto: number,
  rgb: Uint8Array,
): Buffer {
  return codificarPng(ancho, alto, rgb, 3);
}

/** Codifica una imagen RGBA de 8 bits por canal como PNG. */
export function codificarPngRgba(
  ancho: number,
  alto: number,
  rgba: Uint8Array,
): Buffer {
  return codificarPng(ancho, alto, rgba, 4);
}
