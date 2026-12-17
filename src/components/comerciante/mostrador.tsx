import Image from "next/image";
import type { ReactNode } from "react";

import { colorDeLocal, iniciales } from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";

/*
  Las piezas de las pantallas del mostrador (la caja y «Canjear»), con el
  lenguaje de la app de Tucus del vecino: tarjetas blancas de radio grande,
  azul #145ACB para lo que se toca, verde para lo que salió bien.
*/

/** El botón grande y azul de cada pantalla. */
export const BOTON_PRINCIPAL =
  "flex h-14 w-full items-center justify-center rounded-2xl bg-[#145ACB] text-lg font-semibold text-white transition-colors hover:bg-[#0F4BAE] active:scale-[0.99] disabled:bg-slate-300";

/** El de al lado: blanco, con el texto azul. */
export const BOTON_SECUNDARIO =
  "flex h-12 w-full items-center justify-center rounded-2xl bg-[#145ACB]/10 font-semibold text-[#145ACB] transition-colors hover:bg-[#145ACB]/15";

/** El contenido de cada pantalla: con margen en el celular, a lo ancho en la computadora. */
export const CONTENIDO = "px-5 lg:px-0";

/** Las iniciales de una persona en un círculo de color, siempre el mismo para la misma persona. */
export function Avatar({ id, nombre, className }: { id: string; nombre: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: colorDeLocal(id) }}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full text-base font-bold text-white", className)}
    >
      {iniciales(nombre)}
    </span>
  );
}

/** Un aviso de una línea o dos: algo salió bien, o hay que corregir algo. */
export function Aviso({
  tono,
  titulo,
  children,
  className,
}: {
  tono: "exito" | "advertencia";
  titulo?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tono === "advertencia" ? "alert" : "status"}
      className={cn(
        "rounded-[18px] px-5 py-4 text-sm leading-relaxed",
        tono === "exito" ? "bg-[#EAF7F3] text-[#0b3d2e]" : "bg-amber-50 text-amber-900",
        className,
      )}
    >
      {titulo && <p className="font-semibold">{titulo}</p>}
      {children}
    </div>
  );
}

/**
 * Cómo salió una carga o un canje, para leerlo de un vistazo y de pie: el
 * dibujo, el color y el título lo dicen a la vez. El éxito lleva al Tucu
 * sonriente, como lo ve el cliente en su celular.
 */
export function ResultadoEnMostrador({
  tono,
  titulo,
  conTucu = true,
  children,
}: {
  tono: "exito" | "error";
  titulo: string;
  /** El éxito con el Tucu (cargas de Tucus) o con un tilde (canjes de cupones). */
  conTucu?: boolean;
  children?: ReactNode;
}) {
  const exito = tono === "exito";
  return (
    <section
      role={exito ? "status" : "alert"}
      className={cn(
        "rounded-[28px] px-6 py-8 text-center",
        exito ? "bg-[#EAF7F3] ring-1 ring-[#087350]/20" : "bg-rose-50 ring-1 ring-rose-700/15",
      )}
    >
      {exito && !conTucu ? (
        <span
          aria-hidden="true"
          className="mx-auto grid size-16 place-items-center rounded-full bg-[#087350] text-white"
          style={{ animation: "sellar 0.55s var(--ease-salida) both" }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="size-8">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </span>
      ) : exito ? (
        <Image
          src="/tucus/tucus-cara.webp"
          alt=""
          width={96}
          height={96}
          className="mx-auto size-20 drop-shadow-md"
          style={{ animation: "sellar 0.55s var(--ease-salida) both" }}
        />
      ) : (
        <span aria-hidden="true" className="mx-auto grid size-16 place-items-center rounded-full bg-rose-600 text-white">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="size-8">
            <path d="M7 7l10 10M17 7 7 17" />
          </svg>
        </span>
      )}
      <p className={cn("mt-4 text-3xl leading-tight font-bold", exito ? "text-[#0b3d2e]" : "text-rose-950")}>
        {titulo}
      </p>
      {children && (
        <div className={cn("mt-3 space-y-1 leading-relaxed", exito ? "text-[#0b3d2e]/85" : "text-rose-900/85")}>
          {children}
        </div>
      )}
    </section>
  );
}
