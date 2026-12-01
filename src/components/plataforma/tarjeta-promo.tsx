import { cn } from "@/lib/cn";
import type { Promocion } from "@/lib/ejemplos";

/** Tarjeta de una promoción, con forma de cupón: el sello gira al pasar. */
export function TarjetaPromo({
  promo,
  className,
}: {
  promo: Pick<Promocion, "local" | "rubro" | "titulo" | "detalle" | "sello" | "vigencia">;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-3xl border border-tinta-900/10 bg-white p-7 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] transition-all duration-700 ease-[var(--ease-salida)] hover:-translate-y-1.5 hover:shadow-[0_30px_60px_-25px_rgb(5_23_55/0.4)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="volanta pt-2 text-slate-400">{promo.rubro}</p>
        <span className="titulo grid size-20 shrink-0 -rotate-6 place-items-center rounded-full bg-acento-400 px-1 text-center text-xl leading-none text-tinta-950 transition-transform duration-700 ease-[var(--ease-salida)] group-hover:scale-110 group-hover:rotate-6">
          {promo.sello || "—"}
        </span>
      </div>
      <h3 className="titulo mt-4 text-3xl text-tinta-900">
        {promo.titulo || "Título de tu promoción"}
      </h3>
      <p className="mt-3 leading-relaxed text-slate-600">
        {promo.detalle || "Contá en una línea de qué se trata."}
      </p>
      <div className="mt-auto flex items-center justify-between gap-4 border-t border-dashed border-tinta-900/15 pt-5 text-sm">
        <span className="font-medium text-tinta-900">{promo.local}</span>
        <span className="text-slate-500">{promo.vigencia}</span>
      </div>
    </article>
  );
}
