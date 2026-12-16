-- 001_poblados.sql
-- Poblados cercanos a las ortofotos del incendio (Loja, Ecuador).
-- Se ejecuta con scripts/aplicar_migraciones.py; es idempotente.
-- Va en una tabla propia (prefijo incendio_) para no tocar las tablas del
-- geoportal de elecciones que comparten la misma base de datos.

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.incendio_poblados (
  id             serial PRIMARY KEY,
  geom           geometry(Point, 4326) NOT NULL,
  fcode          text,
  descripcion    text,
  acc            smallint,
  acc_desc       text,
  ela            smallint,
  ela_desc       text,
  zvh            double precision,
  txt            text,
  distancia_m    double precision NOT NULL CHECK (distancia_m >= 0),
  creado_en      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.incendio_poblados IS
  'Poblados dentro de 1 km de la extensión de las ortofotos del incendio (Loja, Ecuador).';
COMMENT ON COLUMN public.incendio_poblados.zvh IS
  'Valor de elevación relativa al datum vertical (m), campo zvh del shapefile.';
COMMENT ON COLUMN public.incendio_poblados.distancia_m IS
  'Distancia en metros a la extensión de las ortofotos (0 si el punto está dentro).';

CREATE INDEX IF NOT EXISTS incendio_poblados_geom_gix
  ON public.incendio_poblados USING gist (geom);
