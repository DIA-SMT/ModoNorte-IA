import type { Metadata } from "next";
import Link from "next/link";

import { GraficoDeAtenciones, GraficoDeTucus } from "@/components/admin/graficos";
import { ENLACE, EncabezadoDePagina, Seccion } from "@/components/admin/piezas";
import {
  Avance,
  CifrasDeTucus,
  Codigos,
  Filtros,
  Horarios,
  Indicador,
  Locales,
  SinDatos,
} from "@/components/admin/tablero";
import { Barras } from "@/components/plataforma/barras";
import { adminActual } from "@/lib/admin-datos";
import { RUBROS } from "@/lib/etiquetas";
import { primero } from "@/lib/filtros-publicos";
import {
  DIAS_DE_LA_SEMANA,
  leerPeriodo,
  PERIODOS,
  textoDeEspera,
  totalDe,
  tucusEntregados,
} from "@/lib/tablero";
import { datosDelTablero } from "@/lib/tablero-datos";
import { formatearPesos, formatearTucus } from "@/lib/tucus";

export const metadata: Metadata = { title: "Datos" };

const LOCALES_A_LA_VISTA = 8;

const numero = (valor: number) => valor.toLocaleString("es-AR");

type Parametros = Record<string, string | string[] | undefined>;

/**
 * El tablero de la administración: cómo viene el programa, de un vistazo.
 *
 * Es la versión de trabajo de `/datos`. Allá los números chicos se tapan y no
 * hay nombres de locales, porque es público; acá van exactos y local por
 * local. Lo que pide una decisión no está acá sino en el Resumen.
 *
 * Los filtros valen para toda la pantalla: ninguna tarjeta mira otro período.
 */
export default async function DatosDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  const ahora = new Date();
  const dias = leerPeriodo(primero(parametros.dias));
  const tablero = await datosDelTablero({
    ahora,
    dias,
    origenPedido: primero(parametros.datos),
    quienMira: admin,
  });

  const { origen, atenciones, personas, codigos, horarios, postulaciones } = tablero;
  const total = totalDe(atenciones.actual);
  const entregados = tucusEntregados(tablero.tucus.actual);
  const etiqueta = PERIODOS.find((periodo) => periodo.dias === dias)?.etiqueta ?? "";
  const ocultos = tablero.locales.length - LOCALES_A_LA_VISTA;
  const sinMovimiento = tablero.localesAdheridos - tablero.localesConMovimiento;

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Datos"
        bajada={`Cómo viene el programa en los últimos ${etiqueta}, comparado con los ${etiqueta} anteriores.`}
      />

      <Filtros ruta="/admin/datos" dias={dias} tablero={tablero} ahora={ahora} />

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          rotulo="Compras con Tucus"
          valor={atenciones.actual.compra}
          antes={atenciones.anterior.compra}
          nota={`${formatearPesos(tablero.importeCentavos)} en compras · ${formatearTucus(entregados)} entregados`}
        />
        <Indicador
          rotulo="Beneficios canjeados"
          valor={atenciones.actual.canje}
          antes={atenciones.anterior.canje}
          nota={`${numero(tablero.beneficiosALaVista)} a la vista hoy`}
        />
        <Indicador
          rotulo="Personas que participaron"
          valor={personas.actual}
          antes={personas.anterior}
          nota="Compraron, canjearon o visitaron algún local."
        />
        <Indicador
          rotulo="Locales con movimiento"
          valor={tablero.localesConMovimiento}
          nota={
            tablero.localesAdheridos === 0
              ? "Todavía no hay locales adheridos."
              : sinMovimiento > 0
                ? `De ${numero(tablero.localesAdheridos)} adheridos: ${numero(sinMovimiento)} sin movimiento.`
                : `Todos los adheridos (${numero(tablero.localesAdheridos)}).`
          }
        >
          <Avance parte={tablero.localesConMovimiento} todo={tablero.localesAdheridos} />
        </Indicador>
      </dl>

      <div className="grid gap-4 xl:grid-cols-3">
        <Seccion
          titulo={dias === 84 ? "Movimiento por semana" : "Movimiento por día"}
          nota={`${numero(total)} ${total === 1 ? "atención" : "atenciones"} en el mostrador. Una compra que también sumó la visita cuenta una sola vez.`}
          className="min-w-0 xl:col-span-2"
        >
          {total > 0 ? (
            <GraficoDeAtenciones
              // Al cambiar de período la columna elegida ya no existe.
              key={`${dias}-${origen}`}
              serie={tablero.serie}
              porSemana={dias === 84}
            />
          ) : (
            <SinDatos>
              No hubo movimiento en este período. Cuando los locales carguen
              compras, canjes o visitas, acá se va a ver día por día.
            </SinDatos>
          )}
        </Seccion>

        <Seccion titulo="Códigos de beneficios" nota="Los que se pidieron en el período.">
          {codigos.pedidos > 0 ? (
            <Codigos codigos={codigos} />
          ) : (
            <SinDatos>Nadie pidió un código en este período.</SinDatos>
          )}
        </Seccion>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Seccion
          titulo={dias === 84 ? "Tucus por semana" : "Tucus por día"}
          nota="Para arriba, los que entregaron los locales. Para abajo, los que se usaron para pagar beneficios."
          className="min-w-0 xl:col-span-2"
        >
          {entregados + tablero.tucus.actual.usados > 0 ? (
            <GraficoDeTucus
              key={`${dias}-${origen}`}
              serie={tablero.serie}
              porSemana={dias === 84}
            />
          ) : (
            <SinDatos>No se entregaron ni se usaron Tucus en este período.</SinDatos>
          )}
        </Seccion>

        <Seccion titulo="Tucus">
          <CifrasDeTucus tucus={tablero.tucus} />
        </Seccion>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion
          titulo="Días y horarios"
          nota={
            horarios.pico
              ? `Lo más movido: ${DIAS_DE_LA_SEMANA[horarios.pico.dia]?.toLowerCase()} de ${horarios.pico.franja} a ${horarios.pico.franja + 2} h.`
              : "Atenciones por día de la semana y hora."
          }
          className="min-w-0"
        >
          {horarios.maximo > 0 ? (
            <Horarios mapa={horarios} />
          ) : (
            <SinDatos>Todavía no hay movimiento para comparar horarios.</SinDatos>
          )}
        </Seccion>

        <Seccion titulo="Por rubro" nota="Atenciones de los locales de cada rubro." className="min-w-0">
          {total > 0 ? (
            <Barras
              unidad="atenciones"
              datos={tablero.rubros.map(({ rubro, total: valor }) => ({
                nombre: RUBROS[rubro],
                valor,
              }))}
            />
          ) : (
            <SinDatos>Todavía no hay movimiento para comparar rubros.</SinDatos>
          )}
        </Seccion>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Seccion
          titulo="Locales con más movimiento"
          nota={ocultos > 0 ? `Los primeros ${LOCALES_A_LA_VISTA} de ${numero(tablero.locales.length)}.` : undefined}
          className="min-w-0 xl:col-span-2"
        >
          {tablero.locales.length > 0 ? (
            <Locales locales={tablero.locales.slice(0, LOCALES_A_LA_VISTA)} />
          ) : (
            <SinDatos>Ningún local tuvo movimiento en este período.</SinDatos>
          )}
        </Seccion>

        <div className="grid min-w-0 content-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <Seccion titulo="Beneficios más canjeados">
            {tablero.beneficios.length > 0 ? (
              <ol className="space-y-4 text-sm">
                {tablero.beneficios.map((beneficio) => (
                  <li key={beneficio.id} className="flex items-start gap-4">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-tinta-900">{beneficio.titulo}</span>
                      <span className="text-slate-500">{beneficio.local}</span>
                    </span>
                    <span className="font-semibold text-tinta-900 tabular-nums">
                      {numero(beneficio.canjes)}
                      <span className="sr-only"> canjes</span>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <SinDatos>No se canjeó ningún beneficio en este período.</SinDatos>
            )}
          </Seccion>

          <Seccion titulo="Postulaciones">
            <dl className="space-y-3 text-sm">
              {[
                ["Recibidas", numero(postulaciones.recibidas)],
                ["Aceptadas", numero(postulaciones.aceptadas)],
                ["Rechazadas", numero(postulaciones.rechazadas)],
                [
                  "Tiempo medio de respuesta",
                  postulaciones.horasHastaResponder === null
                    ? "—"
                    : textoDeEspera(postulaciones.horasHastaResponder),
                ],
              ].map(([rotulo, valor]) => (
                <div key={rotulo} className="flex justify-between gap-4">
                  <dt className="text-slate-600">{rotulo}</dt>
                  <dd className="text-right font-medium text-tinta-900 tabular-nums">{valor}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-sm">
              <Link href="/admin/postulaciones" className={ENLACE}>
                {postulaciones.esperando > 0
                  ? `${numero(postulaciones.esperando)} para revisar`
                  : "Ver las postulaciones"}
              </Link>
            </p>
          </Seccion>
        </div>
      </div>

      <p className="text-sm text-slate-500">
        Lo anulado no cuenta. La versión pública, sin locales y con los números
        chicos tapados, está en{" "}
        <Link href="/datos" className={ENLACE}>
          Datos del sitio
        </Link>
        .
      </p>
    </div>
  );
}
