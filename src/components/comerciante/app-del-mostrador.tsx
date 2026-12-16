"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/*
  El mostrador en el celular, como una app: una barra arriba con el nombre del
  local y pestañas abajo, con lo que se usa parado frente a un cliente —la
  caja de Tucus y el canje de cupones— a un toque. El resto del panel (la
  ficha, los cupones, los números) queda en «Panel».

  Desde 1024 px no va nada de esto: el mostrador usa el marco del sitio, como
  el resto del panel.
*/

const BASE = "/negocios/panel";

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

const PESTANIAS = [
  {
    href: `${BASE}/caja`,
    texto: "Caja",
    icono: (
      <Icono>
        <rect x="3.5" y="9" width="17" height="11" rx="2" />
        <path d="M7 9V5.5A1.5 1.5 0 0 1 8.5 4h7A1.5 1.5 0 0 1 17 5.5V9M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h9" />
      </Icono>
    ),
  },
  {
    href: `${BASE}/canjear`,
    texto: "Canjear",
    icono: (
      <Icono>
        <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 12h8" />
      </Icono>
    ),
  },
  {
    href: `${BASE}/tucus`,
    texto: "Regla y QR",
    icono: (
      <Icono>
        <rect x="4" y="4" width="6" height="6" rx="1" />
        <rect x="14" y="4" width="6" height="6" rx="1" />
        <rect x="4" y="14" width="6" height="6" rx="1" />
        <path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 20h1M20 14v1" />
      </Icono>
    ),
  },
  {
    href: BASE,
    texto: "Panel",
    icono: (
      <Icono>
        <rect x="4" y="4" width="7" height="7" rx="1.5" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" />
      </Icono>
    ),
  },
] as const;

/** La barra de arriba, en el celular: el local y la vuelta al panel. */
export function BarraDelMostrador({ local }: { local: string }) {
  return (
    <header className="sticky top-0 z-30 bg-[#145ACB] pt-[env(safe-area-inset-top)] text-white lg:hidden">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-2">
        <Link
          href={BASE}
          aria-label="Volver al panel del local"
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base leading-tight font-semibold">{local}</p>
          <p className="text-xs text-white/75">Mostrador · MODO NORTE+</p>
        </div>
      </div>
    </header>
  );
}

/**
 * Las pestañas de abajo, en el celular. Mientras se le carga a un cliente
 * (`?cliente=`) no van: el teclado y el botón de confirmar necesitan la
 * pantalla, y para salir está «Volver a la caja».
 */
export function PestaniasDelMostrador() {
  const ruta = usePathname();
  const parametros = useSearchParams();
  if (parametros.has("cliente")) return null;

  return (
    <nav
      aria-label="Mostrador"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="flex items-center justify-between rounded-[28px] border border-white/70 bg-white/90 px-2 py-1.5 shadow-[0_12px_32px_-12px_rgb(16_38_65/0.45)] backdrop-blur-xl">
        {PESTANIAS.map((pestania) => {
          const actual =
            pestania.href === BASE
              ? ruta === BASE
              : ruta === pestania.href || ruta.startsWith(`${pestania.href}/`);
          return (
            <li key={pestania.href} className="flex-1">
              <Link
                href={pestania.href}
                aria-current={actual ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium transition-colors",
                  actual ? "bg-[#145ACB]/10 text-[#145ACB]" : "text-slate-500 hover:text-[#102641]",
                )}
              >
                {pestania.icono}
                {pestania.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
