import type { ReactNode } from "react";

import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";
import { Encabezado } from "@/components/sitio/encabezado";
import { Pie } from "@/components/sitio/pie";

interface Props {
  volanta: string;
  titulo: string;
  enfasis?: string[];
  bajada: string;
  children: ReactNode;
}

/**
 * Marco común de las tres páginas de la plataforma: encabezado sólido,
 * portada de papel con el título y el aviso de prototipo.
 *
 * El aviso no es decorativo. Estas páginas muestran datos de ejemplo, y un
 * sitio firmado por la Municipalidad no puede dejar que se lean como reales.
 */
export function MarcoPlataforma({
  volanta,
  titulo,
  enfasis,
  bajada,
  children,
}: Props) {
  return (
    <>
      <Encabezado solido />
      <main className="bg-papel-50">
        <div className="mx-auto max-w-7xl px-5 pt-36 pb-14 sm:px-8 sm:pt-44">
          <Revelar>
            <p className="volanta text-municipal-600">{volanta}</p>
          </Revelar>
          <TituloRevelado
            como="h1"
            texto={titulo}
            enfasis={enfasis}
            className="titulo mt-5 max-w-4xl text-5xl text-tinta-900 sm:text-6xl lg:text-7xl"
          />
          <Revelar demora={200}>
            <p className="mt-7 max-w-2xl text-lg leading-relaxed text-slate-600">
              {bajada}
            </p>
          </Revelar>
          <Revelar demora={320}>
            <p className="mt-8 inline-flex items-center gap-3 rounded-full border border-acento-500 bg-acento-100 px-5 py-2.5 text-sm text-tinta-900">
              <span className="size-2 animate-pulse rounded-full bg-acento-700" />
              <span>
                <strong className="font-semibold">Prototipo.</strong> Los
                locales, promociones y números de esta página son de ejemplo.
                MODO NORTE+ es una propuesta en desarrollo.
              </span>
            </p>
          </Revelar>
        </div>
        <div className="mx-auto max-w-7xl px-5 pb-28 sm:px-8">{children}</div>
      </main>
      <Pie />
    </>
  );
}
