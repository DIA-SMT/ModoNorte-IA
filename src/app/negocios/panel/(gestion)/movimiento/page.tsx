import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { GraficoDeAtenciones, GraficoDeTucus } from "@/components/tablero/graficos";
import { NumeroVivo } from "@/components/tablero/numero-vivo";
import { Comparacion, Horarios } from "@/components/tablero/piezas";
import {
  EncabezadoDePantalla,
  formatearNumero,
  Tarjeta,
  TituloDeBloque,
} from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";
import { primero } from "@/lib/filtros-publicos";
import { contextoDelPanel } from "@/lib/panel";
import { leerPeriodo, PERIODOS, textosDelPeriodo, totalDe, tucusEntregados } from "@/lib/tablero";
import { tableroDelLocal } from "@/lib/tablero-datos";
import { formatearPesos, formatearTucus } from "@/lib/tucus";

export const metadata: Metadata = { title: "Movimiento" };

const RUTA = "/negocios/panel/movimiento";

type Parametros = Record<string, string | string[] | undefined>;

/** Un número del período, con su comparación y una línea que lo explica. */
function Dato({
  rotulo,
  valor,
  antes,
  nota,
}: {
  rotulo: string;
  valor: number;
  antes?: number;
  nota: string;
}) {
  return (
    <div className="flex flex-col rounded-[22px] bg-white p-4 lg:p-5">
      <dt className="text-sm leading-tight text-slate-600">{rotulo}</dt>
      <dd className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="text-3xl leading-none font-bold text-[#102641] tabular-nums lg:text-4xl">
          <NumeroVivo valor={valor} />
        </span>
        {antes !== undefined && <Comparacion actual={valor} anterior={antes} />}
      </dd>
      <dd className="mt-auto pt-3 text-xs leading-snug text-slate-500">{nota}</dd>
    </div>
  );
}

function Bloque({
  id,
  titulo,
  bajada,
  children,
}: {
  id: string;
  titulo: string;
  bajada?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <TituloDeBloque>
        <span id={id}>{titulo}</span>
      </TituloDeBloque>
      <Tarjeta>
        {bajada && <p className="mb-4 text-sm leading-relaxed text-slate-600">{bajada}</p>}
        {children}
      </Tarjeta>
    </section>
  );
}

/**
 * Cómo viene el local, con los mismos gráficos del tablero municipal y sólo
 * sus números: `tableroDelLocal` recibe el id que sale de la sesión, nunca uno
 * de la URL.
 */
export default async function MovimientoDelLocal({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [{ comercio }, parametros] = await Promise.all([contextoDelPanel(), searchParams]);
  const dias = leerPeriodo(primero(parametros.dias));
  const tablero = await tableroDelLocal(comercio.id, new Date(), dias);

  const { atenciones, clientes, tucus, beneficios } = tablero;
  const total = totalDe(atenciones.actual);
  const { ultimos, anteriores } = textosDelPeriodo(dias);
  const porSemana = dias === 84;
  const entregados = tucusEntregados(tucus.actual);
  const masCanjeado = Math.max(1, ...beneficios.map(({ canjes }) => canjes));

  return (
    <>
      <EncabezadoDePantalla titulo="Movimiento" volverA="/negocios/panel" />
      <div className="space-y-6 px-5 lg:px-0">
        <div className="space-y-4">
          <nav aria-label="Período">
            <ul className="flex rounded-2xl bg-white p-1 lg:w-fit">
              {PERIODOS.map((periodo) => (
                <li key={periodo.dias} className="flex-1">
                  <Link
                    href={`${RUTA}?dias=${periodo.dias}`}
                    scroll={false}
                    aria-current={periodo.dias === dias ? "true" : undefined}
                    className={cn(
                      "flex h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold whitespace-nowrap transition-colors lg:px-6",
                      periodo.dias === dias
                        ? "bg-[#145ACB] text-white"
                        : "text-slate-600 hover:text-[#102641]",
                    )}
                  >
                    {periodo.etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className="px-1 text-sm leading-relaxed text-slate-600">
            Cómo viene tu local en {ultimos}, comparado con {anteriores}. Lo que anulaste no cuenta.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Dato
            rotulo="Atenciones"
            valor={total}
            antes={totalDe(atenciones.anterior)}
            nota="Compras, canjes y visitas"
          />
          <Dato
            rotulo="Clientes"
            valor={clientes.actual}
            antes={clientes.anterior}
            nota={
              clientes.nuevos === 1
                ? "1 vino por primera vez"
                : `${formatearNumero(clientes.nuevos)} vinieron por primera vez`
            }
          />
          <Dato
            rotulo="Compras con Tucus"
            valor={atenciones.actual.compra}
            antes={atenciones.anterior.compra}
            nota={`${formatearPesos(tablero.importeCentavos)} vendidos`}
          />
          <Dato
            rotulo="Tucus sin usar"
            valor={tucus.enCirculacion}
            nota={
              tucus.cuentasConSaldo === 1
                ? "Los tiene hoy 1 cliente"
                : `Los tienen hoy ${formatearNumero(tucus.cuentasConSaldo)} clientes`
            }
          />
        </dl>

        {total === 0 ? (
          <Tarjeta className="py-10 text-center">
            <p className="text-lg font-bold text-[#102641]">
              No hubo movimiento en {ultimos}
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-slate-500">
              Cuando cargues una compra o canjees un cupón, acá vas a ver los gráficos.
              {comercio.estado === "APROBADO" && (
                <>
                  {" "}
                  Para empezar,{" "}
                  <Link href="/negocios/panel/qr" className="font-semibold text-[#145ACB]">
                    mostrá el QR de la caja
                  </Link>
                  .
                </>
              )}
            </p>
          </Tarjeta>
        ) : (
          <>
            <Bloque id="titulo-atenciones" titulo={porSemana ? "Atenciones por semana" : "Atenciones por día"}>
              <GraficoDeAtenciones serie={tablero.serie} porSemana={porSemana} />
            </Bloque>

            <Bloque
              id="titulo-tucus"
              titulo="Tucus que diste y que te usaron"
              bajada={`Diste ${formatearTucus(entregados)} y tus clientes usaron ${formatearNumero(tucus.actual.usados)} en tus beneficios.`}
            >
              <GraficoDeTucus serie={tablero.serie} porSemana={porSemana} />
            </Bloque>

            <div className="space-y-6 lg:grid lg:grid-cols-[3fr_2fr] lg:items-start lg:gap-8 lg:space-y-0">
              <Bloque
                id="titulo-horarios"
                titulo="Tus días y horarios"
                bajada="Cuántas atenciones hubo en cada franja, sumando todo el período."
              >
                <Horarios mapa={tablero.horarios} />
              </Bloque>

              <Bloque id="titulo-beneficios" titulo="Beneficios más canjeados">
                {beneficios.length === 0 ? (
                  <p className="text-sm leading-relaxed text-slate-500">
                    Nadie canjeó un cupón tuyo en este período.{" "}
                    <Link href="/negocios/panel/cupones" className="font-semibold text-[#145ACB]">
                      Ver tus cupones
                    </Link>
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {beneficios.map(({ id, titulo, canjes }) => (
                      <li key={id}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <Link
                            href={`/negocios/panel/cupones/${id}`}
                            className="min-w-0 font-semibold break-words text-[#102641] hover:text-[#145ACB]"
                          >
                            {titulo}
                          </Link>
                          <span className="shrink-0 text-slate-600 tabular-nums">
                            {formatearNumero(canjes)} {canjes === 1 ? "canje" : "canjes"}
                          </span>
                        </div>
                        <span aria-hidden="true" className="mt-2 block h-2 rounded-full bg-[#F3F5F9]">
                          <span
                            className="block h-full rounded-full bg-[#145ACB]"
                            style={{ width: `${(canjes / masCanjeado) * 100}%` }}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Bloque>
            </div>
          </>
        )}
      </div>
    </>
  );
}
