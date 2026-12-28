"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import {
  AMARILLO,
  AZUL,
  GraficoDeTucus,
  VERDE,
} from "@/components/tablero/graficos";
import { NumeroVivo } from "@/components/tablero/numero-vivo";
import { ENLACE } from "@/components/admin/piezas";
import { cn } from "@/lib/cn";
import {
  tucusEntregados,
  type CuentaDeTucus,
  type TramoDeLaSerie,
} from "@/lib/tablero";
import type { TucusDeUnLocal } from "@/lib/tablero-datos";

const numero = (valor: number) => valor.toLocaleString("es-AR");

/**
 * El gráfico de Tucus y la lista de locales, que se manejan juntos: tocar un
 * local deja en el gráfico sólo lo suyo; tocarlo de nuevo vuelve a todos.
 */
export function ExploradorDeTucus({
  serie,
  total,
  locales,
  porSemana,
}: {
  serie: TramoDeLaSerie[];
  total: CuentaDeTucus;
  locales: TucusDeUnLocal[];
  porSemana: boolean;
}) {
  const [elegido, setElegido] = useState<string | null>(null);
  const grafico = useRef<HTMLDivElement>(null);

  const elegir = (id: string | null) => {
    setElegido(id);
    // En el celular la lista queda debajo del gráfico: sin subir, tocar un
    // local parecería no hacer nada.
    const arriba = grafico.current?.getBoundingClientRect().top ?? 0;
    if (arriba < 0) grafico.current?.scrollIntoView();
  };

  // Si al cambiar de período ese local no movió nada, se vuelve a todos.
  const local = locales.find(({ id }) => id === elegido) ?? null;
  const cuenta = local?.total ?? total;
  const mayor = Math.max(1, ...locales.map((uno) => tucusEntregados(uno.total)));

  return (
    <section className="grid rounded-3xl border border-tinta-900/10 bg-white xl:grid-cols-3">
      <div
        ref={grafico}
        className="min-w-0 scroll-mt-20 p-5 sm:p-7 xl:col-span-2 xl:scroll-mt-24"
      >
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h2 className="titulo text-xl text-tinta-900">
              Tucus por {porSemana ? "semana" : "día"}
            </h2>
            <p aria-live="polite" className="mt-1 text-sm text-slate-600">
              {local ? local.nombre : "Todos los locales"}
            </p>
          </div>
          {local && (
            <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              <Link href={`/admin/tucus/locales/${local.id}`} className={ENLACE}>
                Ver sus cargas
              </Link>
              <button
                type="button"
                onClick={() => elegir(null)}
                className={ENLACE}
              >
                Volver a todos
              </button>
            </p>
          )}
        </div>

        <dl className="mt-5 mb-4 flex flex-wrap gap-x-10 gap-y-3">
          {[
            ["Entregados", tucusEntregados(cuenta)] as const,
            ["Usados en beneficios", cuenta.usados] as const,
          ].map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-xs text-slate-500">{rotulo}</dt>
              <dd className="titulo mt-1 text-3xl text-tinta-900 tabular-nums">
                <NumeroVivo valor={valor} />
              </dd>
            </div>
          ))}
        </dl>

        <GraficoDeTucus
          serie={
            local
              ? serie.map((tramo, i) => ({
                  ...tramo,
                  tucus: local.porTramo[i] ?? tramo.tucus,
                }))
              : serie
          }
          porSemana={porSemana}
        />
      </div>

      <div className="min-w-0 border-t border-tinta-900/10 p-5 sm:p-7 xl:border-t-0 xl:border-l">
        <h3 className="titulo text-xl text-tinta-900">Por local</h3>
        <p className="mt-1 text-sm text-slate-500">
          Tocá uno para verlo solo en el gráfico.
        </p>
        <ul className="-mx-3 mt-4 max-h-[26rem] space-y-1 overflow-y-auto px-px py-px">
          {locales.map((uno) => {
            const entregados = tucusEntregados(uno.total);
            const activo = uno.id === local?.id;
            return (
              <li key={uno.id}>
                <button
                  type="button"
                  aria-pressed={activo}
                  onClick={() => elegir(activo ? null : uno.id)}
                  className={cn(
                    "block w-full rounded-2xl px-3 py-2.5 text-left text-sm transition duration-300",
                    activo
                      ? "bg-municipal-50 ring-1 ring-municipal-300"
                      : "hover:bg-slate-50",
                    local && !activo && "opacity-60 hover:opacity-100",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-tinta-900">
                      {uno.nombre}
                    </span>
                    <span className="font-semibold text-tinta-900 tabular-nums">
                      {numero(entregados)}
                      <span className="sr-only"> Tucus entregados</span>
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-1.5 flex h-2 gap-0.5 transition-[width] duration-500 ease-suave"
                    style={{ width: `${Math.max(1, (entregados / mayor) * 100)}%` }}
                  >
                    {(
                      [
                        [uno.total.compras, AZUL],
                        [uno.total.visitas, VERDE],
                      ] as const
                    ).map(
                      ([valor, fondo]) =>
                        valor > 0 && (
                          <span
                            key={fondo}
                            className={cn("basis-0 rounded-[2px]", fondo)}
                            style={{ flexGrow: valor }}
                          />
                        ),
                    )}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <span
                      aria-hidden="true"
                      className={cn("size-2 rounded-[2px]", AMARILLO)}
                    />
                    {numero(uno.total.usados)} usados
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
