"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/*
  El mostrador del comerciante como una app, con el mismo dibujo que la app de
  Tucus del vecino —fondo gris claro, bloque azul, tarjetas blancas, la barra
  flotante de abajo con un botón redondo en el medio— y sus propias funciones:

  · Inicio: la caja, con quién está esperando y lo cargado hoy.
  · Canjear: los cupones.
  · En el medio, «Mostrar QR»: el QR de la caja en la pantalla, para cuando el
    cartel no está a mano o el cliente no lo encuentra.
  · Regla: los Tucus que da el local y el cartel para imprimir.
  · Panel: el resto del panel del local.

  En la computadora (desde `lg`) las mismas secciones van en una barra lateral.
*/

const BASE = "/negocios/panel";
const RUTA_QR = `${BASE}/qr`;

function Icono({ children, className = "size-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function IconoQrDeCaja({ className }: { className?: string }) {
  return (
    <Icono className={className}>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 20h1M20 14v1" />
    </Icono>
  );
}

const SECCIONES = [
  {
    href: `${BASE}/caja`,
    texto: "Inicio",
    activa: (ruta: string) => ruta.startsWith(`${BASE}/caja`),
    icono: (
      <Icono>
        <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
      </Icono>
    ),
  },
  {
    href: `${BASE}/canjear`,
    texto: "Canjear",
    activa: (ruta: string) => ruta.startsWith(`${BASE}/canjear`),
    icono: (
      <Icono>
        <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" />
        <path d="M14 6v12" strokeDasharray="2 2" />
      </Icono>
    ),
  },
  null,
  {
    href: `${BASE}/tucus`,
    texto: "Regla",
    activa: (ruta: string) => ruta.startsWith(`${BASE}/tucus`),
    icono: (
      <Icono>
        <path d="M5 4h14v16H5zM8.5 8h7M8.5 12h7M8.5 16h4" />
      </Icono>
    ),
  },
  {
    href: BASE,
    texto: "Panel",
    activa: (ruta: string) => ruta === BASE,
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

/**
 * La barra flotante de abajo, en el celular. Mientras se le carga a un
 * cliente (`?cliente=`) y con el QR en pantalla no va: el teclado y el botón
 * de confirmar necesitan la pantalla, y el QR tiene que verse entero.
 */
export function PestaniasDelMostrador() {
  const ruta = usePathname();
  const parametros = useSearchParams();
  if (parametros.has("cliente") || ruta.startsWith(RUTA_QR)) return null;

  return (
    <nav
      aria-label="Mostrador"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="flex items-center justify-between rounded-[28px] border border-white/70 bg-white/85 px-2 py-1.5 shadow-[0_12px_32px_-12px_rgb(16_38_65/0.45)] backdrop-blur-xl">
        {SECCIONES.map((s) =>
          s === null ? (
            <li key="qr" className="-mt-7">
              <Link
                href={RUTA_QR}
                aria-label="Mostrar el QR de la caja"
                className="grid size-[60px] place-items-center rounded-full border-4 border-white bg-[#F5D90A] text-[#102641] shadow-[0_10px_24px_-8px_rgb(192_149_3/0.9)] transition-transform active:scale-95"
              >
                <IconoQrDeCaja className="size-7" />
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

/** La barra lateral, en la computadora: el local, «Mostrar QR» y las secciones. */
export function BarraLateralDelMostrador({ local, inicial }: { local: string; inicial: ReactNode }) {
  const ruta = usePathname();

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white px-4 py-6 lg:flex">
      <div className="flex items-center gap-3 px-2">
        {inicial}
        <div className="min-w-0">
          <p className="line-clamp-2 leading-tight font-semibold break-words text-[#102641]">{local}</p>
          <p className="mt-0.5 text-xs whitespace-nowrap text-slate-500">Mostrador · MODO NORTE+</p>
        </div>
      </div>

      <Link
        href={RUTA_QR}
        className="mt-6 flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#F5D90A] font-semibold text-[#102641] transition-colors hover:bg-[#E6CB06]"
      >
        <IconoQrDeCaja className="size-5" />
        Mostrar QR de la caja
      </Link>

      <nav aria-label="Mostrador" className="mt-6">
        <ul className="space-y-1">
          {SECCIONES.filter((s) => s !== null).map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={s.activa(ruta) ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-colors",
                  s.activa(ruta)
                    ? "bg-[#145ACB]/10 text-[#145ACB]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#102641]",
                )}
              >
                {s.icono}
                {s.texto === "Regla" ? "Regla y QR" : s.texto === "Panel" ? "Panel del local" : s.texto}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Link
        href="/"
        className="mt-auto flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:text-[#102641]"
      >
        <span aria-hidden="true">←</span> Volver al sitio del Mercado
      </Link>
    </aside>
  );
}
