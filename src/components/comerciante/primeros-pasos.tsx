import Link from "next/link";

import { Tarjeta, TituloDeBloque } from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";

const BASE = "/negocios/panel";

/**
 * Lo que un local recién aprobado tiene que hacer una sola vez, en orden. Lo
 * hecho queda tildado y, con todo hecho, la tarjeta no vuelve a aparecer.
 */
export function PrimerosPasos({
  conHorarios,
  publico,
  cargo,
  regla,
}: {
  conHorarios: boolean;
  /** Alguna vez publicó un cupón. */
  publico: boolean;
  /** Alguna vez cargó una compra o una visita. */
  cargo: boolean;
  /** Lo que da hoy el local: «1 Tucu cada $1.000». */
  regla: string;
}) {
  const pasos = [
    {
      hecho: conHorarios,
      href: `${BASE}/local`,
      titulo: "Completá la ficha",
      detalle: "Sumá los horarios y, si tenés, el logo y una foto.",
    },
    {
      hecho: publico,
      href: `${BASE}/cupones/nuevo`,
      titulo: "Publicá tu primer beneficio",
      detalle: "Los de regalo aparecen en Beneficios, en el sitio del Mercado.",
    },
    {
      hecho: cargo,
      href: `${BASE}/tucus`,
      titulo: "Imprimí el QR y cargá los primeros Tucus",
      detalle: `Hoy das ${regla}. Ahí mismo lo podés cambiar.`,
    },
  ];
  const hechos = pasos.filter(({ hecho }) => hecho).length;
  if (hechos === pasos.length) return null;
  const siguiente = pasos.findIndex(({ hecho }) => !hecho);

  return (
    <section aria-labelledby="titulo-pasos">
      <TituloDeBloque>
        <span id="titulo-pasos">Primeros pasos</span>
        <span className="text-sm font-medium text-slate-500">
          {hechos} de {pasos.length}
        </span>
      </TituloDeBloque>
      <Tarjeta className="overflow-hidden p-0">
        <ol className="divide-y divide-[#145ACB]/10">
          {pasos.map(({ hecho, href, titulo, detalle }, i) => {
            const contenido = (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                    hecho && "bg-[#EAF7F3] text-[#087350]",
                    !hecho && i === siguiente && "bg-[#F5D90A] text-[#102641]",
                    !hecho && i !== siguiente && "vidrio-hundido text-slate-600",
                  )}
                >
                  {hecho ? "✓" : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-semibold", hecho ? "text-slate-500" : "text-[#102641]")}>
                    {titulo}
                    {hecho && <span className="sr-only"> (hecho)</span>}
                  </span>
                  {!hecho && <span className="block text-sm text-slate-500">{detalle}</span>}
                </span>
              </>
            );
            return (
              <li key={href}>
                {hecho ? (
                  <div className="flex min-h-14 items-center gap-3 px-4 py-3">{contenido}</div>
                ) : (
                  <Link
                    href={href}
                    className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-[#145ACB]/5"
                  >
                    {contenido}
                    <span aria-hidden="true" className="text-xl text-slate-400">
                      ›
                    </span>
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </Tarjeta>
    </section>
  );
}
