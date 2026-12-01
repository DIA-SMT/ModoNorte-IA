"use client";

import { useState, type CSSProperties } from "react";

import { TarjetaPromo } from "@/components/plataforma/tarjeta-promo";
import { cn } from "@/lib/cn";
import { PROMOCIONES, RUBROS, type Rubro } from "@/lib/ejemplos";

/** Promociones con filtro por rubro. Al filtrar, las tarjetas vuelven a entrar. */
export function GrillaBeneficios() {
  const [rubro, setRubro] = useState<Rubro | "Todos">("Todos");
  const visibles = PROMOCIONES.filter(
    (p) => rubro === "Todos" || p.rubro === rubro,
  );

  return (
    <>
      <div
        role="group"
        aria-label="Filtrar por rubro"
        className="flex flex-wrap gap-2"
      >
        {(["Todos", ...RUBROS] as const).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={rubro === r}
            onClick={() => setRubro(r)}
            className={cn(
              "rounded-full border px-5 py-2.5 text-sm font-medium transition-all duration-300",
              rubro === r
                ? "border-tinta-900 bg-tinta-900 text-white"
                : "border-tinta-900/15 text-slate-600 hover:border-tinta-900/40 hover:text-tinta-900",
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <p aria-live="polite" className="mt-6 text-sm text-slate-500">
        {visibles.length} {visibles.length === 1 ? "beneficio" : "beneficios"}
      </p>

      <ul key={rubro} className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visibles.map((p, i) => (
          <li
            key={p.id}
            className="opacity-0"
            style={
              {
                animation: `entrar 0.9s var(--ease-salida) ${i * 70}ms forwards`,
              } as CSSProperties
            }
          >
            <TarjetaPromo promo={p} />
          </li>
        ))}
      </ul>
    </>
  );
}
