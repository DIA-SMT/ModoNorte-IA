import Link from "next/link";

import { Comparacion } from "@/components/tablero/piezas";
import { formatearNumero, Tarjeta, TituloDeBloque } from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";
import { totalDe, type TramoDeLaSerie } from "@/lib/tablero";

const RUTA = "/negocios/panel/movimiento";

/** Las atenciones de los últimos 7 días, con hoy destacado. Lleva al detalle. */
export function SemanaDelLocal({
  total,
  anterior,
  serie,
}: {
  total: number;
  anterior: number;
  serie: TramoDeLaSerie[];
}) {
  const dias = serie.map(({ corto, nombre, cuenta }) => ({ corto, nombre, valor: totalDe(cuenta) }));
  const maximo = Math.max(1, ...dias.map(({ valor }) => valor));

  return (
    <section aria-labelledby="titulo-semana">
      <TituloDeBloque enlace={{ href: RUTA, texto: "Ver movimiento" }}>
        <span id="titulo-semana">Tu semana</span>
      </TituloDeBloque>
      <Tarjeta>
        <Link href={`${RUTA}?dias=7`} className="block">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-4xl leading-none font-bold text-[#102641] tabular-nums">
              {formatearNumero(total)}
            </span>
            <span className="text-sm text-slate-600">
              {total === 1 ? "atención" : "atenciones"} en 7 días
            </span>
            <Comparacion actual={total} anterior={anterior} />
          </span>
          {/* El detalle de cada día está, con su tabla, en «Movimiento». */}
          <span aria-hidden="true" className="mt-5 flex items-end gap-2">
            {dias.map(({ corto, nombre, valor }, i) => (
              <span key={nombre} className="flex-1 text-center">
                <span className="block text-xs font-semibold text-[#102641] tabular-nums">{valor}</span>
                <span className="mt-1 flex h-16 items-end">
                  <span
                    className={cn(
                      "block min-h-1 w-full rounded-t-md",
                      i === dias.length - 1 ? "bg-[#145ACB]" : "bg-[#145ACB]/30",
                    )}
                    style={{ height: `${(valor / maximo) * 100}%` }}
                  />
                </span>
                <span className="mt-1.5 block text-[11px] whitespace-nowrap text-slate-500">
                  {i === dias.length - 1 ? "Hoy" : corto.split(/\s/)[0]}
                </span>
              </span>
            ))}
          </span>
        </Link>
      </Tarjeta>
    </section>
  );
}
