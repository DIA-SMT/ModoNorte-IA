import type { ReactNode } from "react";

import { NumeroVivo } from "@/components/tablero/numero-vivo";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

/**
 * Piezas chicas que comparten las páginas del panel municipal. Son de
 * servidor y no tienen estado.
 */

/** El estilo de los enlaces dentro de un texto o una tabla. */
export const ENLACE =
  "font-medium text-municipal-600 underline decoration-municipal-600/30 underline-offset-4 transition-colors duration-300 hover:text-municipal-700";

/** El título de una página del panel, con su bajada y, a la derecha, lo que
 *  la página quiera poner (un botón, un contador). */
export function EncabezadoDePagina({
  titulo,
  bajada,
  accion,
}: {
  titulo: string;
  bajada?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="titulo text-3xl text-tinta-900 sm:text-4xl">{titulo}</h1>
        {bajada && (
          <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
            {bajada}
          </p>
        )}
      </div>
      {accion}
    </div>
  );
}

/** Un número grande con su rótulo. Va adentro de un `<dl>` en grilla. */
export function Cifra({
  rotulo,
  valor,
  nota,
}: {
  rotulo: string;
  valor: number;
  nota?: ReactNode;
}) {
  return (
    <div className="bg-white p-6 sm:p-7">
      <dt className="text-sm text-slate-500">{rotulo}</dt>
      <dd className="titulo mt-3 text-5xl text-tinta-900 tabular-nums">
        <NumeroVivo valor={valor} />
      </dd>
      {nota && <p className="mt-2 text-sm text-slate-500">{nota}</p>}
    </div>
  );
}

/** La grilla de `Cifra`: celdas blancas separadas por una línea fina. */
export function GrillaDeCifras({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <dl
      className={cn(
        "grid gap-px overflow-hidden rounded-3xl bg-tinta-900/10 ring-1 ring-tinta-900/10",
        className,
      )}
    >
      {children}
    </dl>
  );
}

/** Un dato con su rótulo, para las fichas. «—» cuando no hay valor: el lugar
 *  vacío no dice si falta el dato o si falló la pantalla. */
export function Dato({
  rotulo,
  children,
  className,
}: {
  rotulo: string;
  children: ReactNode;
  className?: string;
}) {
  const vacio = children === null || children === undefined || children === "";

  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
        {rotulo}
      </dt>
      <dd className="mt-1 break-words text-tinta-900">
        {vacio ? <span className="text-slate-400">—</span> : children}
      </dd>
    </div>
  );
}

/** Una sección de una ficha: recuadro blanco con título. */
export function Seccion({
  titulo,
  nota,
  children,
  className,
}: {
  titulo: string;
  nota?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-7",
        className,
      )}
    >
      <h2 className="titulo text-xl text-tinta-900">{titulo}</h2>
      {nota && <p className="mt-1 text-sm text-slate-500">{nota}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/**
 * La marca de «esto lo cargó el seed».
 *
 * Va en cada lugar donde aparece un comercio de ejemplo, también acá adentro:
 * quien revisa altas tiene que saber de un vistazo que «Local 33» no es un
 * comerciante esperando respuesta.
 */
export function MarcaDeEjemplo() {
  return (
    <Badge tono="amarillo" tamanio="sm">
      Ejemplo
    </Badge>
  );
}

/**
 * El recuadro de una `Tabla`.
 *
 * `Tabla` trae un margen negativo en el celular para llegar de borde a borde
 * adentro de una tarjeta con relleno; este marco le da ese relleno, y el
 * `overflow-hidden` hace que las esquinas redondeadas recorten la cabecera.
 * El scroll horizontal queda adentro de la tabla: la página no se mueve.
 */
export function MarcoDeTabla({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-tinta-900/10 bg-white px-4 sm:px-0">
      {children}
    </div>
  );
}
