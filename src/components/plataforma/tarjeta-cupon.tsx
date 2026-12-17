import Link from "next/link";

import { cn } from "@/lib/cn";
import type { ComercioEnTarjeta, CuponPublico } from "@/lib/consultas-publicas";
import { cuposSiSonPocos } from "@/lib/cupones";
import { RUBROS } from "@/lib/etiquetas";
import { textoHasta } from "@/lib/fechas";

/**
 * Cuándo vale, en una línea: lo que escribió el comerciante («Lunes a jueves,
 * de 15 a 18 h») o, si no escribió nada, hasta qué día.
 */
function vigenciaCorta(cupon: CuponPublico, ahora: Date): string {
  return cupon.diasYHorarios?.trim() || textoHasta(cupon.vigenteHasta, ahora);
}

/**
 * Tarjeta de un cupón de la base: el sello amarillo que gira y la línea
 * punteada de cupón abajo. Es también la vista previa del panel del
 * comerciante (src/components/comerciante/formulario-cupon.tsx), para que lo
 * que ve quien arma el cupón sea exactamente lo que va a ver el vecino. Por
 * eso no puede importar nada que sólo exista en el servidor: de
 * `consultas-publicas` trae nada más que tipos.
 *
 * Toda la tarjeta lleva al detalle, pero el enlace es sólo el título: su
 * `::after` se estira hasta cubrirla. Así un lector de pantalla anuncia «Pizza
 * de parado, enlace» y no la tarjeta entera leída de corrido, y el foco del
 * teclado se dibuja alrededor de la tarjeta completa.
 *
 * `comercio` es opcional: en la página de un local todos los cupones son de
 * ese local y repetirlo en cada tarjeta sobra.
 */
export function TarjetaCupon({
  cupon,
  comercio,
  ahora,
  className,
}: {
  cupon: CuponPublico;
  comercio?: ComercioEnTarjeta;
  /** El instante del render, el mismo para toda la grilla. */
  ahora: Date;
  className?: string;
}) {
  const quedan = cuposSiSonPocos(cupon);

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col rounded-3xl border border-tinta-900/10 bg-white p-7 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] transition-all duration-700 ease-[var(--ease-salida)] hover:-translate-y-1.5 hover:shadow-[0_30px_60px_-25px_rgb(5_23_55/0.4)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-municipal-500",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="volanta pt-2 text-slate-500">
          {comercio ? RUBROS[comercio.rubro] : "Beneficio"}
          {comercio?.esEjemplo && (
            <span className="text-acento-700"> · Ejemplo</span>
          )}
        </p>
        <span className="titulo grid size-20 shrink-0 -rotate-6 place-items-center rounded-full bg-acento-400 px-1 text-center text-xl leading-none break-words text-tinta-950 transition-transform duration-700 ease-[var(--ease-salida)] group-hover:scale-110 group-hover:rotate-6">
          {cupon.sello}
        </span>
      </div>

      <h3 className="titulo mt-4 text-3xl text-tinta-900">
        <Link
          href={`/beneficios/${cupon.id}`}
          className="outline-none after:absolute after:inset-0 after:rounded-3xl"
        >
          {cupon.titulo}
        </Link>
      </h3>
      <p className="mt-3 leading-relaxed text-slate-600">{cupon.detalle}</p>

      {(quedan !== null || cupon.tucusPorCanje) && (
        <p className="mt-4 flex flex-wrap gap-2">
          {cupon.tucusPorCanje && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-municipal-50 px-3 py-1 text-xs font-semibold text-municipal-800">
              Se canjea con {cupon.tucusPorCanje.toLocaleString("es-AR")} Tucus
            </span>
          )}
          {quedan !== null && (
            <span className="inline-flex items-center gap-2 rounded-full bg-acento-100 px-3 py-1 text-xs font-semibold text-tinta-900">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-acento-700"
              />
              {quedan === 1 ? "Queda 1" : `Quedan ${quedan}`}
            </span>
          )}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-dashed border-tinta-900/15 pt-5 text-sm">
        {comercio && (
          <span className="font-medium text-tinta-900">{comercio.nombre}</span>
        )}
        <span className="text-slate-500">{vigenciaCorta(cupon, ahora)}</span>
      </div>
    </article>
  );
}
