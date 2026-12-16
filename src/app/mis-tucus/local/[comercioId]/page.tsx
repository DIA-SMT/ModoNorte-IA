import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  colorDeLocal,
  EncabezadoDePantalla,
  FilaDeMovimiento,
  formatearNumero,
  Tarjeta,
  TituloDeBloque,
} from "@/components/tucus/billetera";
import { destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";
import { textoDeRegla, textoDeVisita } from "@/lib/tucus";
import { libretaEnLocal } from "@/lib/tucus-datos";

export const metadata = { title: "Mis Tucus en un local" };

export const dynamic = "force-dynamic";

/** Los Tucus de una persona en un local: la tarjeta con el saldo, la regla y cada movimiento. */
export default async function MisTucusEnUnLocal({
  params,
}: {
  params: Promise<{ comercioId: string }>;
}) {
  const [sesion, { comercioId }] = await Promise.all([requerirSesion(), params]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const libreta = await libretaEnLocal(sesion.id, comercioId);
  if (!libreta) notFound();
  const { comercio, saldo, regla, movimientos } = libreta;
  const ahora = new Date();
  const color = colorDeLocal(comercio.id);

  return (
    <>
      <div style={{ backgroundColor: color }} className="relative overflow-hidden pb-8 text-white lg:rounded-[28px] lg:pb-10">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -bottom-24 size-72 rounded-full border-[36px] border-white/10"
        />
        <EncabezadoDePantalla titulo="" volverA="/mis-tucus/locales" oscuro />
        <div className="relative px-6 lg:px-10">
          <h1 className="text-2xl leading-tight font-bold break-words">{comercio.nombre}</h1>
          <p className="mt-6 flex items-baseline gap-2">
            <span className="text-6xl leading-none font-bold tabular-nums">{formatearNumero(saldo)}</span>
            <span className="text-lg font-semibold text-white/85">TUCUS</span>
          </p>
          <p className="mt-2 text-sm text-white/85">Son de este local y se usan acá.</p>
        </div>
      </div>

      <div className="space-y-7 px-5 pt-5 lg:px-0 lg:pt-8 xl:grid xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
        <Tarjeta className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Comprando</p>
            <p className="mt-1 font-semibold text-[#102641]">{textoDeRegla(regla)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Visitando</p>
            <p className="mt-1 font-semibold text-[#102641]">{textoDeVisita(regla)}</p>
          </div>
          <Link
            href={`/locales/${comercio.slug}`}
            className="col-span-2 -mb-1 inline-flex min-h-11 items-center text-sm font-semibold text-[#145ACB]"
          >
            Ver la página del local →
          </Link>
        </Tarjeta>

        <section>
          <TituloDeBloque>Movimientos</TituloDeBloque>
          <Tarjeta className="py-1">
            {movimientos.length === 0 ? (
              <p className="py-4 text-sm text-slate-600">Todavía no hay movimientos en este local.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {movimientos.map((m) => (
                  <FilaDeMovimiento key={m.id} movimiento={m} ahora={ahora} conLocal={false} />
                ))}
              </ul>
            )}
          </Tarjeta>
        </section>
      </div>
    </>
  );
}
