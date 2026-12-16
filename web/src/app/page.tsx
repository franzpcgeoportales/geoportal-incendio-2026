import { Suspense } from "react";
import GeoportalIncendio from "@/components/GeoportalIncendio";

export default function Page() {
  return (
    <Suspense fallback={<Esqueleto />}>
      <GeoportalIncendio />
    </Suspense>
  );
}

function Esqueleto() {
  return (
    <div className="flex h-dvh flex-col bg-[#f4f6f8]">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 md:px-5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-orange-600 text-white">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
            <path d="M12.7 2.2c.3 2.5-1 4.2-2.4 5.8-1.6 1.8-3.3 3.6-3.3 6.6A5.4 5.4 0 0 0 12.5 20a5.1 5.1 0 0 0 5.2-5.2c0-2.1-1-3.7-2.1-5.1-.3 1.1-.9 2-1.8 2.5.4-2.1.2-4.8-.9-7.2-.6-1.3-1.3-2.3-2.2-2.8Zm-.2 10.6c.9 0 1.7.8 1.7 1.9s-.8 2.2-1.9 2.2-1.9-.9-1.9-2.2c0-.8.5-1.3 1-1.7.3-.3.7-.2 1.1-.2Z" />
          </svg>
        </div>
        <div>
          <div className="text-[15px] font-semibold leading-tight text-slate-900">
            Incendio forestal 2024–2025
          </div>
          <div className="text-[11px] leading-tight text-slate-500">
            Loja, Ecuador · Ortofotos de dron
          </div>
        </div>
      </header>
      <div className="grid flex-1 place-items-center text-sm text-slate-500">
        Cargando mapa…
      </div>
    </div>
  );
}
