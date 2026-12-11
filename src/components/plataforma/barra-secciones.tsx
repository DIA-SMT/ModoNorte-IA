import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Las cuatro puertas de MODO NORTE+, en el orden en que se muestran. */
const SECCIONES = [
  { clave: "beneficios", href: "/beneficios", texto: "Beneficios" },
  { clave: "locales", href: "/locales", texto: "Locales" },
  { clave: "negocios", href: "/negocios", texto: "Negocios" },
  { clave: "datos", href: "/datos", texto: "Datos" },
] as const;

export type Seccion = (typeof SECCIONES)[number]["clave"];

interface Props {
  /**
   * La sección que se marca como actual. `null` cuando la página no es de
   * ninguna de las cuatro —el panel municipal—: la barra se muestra igual,
   * para poder ir a ellas, sin marca.
   */
  actual: Seccion | null;
  /** El estado de sesión, ya armado. Ver `CascaronPlataforma`. */
  sesion?: ReactNode;
}

/**
 * Barra de secciones de MODO NORTE+, debajo del encabezado del sitio.
 *
 * El encabezado es el del Mercado —la historia, el edificio— y lleva un solo
 * botón hacia la plataforma. Una vez adentro hace falta moverse entre sus
 * partes y saber en cuál se está: eso es esta barra.
 *
 * En el celular las cuatro secciones y la sesión no entran en un renglón: la
 * sesión va en un renglón propio, arriba, y las secciones debajo a todo el
 * ancho. Si aun así no entraran, la lista se desliza sola (`overflow-x-auto`)
 * y la página no gana scroll horizontal.
 *
 * Es un componente de servidor sin estado: la sección actual la dice la página.
 */
export function BarraDeSecciones({ actual, sesion }: Props) {
  return (
    <div className="border-b border-tinta-900/10">
      <div className="mx-auto flex max-w-7xl flex-col px-5 sm:flex-row sm:items-center sm:gap-6 sm:px-8">
        <p className="volanta hidden shrink-0 text-tinta-900 lg:block">
          MODO NORTE+
        </p>

        <nav
          aria-label="Secciones de MODO NORTE+"
          // El margen negativo deja que la lista llegue hasta el borde izquierdo
          // de la pantalla al deslizarla. La máscara la desvanece a la derecha:
          // sin barra de scroll a la vista, es lo que avisa que hay más.
          className="-ml-5 min-w-0 flex-1 overflow-x-auto pr-6 pl-5 [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)] [scrollbar-width:none] sm:ml-0 sm:px-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex w-max items-center gap-1">
            {SECCIONES.map((seccion) => {
              const esActual = seccion.clave === actual;
              return (
                <li key={seccion.clave}>
                  <Link
                    href={seccion.href}
                    aria-current={esActual ? "page" : undefined}
                    className={cn(
                      "relative block px-3 py-4 text-sm font-medium whitespace-nowrap transition-colors duration-300 -outline-offset-2",
                      esActual
                        ? "text-tinta-900"
                        : "text-slate-500 hover:text-tinta-900",
                    )}
                  >
                    {seccion.texto}
                    {/* La marca de «estás acá» no depende sólo del color:
                        es una raya, además del tono más oscuro. */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-municipal-500 transition-transform duration-500 ease-[var(--ease-salida)]",
                        esActual ? "scale-x-100" : "scale-x-0",
                      )}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {sesion && (
          <div className="order-first flex shrink-0 items-center justify-end gap-1 border-b border-tinta-900/5 py-1 text-sm sm:order-none sm:gap-2 sm:border-0 sm:py-0">
            {sesion}
          </div>
        )}
      </div>
    </div>
  );
}
