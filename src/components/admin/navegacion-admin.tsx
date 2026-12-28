"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";

const BASE = "/admin";

const PESTANIAS: ReadonlyArray<{ href: string; texto: string }> = [
  { href: BASE, texto: "Resumen" },
  { href: `${BASE}/datos`, texto: "Datos" },
  { href: `${BASE}/postulaciones`, texto: "Postulaciones" },
  { href: `${BASE}/comercios`, texto: "Comercios" },
  { href: `${BASE}/revisiones`, texto: "Revisiones" },
  { href: `${BASE}/cuentas`, texto: "Cuentas" },
  { href: `${BASE}/cupones`, texto: "Cupones" },
  { href: `${BASE}/canjes`, texto: "Canjes" },
  { href: `${BASE}/tucus`, texto: "Tucus" },
  { href: `${BASE}/qr-alta`, texto: "QR de alta" },
  { href: `${BASE}/actividad`, texto: "Actividad" },
];

interface Props {
  /** Postulaciones esperando respuesta. Si hay, «Postulaciones» lo dice. */
  postulaciones: number;
  /** Altas esperando revisión. Si hay, «Comercios» lo dice. */
  pendientes: number;
  /** Cambios de fichas esperando a una persona. Si hay, «Revisiones» lo dice. */
  cambios: number;
}

/**
 * Las pestañas del panel municipal.
 *
 * El mismo dibujo que las del panel del comerciante (`NavegacionPanel`), para
 * que las dos herramientas se sientan parte de lo mismo. En el celular las
 * once no entran en un renglón: la lista se desliza sola y la página no gana
 * scroll horizontal.
 *
 * El número de lo que espera va escrito, no sólo como un punto de color:
 * es lo que el personal viene a buscar.
 *
 * Es de cliente sólo para saber la ruta actual; sin JavaScript se ven y andan
 * igual, sin la marca.
 */
export function NavegacionAdmin({ postulaciones, pendientes, cambios }: Props) {
  const ruta = usePathname();

  return (
    <nav
      aria-label="Secciones de la administración"
      className="-mx-5 overflow-x-auto border-b border-tinta-900/10 px-5 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      <ul className="-ml-3 flex w-max items-center gap-1">
        {PESTANIAS.map((pestania) => {
          // «Resumen» es la raíz: con `startsWith` quedaría marcada siempre.
          const actual =
            pestania.href === BASE
              ? ruta === BASE
              : ruta === pestania.href || ruta.startsWith(`${pestania.href}/`);
          const aviso =
            pestania.href === `${BASE}/comercios`
              ? { cuantos: pendientes, uno: "alta pendiente", varios: "altas pendientes" }
              : pestania.href === `${BASE}/revisiones`
                ? { cuantos: cambios, uno: "cambio para revisar", varios: "cambios para revisar" }
                : pestania.href === `${BASE}/postulaciones`
                  ? { cuantos: postulaciones, uno: "postulación para revisar", varios: "postulaciones para revisar" }
                  : null;

          return (
            <li key={pestania.href}>
              <Link
                href={pestania.href}
                aria-current={actual ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-2 px-3 py-4 text-sm font-medium whitespace-nowrap transition-colors duration-300 -outline-offset-2",
                  actual
                    ? "text-tinta-900"
                    : "text-slate-500 hover:text-tinta-900",
                )}
              >
                {pestania.texto}
                {aviso !== null && aviso.cuantos > 0 && (
                  <span className="rounded-full bg-acento-400 px-2 py-0.5 text-xs font-semibold text-tinta-950 tabular-nums">
                    {aviso.cuantos}
                    <span className="sr-only">
                      {" "}
                      {aviso.cuantos === 1 ? aviso.uno : aviso.varios}
                    </span>
                  </span>
                )}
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
