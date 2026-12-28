"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import type { EstadoComercio } from "@prisma/client";

import { cerrarSesion } from "@/actions/auth";
import { cn } from "@/lib/cn";

/*
  «Mi local», la app del comerciante: todo el panel, del mostrador a los
  cupones, con el mismo dibujo y la misma lógica que la app de Tucus del
  vecino —fondo gris claro, bloque azul, tarjetas blancas, la barra flotante
  de abajo con un botón redondo en el medio— y sus propias funciones:

  · Inicio: el local, cómo está el alta, accesos y todo lo demás (el
    movimiento, la regla y el cartel del QR, el historial de canjes, la ficha, instalar, salir), como
    el Perfil del vecino.
  · Caja: a quién cargarle Tucus.
  · En el medio, «Mostrar QR»: el QR de la caja en la pantalla.
  · Canjear: los códigos de los cupones.
  · Cupones: los beneficios del local.

  Con el alta sin aprobar no hay caja, ni QR, ni canjes: esas pantallas sólo
  contestarían que todavía no. Quedan Inicio, la ficha y los cupones, que es lo
  que se puede hacer mientras tanto.

  En la computadora (desde `lg`) las secciones van en una barra lateral, con
  las de adentro a la vista. Ni una ni otra salen al imprimir: el cartel del
  QR se imprime solo.
*/

const BASE = "/negocios/panel";
const RUTA_QR = `${BASE}/qr`;

const bajo = (ruta: string, seccion: string) => ruta === seccion || ruta.startsWith(`${seccion}/`);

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

const ICONOS = {
  inicio: (
    <Icono>
      <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
    </Icono>
  ),
  caja: (
    <Icono>
      <rect x="3.5" y="9" width="17" height="11" rx="2" />
      <path d="M7 9V5.5A1.5 1.5 0 0 1 8.5 4h7A1.5 1.5 0 0 1 17 5.5V9M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h9" />
    </Icono>
  ),
  canjear: (
    <Icono>
      <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" />
      <path d="M14 6v12" strokeDasharray="2 2" />
    </Icono>
  ),
  cupones: (
    <Icono>
      <path d="M4 4h7.2L20 12.8 12.8 20 4 11.2z" />
      <circle cx="8.3" cy="8.3" r="1.4" />
    </Icono>
  ),
  canjes: (
    <Icono>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
    </Icono>
  ),
  movimiento: (
    <Icono>
      <path d="M4 20h16M7 16.5V11M12 16.5v-11M17 16.5V8.5" />
    </Icono>
  ),
  regla: <IconoQrDeCaja className="size-6" />,
  ficha: (
    <Icono>
      <path d="M4 9.5 5.5 4h13L20 9.5" />
      <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
      <path d="M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20" />
    </Icono>
  ),
};

interface Seccion {
  href: string;
  texto: string;
  activa: (ruta: string) => boolean;
  icono: ReactNode;
}

const CAJA: Seccion = {
  href: `${BASE}/caja`,
  texto: "Caja",
  activa: (r) => bajo(r, `${BASE}/caja`) || bajo(r, `${BASE}/visita`),
  icono: ICONOS.caja,
};
const CANJEAR: Seccion = {
  href: `${BASE}/canjear`,
  texto: "Canjear",
  activa: (r) => bajo(r, `${BASE}/canjear`),
  icono: ICONOS.canjear,
};
const CUPONES: Seccion = {
  href: `${BASE}/cupones`,
  texto: "Cupones",
  activa: (r) => bajo(r, `${BASE}/cupones`),
  icono: ICONOS.cupones,
};

/**
 * Las de la barra de abajo. Las pantallas a las que se llega desde Inicio
 * (el movimiento, la regla, el historial, la ficha) dejan marcado Inicio, como
 * en la app del vecino.
 */
const PESTANIAS: readonly (Seccion | null)[] = [
  {
    href: BASE,
    texto: "Inicio",
    activa: (r) =>
      r === BASE || ["movimiento", "tucus", "canjes", "local"].some((s) => bajo(r, `${BASE}/${s}`)),
    icono: ICONOS.inicio,
  },
  CAJA,
  null,
  CANJEAR,
  CUPONES,
];

const FICHA: Seccion = {
  href: `${BASE}/local`,
  texto: "Ficha del local",
  activa: (r) => bajo(r, `${BASE}/local`),
  icono: ICONOS.ficha,
};
const INICIO: Seccion = { href: BASE, texto: "Inicio", activa: (r) => r === BASE, icono: ICONOS.inicio };

/** Las dos barras de un local que todavía no está aprobado. */
const SIN_APROBAR: readonly Seccion[] = [INICIO, FICHA, CUPONES];

/** Las de la barra lateral: las mismas y, separadas, las de adentro. */
const LATERAL: readonly (readonly Seccion[])[] = [
  [INICIO, CAJA, CANJEAR, CUPONES],
  [
    { href: `${BASE}/movimiento`, texto: "Movimiento", activa: (r) => bajo(r, `${BASE}/movimiento`), icono: ICONOS.movimiento },
    { href: `${BASE}/canjes`, texto: "Historial de canjes", activa: (r) => bajo(r, `${BASE}/canjes`), icono: ICONOS.canjes },
    { href: `${BASE}/tucus`, texto: "Regla y cartel QR", activa: (r) => bajo(r, `${BASE}/tucus`), icono: ICONOS.regla },
    FICHA,
  ],
];

/**
 * La barra flotante de abajo, en el celular. Mientras se le carga a un
 * cliente (`?cliente=`) y con el QR en pantalla no va: el teclado y el botón
 * de confirmar necesitan la pantalla, y el QR tiene que verse entero.
 */
export function PestaniasDelLocal({ estado }: { estado: EstadoComercio }) {
  const ruta = usePathname();
  const parametros = useSearchParams();
  if (parametros.has("cliente") || ruta.startsWith(RUTA_QR)) return null;

  return (
    <nav
      aria-label="Mi local"
      data-barra-inferior=""
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden print:hidden"
    >
      <ul className="flex items-center justify-between rounded-[28px] border border-white/70 bg-white/85 px-2 py-1.5 shadow-[0_12px_32px_-12px_rgb(16_38_65/0.45)] backdrop-blur-xl">
        {(estado === "APROBADO" ? PESTANIAS : SIN_APROBAR).map((s) =>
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
export function BarraLateralDelLocal({
  local,
  inicial,
  estado,
}: {
  local: string;
  inicial: ReactNode;
  estado: EstadoComercio;
}) {
  const ruta = usePathname();
  const aprobado = estado === "APROBADO";

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200/80 bg-white px-4 py-6 lg:flex print:hidden">
      <div className="flex items-center gap-3 px-2">
        {inicial}
        <div className="min-w-0">
          <p className="line-clamp-2 leading-tight font-semibold break-words text-[#102641]">{local}</p>
          <p className="mt-0.5 text-xs whitespace-nowrap text-slate-500">Mi local · MODO NORTE+</p>
        </div>
      </div>

      {aprobado && (
        <Link
          href={RUTA_QR}
          className="mt-6 flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#F5D90A] font-semibold text-[#102641] transition-colors hover:bg-[#E6CB06]"
        >
          <IconoQrDeCaja className="size-5" />
          Mostrar QR de la caja
        </Link>
      )}

      {(aprobado ? LATERAL : [SIN_APROBAR]).map((grupo, indice) => (
        <nav
          key={indice}
          aria-label={indice === 0 ? "Mi local" : "Más del local"}
          className={cn("mt-6", indice > 0 && "border-t border-slate-100 pt-4")}
        >
          <ul className="space-y-1">
            {grupo.map((s) => (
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
                  {s.texto}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}

      <div className="mt-auto space-y-1 pt-6">
        <Link href="/mis-tucus" className="flex rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:text-[#102641]">
          Mis Tucus de cliente
        </Link>
        <Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:text-[#102641]">
          <span aria-hidden="true">←</span> Volver al sitio del Mercado
        </Link>
        <form action={cerrarSesion}>
          <button
            type="submit"
            className="flex w-full rounded-xl px-3 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
          >
            Salir
          </button>
        </form>
      </div>
    </aside>
  );
}
