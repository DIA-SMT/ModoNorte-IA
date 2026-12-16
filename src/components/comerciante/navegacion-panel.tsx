"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { IconoQr } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";

const BASE = "/negocios/panel";

/**
 * «Canjear» va segunda y destacada —con ícono y en azul— porque es lo que más
 * se usa: el resto del panel se visita cada tanto, y esto, cada vez que un
 * vecino llega al mostrador. Tiene que encontrarse sin leer.
 */
const PESTANIAS: ReadonlyArray<{
  href: string;
  texto: string;
  destacada?: boolean;
}> = [
  { href: BASE, texto: "Resumen" },
  { href: `${BASE}/canjear`, texto: "Canjear", destacada: true },
  { href: `${BASE}/caja`, texto: "Caja · Tucus" },
  { href: `${BASE}/tucus`, texto: "Regla y QR" },
  { href: `${BASE}/cupones`, texto: "Cupones" },
  { href: `${BASE}/canjes`, texto: "Canjes" },
  { href: `${BASE}/local`, texto: "Mi local" },
];

/**
 * Las pestañas del panel del comerciante.
 *
 * Tienen el mismo dibujo que la barra de secciones de MODO NORTE+ —texto que
 * se oscurece y una raya azul debajo de la actual—, un escalón más abajo: la
 * barra dice en qué parte de la plataforma se está, y esto, en qué parte del
 * panel.
 *
 * Es de cliente sólo para saber la ruta actual; sin JavaScript se ven y andan
 * igual, sin la marca.
 */
export function NavegacionPanel() {
  const ruta = usePathname();

  return (
    <nav
      aria-label="Secciones del panel"
      className="-mx-5 overflow-x-auto border-b border-tinta-900/10 px-5 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      <ul className="-ml-3 flex w-max items-center gap-1">
        {PESTANIAS.map((pestania) => {
          // «Resumen» es la raíz del panel: con `startsWith` quedaría marcada
          // en todas las páginas.
          const actual =
            pestania.href === BASE
              ? ruta === BASE
              : ruta === pestania.href || ruta.startsWith(`${pestania.href}/`);

          return (
            <li key={pestania.href}>
              <Link
                href={pestania.href}
                aria-current={actual ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-1.5 px-3 py-4 text-sm font-medium whitespace-nowrap transition-colors duration-300 -outline-offset-2",
                  pestania.destacada
                    ? "font-semibold text-municipal-600 hover:text-municipal-700"
                    : actual
                      ? "text-tinta-900"
                      : "text-slate-500 hover:text-tinta-900",
                )}
              >
                {pestania.destacada && <IconoQr className="size-4" />}
                {pestania.texto}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-municipal-500 transition-transform duration-500 ease-[var(--ease-salida)]",
                    actual ? "scale-x-100" : "scale-x-0",
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
