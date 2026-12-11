import type { ReactNode } from "react";

import {
  IconoCruzCirculo,
  IconoReloj,
  IconoTilde,
} from "@/components/ui/iconos";
import { cn } from "@/lib/cn";

export type TonoDeResultado = "exito" | "error" | "espera";

const ESTILOS: Record<
  TonoDeResultado,
  { caja: string; medalla: string; titulo: string }
> = {
  exito: {
    caja: "border-emerald-300 bg-emerald-50",
    medalla: "bg-emerald-600 text-white",
    titulo: "text-emerald-950",
  },
  error: {
    caja: "border-red-300 bg-red-50",
    medalla: "bg-red-600 text-white",
    titulo: "text-red-950",
  },
  espera: {
    caja: "border-slate-300 bg-white",
    medalla: "bg-slate-200 text-slate-700",
    titulo: "text-tinta-900",
  },
};

const ICONOS = {
  exito: IconoTilde,
  error: IconoCruzCirculo,
  espera: IconoReloj,
} as const;

interface Props {
  tono: TonoDeResultado;
  titulo: string;
  children?: ReactNode;
  className?: string;
}

/**
 * Cómo salió, para leerlo de un vistazo y de pie.
 *
 * Lo usan las dos pantallas del mostrador —la del vecino y la del comercio—,
 * donde nadie se pone a leer: hay que saber si salió bien o mal con sólo
 * mirar. Por eso el resultado se dice de tres formas a la vez y no sólo con
 * color: el **ícono** (tilde, cruz o reloj), el **color** de la caja y el
 * **título**, que lo dice con palabras.
 *
 * El éxito entra con un golpe de sello. Con `prefers-reduced-motion` la regla
 * general de `globals.css` lo deja quieto.
 *
 * El error se anuncia (`role="alert"`); lo demás es `status`.
 */
export function Resultado({ tono, titulo, children, className }: Props) {
  const estilos = ESTILOS[tono];
  const Icono = ICONOS[tono];

  return (
    <div
      role={tono === "error" ? "alert" : "status"}
      className={cn(
        "rounded-3xl border-2 px-5 py-6 text-center",
        estilos.caja,
        className,
      )}
    >
      <span
        className={cn(
          "mx-auto grid size-16 place-items-center rounded-full",
          estilos.medalla,
        )}
        style={
          tono === "exito"
            ? { animation: "sellar 0.55s var(--ease-salida) both" }
            : undefined
        }
      >
        <Icono className="size-9" strokeWidth={2.5} />
      </span>
      <p className={cn("titulo mt-4 text-3xl", estilos.titulo)}>{titulo}</p>
      {children && (
        <div className="mt-2 space-y-1 leading-relaxed text-slate-700">
          {children}
        </div>
      )}
    </div>
  );
}
