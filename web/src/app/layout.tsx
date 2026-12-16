import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Incendio forestal 2024–2025 · Loja, Ecuador",
  description:
    "Geoportal de ortofotos de dron del incendio forestal en Loja, Ecuador: compara 2024 y 2025, explora el relieve en 3D y consulta perfiles de elevación con el DEM de 3 m.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
