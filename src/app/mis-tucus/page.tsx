import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { FOTO_DEL_MERCADO, Portada } from "@/components/tucus/app/escena";
import { SaldoALaVista } from "@/components/tucus/app/saldo-a-la-vista";
import { TucusEnElCelular } from "@/components/tucus/app/tucus-en-el-celular";
import {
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

/**
 * Los accesos debajo del saldo: lo que no está en la barra. Escanear ya es el
 * botón amarillo de la barra, y uno solo por pantalla.
 */
const ACCESOS = [
  {
    href: "/mis-tucus/beneficios",
    texto: "Beneficios",
    icono: (
      <Trazo>
        <path d="M4 10h16v10H4zM3 6.5h18V10H3zM12 6.5V20M12 6.5C10.5 3 7 3.5 7.5 5.5c.4 1.2 2.8 1 4.5 1zm0 0c1.5-3.5 5-3 4.5-1-.4 1.2-2.8 1-4.5 1z" />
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
  {
    href: "/mis-tucus/perfil#como-funcionan",
    texto: "Cómo sumar",
    icono: (
      <Trazo>
        <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />
      </Trazo>
    ),
  },
] as const;

/**
 * El inicio de la app de Tucus: la foto completa del Mercado con el saldo
 * total y los accesos sobre un vidrio; abajo, las tarjetas de cada local y lo
 * último que pasó. Cada destino aparece una sola vez.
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
      <Portada
        foto={FOTO_DEL_MERCADO}
        className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16 lg:px-8 lg:pt-8"
      >
        <div className="flex items-center gap-2">
          <Link
            href="/mis-tucus/perfil"
            aria-label="Mi perfil"
            className="vidrio-noche grid size-12 shrink-0 place-items-center rounded-full font-semibold"
          >
            {iniciales(sesion.nombre)}
          </Link>
          <p className="min-w-0 flex-1 truncate px-2 font-semibold">Hola, {nombreDePila(sesion.nombre)}</p>
          <Link
            href="/mis-tucus/actividad"
            aria-label={novedad ? "Actividad: hay una carga nueva" : "Actividad"}
            className="vidrio-noche relative grid size-12 place-items-center rounded-full"
          >
            <Trazo>
              <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0" />
            </Trazo>
            {novedad && (
              <span className="absolute top-2 right-2 size-3 rounded-full bg-[#F5D90A] ring-2 ring-[#0D3F94]" />
            )}
          </Link>
        </div>

        {/* El aire deja ver la foto: la torre y el reloj. */}
        <div className="vidrio-noche mt-24 rounded-[32px] p-4 lg:mt-32 lg:max-w-lg lg:p-6">
          <div className="px-2 pt-2">
            <h1 className="text-sm text-white/90">
              {locales.length === 0
                ? "Tus Tucus"
                : `Tus Tucus en ${locales.length} ${locales.length === 1 ? "local" : "locales"}`}
            </h1>
            <div className="mt-2">
              <SaldoALaVista total={total} />
            </div>
          </div>

          <Link
            href={novedad?.comercioId ? `/mis-tucus/local/${novedad.comercioId}` : "/mis-tucus/escanear"}
            className="vidrio-luz mt-4 flex min-h-12 items-center gap-2 rounded-2xl px-3 py-2 text-sm"
          >
            <span className="rounded-full bg-[#F5D90A] px-2 py-1 text-xs font-bold whitespace-nowrap text-[#102641]">
              {novedad ? `+${formatearTucus(novedad.cantidad)}` : "Sumá"}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {novedad
                ? `${novedad.local ?? ""}${novedad.importeCentavos !== null ? ` · ${formatearPesos(novedad.importeCentavos)}` : " · Visita"}`
                : "Escaneá el QR de la caja"}
            </span>
            <span aria-hidden="true">›</span>
          </Link>

          <ul className="mt-4 grid grid-cols-3">
            {ACCESOS.map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="flex flex-col items-center gap-2 text-xs font-medium whitespace-nowrap">
                  <span
                    className="vidrio-luz grid size-14 place-items-center rounded-full transition-transform hover:bg-white/25 active:scale-95"
                  >
                    {a.icono}
                  </span>
                  {a.texto}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Portada>

      <div className="mt-6 space-y-8 lg:mt-8 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:items-start xl:gap-8 xl:space-y-0">
        <div className="space-y-8">
        {congelada && (
          <p className="mx-4 rounded-2xl bg-amber-50 lg:mx-0 px-4 py-4 text-sm leading-relaxed text-amber-900">
            Tus Tucus están en revisión de la Municipalidad. Mientras tanto no se te
            cargan Tucus en ningún local.
          </p>
        )}

        <section className="px-4 lg:px-0">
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
            <ul className="-mx-4 -mb-8 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-8 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
              {locales.map((l) => (
                <li key={l.comercioId}>
                  <TarjetaDeLocal id={l.comercioId} nombre={l.nombre} saldo={l.saldo} foto={l.foto} compacta />
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>

        <div className="space-y-8">
        <TucusEnElCelular />

        <section className="px-4 lg:px-0">
          <TituloDeBloque enlace={movimientos.length > RECIENTES ? { href: "/mis-tucus/actividad", texto: "Ver todo" } : undefined}>
            Actividad
          </TituloDeBloque>
          <Tarjeta className="py-1">
            {recientes.length === 0 ? (
              <p className="py-4 text-sm text-slate-600">Todavía no hay movimientos.</p>
            ) : (
              <ul className="divide-y divide-[#145ACB]/10">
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
