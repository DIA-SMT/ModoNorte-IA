import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/*
  Los beneficios y los cupones dentro de la app de Tucus, con su dibujo:
  hojas de vidrio y el «sello» del cupón en el amarillo de la
  Municipalidad, como una estampilla.

  Son las mismas reglas y los mismos datos que las páginas del sitio
  (/beneficios y /mis-cupones); cambia sólo dónde se ven, para que quien usa
  la app no salga de ella.
*/

/**
 * El sello del cupón («2x1», «-20%»): un círculo amarillo un poco girado.
 *
 * El texto lo escribe el comerciante: si trae una palabra larga la letra baja
 * un escalón y el círculo se estira, para que nunca se salga.
 */
export function Sello({
  children: texto,
  apagado = false,
  grande = false,
}: {
  children: string;
  apagado?: boolean;
  grande?: boolean;
}) {
  const larga = Math.max(...texto.split(/\s+/).map((palabra) => palabra.length)) > 5;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 -rotate-6 place-items-center rounded-full px-2 text-center leading-none font-extrabold break-words text-[#102641]",
        grande ? "h-24 min-w-24" : "h-14 min-w-14",
        grande ? (larga ? "text-lg" : "text-2xl") : larga ? "text-xs" : "text-sm",
        apagado ? "bg-slate-200 text-slate-500" : "bg-[#F5D90A] shadow-[0_6px_16px_-8px_rgb(192_149_3/0.9)]",
      )}
    >
      {texto}
    </span>
  );
}

/** Una fila de cupón o beneficio: el sello, el título, el local y un dato. */
export function FilaDeCupon({
  href,
  sello,
  titulo,
  local,
  dato,
  etiqueta,
  apagado = false,
  destacado = false,
}: {
  href: string;
  sello: string;
  titulo: string;
  local: string;
  dato: ReactNode;
  etiqueta?: { texto: string; tono: "azul" | "verde" | "gris" };
  apagado?: boolean;
  destacado?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          "flex items-center gap-4 vidrio rounded-3xl p-4 transition-transform active:scale-[0.99]",
          destacado && "ring-2 ring-[#145ACB]",
        )}
      >
        <Sello apagado={apagado}>{sello}</Sello>
        <span className="min-w-0 flex-1">
          {etiqueta && (
            <span
              className={cn(
                "mb-1 inline-block rounded-full px-2 py-1 text-xs font-semibold",
                etiqueta.tono === "azul" && "bg-[#145ACB]/10 text-[#145ACB]",
                etiqueta.tono === "verde" && "bg-[#EAF7F3] text-[#087350]",
                etiqueta.tono === "gris" && "bg-slate-100 text-slate-600",
              )}
            >
              {etiqueta.texto}
            </span>
          )}
          <span className="line-clamp-2 block leading-snug font-semibold text-[#102641]">{titulo}</span>
          <span className="block truncate text-sm text-slate-500">{local}</span>
          <span className="mt-1 block text-sm text-slate-500">{dato}</span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-slate-300">›</span>
      </Link>
    </li>
  );
}
