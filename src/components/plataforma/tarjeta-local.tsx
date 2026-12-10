import Link from "next/link";

import { Medallon } from "@/components/plataforma/medallon";
import type { ComercioEnDirectorio } from "@/lib/consultas-publicas";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";

/** «3 beneficios vigentes», con su singular. */
function textoDeBeneficios(cantidad: number): string {
  if (cantidad === 0) return "Sin beneficios por ahora";
  return cantidad === 1 ? "1 beneficio vigente" : `${cantidad} beneficios vigentes`;
}

/**
 * Tarjeta de un local en el directorio. Igual que en `TarjetaCupon`, el enlace
 * es el nombre y su `::after` cubre la tarjeta entera.
 */
export function TarjetaLocal({ comercio }: { comercio: ComercioEnDirectorio }) {
  return (
    <article className="group relative flex h-full flex-col rounded-3xl border border-tinta-900/10 bg-white p-7 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] transition-all duration-700 ease-[var(--ease-salida)] hover:-translate-y-1.5 hover:shadow-[0_30px_60px_-25px_rgb(5_23_55/0.4)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-municipal-500">
      <div className="flex items-start justify-between gap-4">
        <p className="volanta pt-2 text-slate-500">
          {RUBROS[comercio.rubro]}
          {comercio.esEjemplo && (
            <span className="text-acento-700"> · Ejemplo</span>
          )}
        </p>
        <Medallon
          nombre={comercio.nombre}
          rubro={comercio.rubro}
          logo={comercio.logo}
          className="transition-transform duration-700 ease-[var(--ease-salida)] group-hover:scale-110"
        />
      </div>

      <h3 className="titulo mt-4 text-3xl text-tinta-900">
        <Link
          href={`/locales/${comercio.slug}`}
          className="outline-none after:absolute after:inset-0 after:rounded-3xl"
        >
          {comercio.nombre}
        </Link>
      </h3>
      <p className="mt-3 text-slate-600">
        {ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}
      </p>

      <div className="mt-auto flex items-center justify-between gap-4 pt-7 text-sm">
        <span
          className={
            comercio.cuponesALaVista > 0
              ? "font-medium text-tinta-900"
              : "text-slate-500"
          }
        >
          {textoDeBeneficios(comercio.cuponesALaVista)}
        </span>
        <span
          aria-hidden="true"
          className="text-municipal-600 transition-transform duration-500 group-hover:translate-x-1.5"
        >
          →
        </span>
      </div>
    </article>
  );
}
