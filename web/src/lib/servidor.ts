import "server-only";
import { Pool } from "pg";

const global_con_pool = globalThis as unknown as {
  __poolIncendio?: Pool;
};

function obtenerPool(): Pool {
  const cadena = process.env.DATABASE_URL;
  if (!cadena) {
    throw new Error(
      "Falta DATABASE_URL. Copiarla en web/.env.local (ver .env.example).",
    );
  }
  if (!global_con_pool.__poolIncendio) {
    global_con_pool.__poolIncendio = new Pool({
      connectionString: cadena,
      // Supabase usa certificados propios en el pooler.
      ssl: { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000,
      statement_timeout: 15_000,
    });
  }
  return global_con_pool.__poolIncendio;
}

/** Ejecuta una consulta en la base de Supabase (PostGIS) y devuelve filas. */
export async function consultar<T extends object>(
  sql: string,
  valores: unknown[] = [],
): Promise<T[]> {
  const resultado = await obtenerPool().query(sql, valores as never[]);
  return resultado.rows as T[];
}
