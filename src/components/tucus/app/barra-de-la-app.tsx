"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/*
  La barra flotante de abajo de la app de Tucus: cuatro secciones y el botón
  de escanear en el medio, como en las billeteras virtuales. Se esconde
  mientras la cámara está abierta y en la espera de la caja, que son pantallas
  de una sola cosa.

  En la computadora (desde `lg`) la barra de abajo no va: las mismas
  secciones van en una barra lateral, `BarraLateral`.
*/

const SIN_BARRA = ["/mis-tucus/escanear", "/mis-tucus/caja/"];

function Icono({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-6"
    >
      {children}
    </svg>
  );
}

function IconoEscanear({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
      <rect x="8" y="8" width="3" height="3" rx=".5" />
      <rect x="13" y="8" width="3" height="3" rx=".5" />
      <rect x="8" y="13" width="3" height="3" rx=".5" />
      <path d="M13 13h3v3" />
    </svg>
  );
}

const SECCIONES = [
  {
    href: "/mis-tucus",
    texto: "Inicio",
    activa: (ruta: string) =>
      ruta === "/mis-tucus" || ruta.startsWith("/mis-tucus/beneficios") || ruta.startsWith("/mis-tucus/cupones"),
    icono: (
      <Icono>
        <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
      </Icono>
    ),
  },
  {
    href: "/mis-tucus/locales",
    texto: "Locales",
    activa: (ruta: string) => ruta.startsWith("/mis-tucus/local"),
    icono: (
      <Icono>
        <path d="M4 9.5 5.5 4h13L20 9.5" />
        <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
        <path d="M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20" />
      </Icono>
    ),
  },
  null,
  {
    href: "/mis-tucus/actividad",
    texto: "Actividad",
    activa: (ruta: string) => ruta.startsWith("/mis-tucus/actividad") || ruta.startsWith("/mis-tucus/movimientos"),
    icono: (
      <Icono>
        <rect x="5" y="3.5" width="14" height="17" rx="2" />
        <path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
      </Icono>
    ),
  },
  {
    href: "/mis-tucus/perfil",
    texto: "Perfil",
    activa: (ruta: string) => ruta.startsWith("/mis-tucus/perfil"),
    icono: (
      <Icono>
        <circle cx="12" cy="8.5" r="3.8" />
        <path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3" />
      </Icono>
    ),
  },
] as const;

export function BarraDeLaApp() {
  const ruta = usePathname();
  if (SIN_BARRA.some((r) => ruta.startsWith(r))) return null;

  return (
    <nav
      aria-label="Secciones de Tucus"
      data-barra-inferior=""
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="flex items-center justify-between rounded-[28px] border border-white/70 bg-white/85 px-2 py-1.5 shadow-[0_12px_32px_-12px_rgb(16_38_65/0.45)] backdrop-blur-xl">
        {SECCIONES.map((s) =>
          s === null ? (
            <li key="escanear" className="-mt-7">
              <Link
                href="/mis-tucus/escanear"
                aria-label="Escanear el QR de una caja"
                className="grid size-[60px] place-items-center rounded-full border-4 border-white bg-[#F5D90A] text-[#102641] shadow-[0_10px_24px_-8px_rgb(192_149_3/0.9)] transition-transform active:scale-95"
              >
                <IconoEscanear className="size-7" />
              </Link>
            </li>
          ) : (
            <li key={s.href} className="flex-1">
              <Link
                href={s.href}
                aria-current={s.activa(ruta) ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium transition-colors",
                  s.activa(ruta) ? "text-[#102641]" : "text-slate-500 hover:text-[#102641]",
                )}
              >
                {s.icono}
                {s.texto}
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

/** Las secciones en una columna a la izquierda, para la computadora. */
export function BarraLateral() {
  const ruta = usePathname();
  const escaneando = ruta.startsWith("/mis-tucus/escanear") || ruta.startsWith("/mis-tucus/caja/");

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6 lg:flex">
      <Link href="/mis-tucus" className="flex items-center gap-3 px-2">
        <Image src="/tucus/icono-192.png" alt="" width={44} height={44} className="size-11 rounded-xl" />
        <span>
          <span className="block font-[Georgia,'Times_New_Roman',serif] text-2xl leading-none font-bold tracking-wide text-[#102641]">
            TUCUS
          </span>
          <span className="mt-1 block text-xs text-slate-500">Mercado del Norte</span>
        </span>
      </Link>

      <Link
        href="/mis-tucus/escanear"
        aria-current={escaneando ? "page" : undefined}
        className="mt-8 flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#F5D90A] font-semibold text-[#102641] transition-colors hover:bg-[#E6CB06]"
      >
        <IconoEscanear className="size-5" />
        Escanear
      </Link>

      <nav aria-label="Secciones de Tucus" className="mt-6">
        <ul className="space-y-1">
          {SECCIONES.map((s) =>
            s === null ? null : (
              <li key={s.href}>
                <Link
                  href={s.href}
                  aria-current={s.activa(ruta) ? "page" : undefined}
                  className={cn(
                    "flex h-12 items-center gap-3 rounded-2xl px-3 font-medium transition-colors",
                    s.activa(ruta)
                      ? "bg-[#145ACB]/10 text-[#145ACB]"
                      : "text-slate-600 hover:bg-slate-100 hover:text-[#102641]",
                  )}
                >
                  {s.icono}
                  {s.texto}
                </Link>
              </li>
            ),
          )}
        </ul>
      </nav>

      <Link
        href="/"
        className="mt-auto flex h-11 items-center gap-2 rounded-2xl px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#102641]"
      >
        <span aria-hidden="true">←</span> Volver al sitio del Mercado
      </Link>
    </aside>
  );
}
