import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { SaldoALaVista } from "@/components/tucus/app/saldo-a-la-vista";
import { TucusEnElCelular } from "@/components/tucus/app/tucus-en-el-celular";
import {
  CurvasMunicipales,
  FilaDeMovimiento,
  iniciales,
  Tarjeta,
  TarjetaDeLocal,
  TituloDeBloque,
} from "@/components/tucus/billetera";
import { nombreDePila } from "@/lib/canjes";
import { destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";
import { formatearPesos, formatearTucus } from "@/lib/tucus";
import { billeteraDelUsuario, marcarMovimientosVistos } from "@/lib/tucus-datos";

export const metadata = { title: { absolute: "Tucus" } };

// Depende de quién mira.
export const dynamic = "force-dynamic";

/** Cuántos movimientos se ven en el inicio; el resto, en «Actividad». */
const RECIENTES = 4;

function Trazo({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
      {children}
    </svg>
  );
}

/** Los cuatro accesos redondos debajo del saldo. */
const ACCESOS = [
  {
    href: "/mis-tucus/escanear",
    texto: "Escanear",
    icono: (
      <Trazo>
        <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16" />
      </Trazo>
    ),
  },
  {
    href: "/mis-tucus/locales",
    texto: "Locales",
    icono: (
      <Trazo>
        <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5V20h13v-7.5" />
      </Trazo>
    ),
  },
  {
    href: "/mis-tucus/actividad",
    texto: "Actividad",
    icono: (
      <Trazo>
        <path d="M4 12h3l2.5-6 5 12 2.5-6h3" />
      </Trazo>
    ),
  },
  {
    href: "/mis-tucus/cupones",
    texto: "Cupones",
    icono: (
      <Trazo>
        <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" />
        <path d="M14 6v12" strokeDasharray="2 2" />
      </Trazo>
    ),
  },
] as const;

/**
 * Los atajos blancos que se deslizan de costado. Todos abren pantallas de la
 * app: quien está en su billetera no tiene por qué caer en el sitio.
 */
const ATAJOS = [
  {
    href: "/mis-tucus/beneficios",
    texto: "Beneficios",
    detalle: "del Mercado",
    icono: <path d="M4 10h16v10H4zM3 6.5h18V10H3zM12 6.5V20M12 6.5C10.5 3 7 3.5 7.5 5.5c.4 1.2 2.8 1 4.5 1zm0 0c1.5-3.5 5-3 4.5-1-.4 1.2-2.8 1-4.5 1z" />,
  },
  {
    href: "/mis-tucus/cupones",
    texto: "Mis cupones",
    detalle: "para usar",
    icono: <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4zM14 6v12" />,
  },
  {
    href: "/mis-tucus/perfil#como-funcionan",
    texto: "Cómo se",
    detalle: "juntan Tucus",
    icono: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />,
  },
  {
    href: "/mis-tucus/locales",
    texto: "Mis locales",
    detalle: "y sus Tucus",
    icono: <path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M12 3v2" />,
  },
] as const;

/**
 * El inicio de la app de Tucus, con el dibujo de las billeteras virtuales:
 * arriba el bloque azul con el saludo, el saldo total y los accesos; abajo,
 * los atajos, las tarjetas de cada local y lo último que pasó.
 *
 * Los Tucus son de cada local: el total es una suma para mirar, no algo que
 * se pueda usar junto. La última carga que la persona no vio todavía se
 * anuncia en la píldora de arriba, una sola vez.
 */
export default async function InicioDeTucus() {
  const sesion = await requerirSesion();
  // El personal municipal no junta Tucus.
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const ahora = new Date();
  const { total, locales, movimientos, novedad, congelada } = await billeteraDelUsuario(sesion.id);
  if (movimientos[0]) await marcarMovimientosVistos(sesion.id, movimientos[0].numero);
  const recientes = movimientos.slice(0, RECIENTES);

  return (
    <>
      {/* El bloque azul de arriba, que termina en las curvas celeste y
          amarilla de la Municipalidad. En la computadora es una tarjeta. */}
      <div className="relative overflow-hidden bg-[#145ACB] px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-20 text-white lg:rounded-[28px] lg:px-10 lg:pt-8 lg:pb-20">
        <CurvasMunicipales />
        <div className="flex items-center gap-3">
          <Link
            href="/mis-tucus/perfil"
            aria-label="Mi perfil"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-white/20 text-base font-semibold"
          >
            {iniciales(sesion.nombre)}
          </Link>
          <p className="min-w-0 flex-1 truncate text-lg font-semibold">
            Hola, {nombreDePila(sesion.nombre)}
          </p>
          <Link
            href="/mis-tucus/actividad"
            aria-label={novedad ? "Actividad: hay una carga nueva" : "Actividad"}
            className="relative grid size-11 place-items-center rounded-full transition-colors hover:bg-white/15"
          >
            <Trazo>
              <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0" />
            </Trazo>
            {novedad && (
              <span className="absolute top-2 right-2 size-2.5 rounded-full bg-[#F5D90A] ring-2 ring-[#145ACB]" />
            )}
          </Link>
        </div>

        <div className="mt-8 text-center lg:text-left xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end xl:gap-10">
          <div>
          <p className="inline-flex items-center gap-2 text-sm">
            Tus Tucus en
            <span className="rounded-full bg-white/20 px-3 py-1 font-semibold">
              {locales.length} {locales.length === 1 ? "local" : "locales"}
            </span>
          </p>
          <div className="mt-4">
            <SaldoALaVista total={total} />
          </div>

          <Link
            href={novedad?.comercioId ? `/mis-tucus/local/${novedad.comercioId}` : "/mis-tucus/escanear"}
            className="mt-6 inline-flex max-w-full items-center gap-2 rounded-full bg-[#0D3F94] py-1.5 pr-4 pl-1.5 text-sm"
          >
            <span className="rounded-full bg-[#F5D90A] px-2.5 py-1 text-xs font-bold whitespace-nowrap text-[#102641]">
              {novedad ? `+${formatearTucus(novedad.cantidad)}` : "Sumá"}
            </span>
            <span className="truncate">
              {novedad
                ? `${novedad.local ?? ""}${novedad.importeCentavos !== null ? ` · ${formatearPesos(novedad.importeCentavos)}` : " · Visita"}`
                : "Escaneá el QR de la caja"}
            </span>
            <span aria-hidden="true">›</span>
          </Link>
          </div>

          <ul className="mt-8 grid grid-cols-4 gap-2 lg:max-w-[26rem] xl:mt-0 xl:w-[26rem]">
            {ACCESOS.map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="flex flex-col items-center gap-2 text-sm">
                  <span className="grid size-14 place-items-center rounded-full bg-white/20 transition-colors hover:bg-white/30">
                    {a.icono}
                  </span>
                  {a.texto}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="relative -mt-3 space-y-7 lg:mt-8 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] xl:items-start xl:gap-8 xl:space-y-0">
        <div className="space-y-7">
        {/* Atajos blancos que se deslizan de costado (en la computadora, en fila). */}
        <ul className="flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
          {ATAJOS.map((a) => (
            <li key={a.href} className="snap-start">
              <Link
                href={a.href}
                className="flex h-28 w-28 flex-col rounded-[18px] lg:w-auto bg-white p-3 text-sm leading-tight shadow-[0_8px_20px_-14px_rgb(16_38_65/0.5)]"
              >
                <span className="mb-auto text-[#145ACB]">
                  <Trazo>{a.icono}</Trazo>
                </span>
                <span className="font-semibold text-[#102641]">{a.texto}</span>
                <span className="text-slate-500">{a.detalle}</span>
              </Link>
            </li>
          ))}
        </ul>

        {congelada && (
          <p className="mx-5 rounded-[18px] bg-amber-50 lg:mx-0 px-5 py-4 text-sm leading-relaxed text-amber-900">
            Tus Tucus están en revisión de la Municipalidad. Mientras tanto no se te
            cargan Tucus en ningún local.
          </p>
        )}

        <section className="px-5 lg:px-0">
          <TituloDeBloque enlace={locales.length > 0 ? { href: "/mis-tucus/locales", texto: "Ver todos" } : undefined}>
            Tus locales
          </TituloDeBloque>
          {locales.length === 0 ? (
            <Tarjeta className="flex items-center gap-4">
              <Image src="/tucus/tucus-cara.webp" alt="" width={64} height={64} className="size-16 shrink-0 rounded-full" />
              <p className="text-sm leading-relaxed text-slate-600">
                <span className="block font-semibold text-[#102641]">Empezá en tu próxima compra</span>
                Escaneá el QR de la caja de un local y el vendedor te carga los Tucus.
              </p>
            </Tarjeta>
          ) : (
            <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
              {locales.map((l) => (
                <li key={l.comercioId}>
                  <TarjetaDeLocal id={l.comercioId} nombre={l.nombre} saldo={l.saldo} compacta />
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>

        <div className="space-y-7">
        <TucusEnElCelular />

        <section className="px-5 lg:px-0">
          <TituloDeBloque enlace={movimientos.length > RECIENTES ? { href: "/mis-tucus/actividad", texto: "Ver todo" } : undefined}>
            Actividad
          </TituloDeBloque>
          <Tarjeta className="py-1">
            {recientes.length === 0 ? (
              <p className="py-4 text-sm text-slate-600">Todavía no hay movimientos.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recientes.map((m) => (
                  <FilaDeMovimiento key={m.id} movimiento={m} ahora={ahora} />
                ))}
              </ul>
            )}
          </Tarjeta>
        </section>
        </div>
      </div>
    </>
  );
}
