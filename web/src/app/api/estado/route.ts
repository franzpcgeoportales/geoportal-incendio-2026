export function GET() {
  return Response.json(
    {
      estado: "ok",
      servicio: "geoportal-incendio",
      capas: ["2024", "2025"],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
