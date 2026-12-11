import type { ReactNode } from "react";

import { Encabezado } from "@/components/sitio/encabezado";
import { Pie } from "@/components/sitio/pie";

interface Props {
  volanta: string;
  titulo: string;
  children: ReactNode;
  /** Los botones: reintentar, volver al inicio. */
  acciones: ReactNode;
}

/**
 * Una página que sólo dice algo: «no encontramos esa página», «algo falló».
 *
 * Lleva el encabezado y el pie del sitio para que quien cae acá siga estando
 * en el Mercado del Norte y tenga por dónde salir, y no la pantalla en blanco
 * con texto negro que Next muestra por defecto.
 *
 * No tiene `"use client"` ni usa nada de servidor: la usan `not-found.tsx`
 * (de servidor) y `error.tsx` (que tiene que ser de cliente).
 */
export function PaginaDeAviso({ volanta, titulo, children, acciones }: Props) {
  return (
    <>
      <Encabezado solido />
      <main className="bg-papel-50 pt-16 sm:pt-[4.5rem]">
        <div className="mx-auto flex min-h-[60vh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8 sm:py-28">
          <p className="volanta text-municipal-600">{volanta}</p>
          <h1 className="titulo mt-5 text-4xl text-tinta-900 sm:text-5xl">
            {titulo}
          </h1>
          <div className="mt-6 max-w-xl space-y-4 text-lg leading-relaxed text-slate-600">
            {children}
          </div>
          <div className="mt-9 flex flex-wrap gap-3">{acciones}</div>
        </div>
      </main>
      <Pie />
    </>
  );
}
