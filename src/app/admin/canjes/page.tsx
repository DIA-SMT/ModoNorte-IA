import type { Metadata } from "next";
import Link from "next/link";

import {
  ENLACE,
  EncabezadoDePagina,
  MarcaDeEjemplo,
  MarcoDeTabla,
} from "@/components/admin/piezas";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import { Entrada, Seleccion } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoQr } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import {
  Tabla,
  TablaCabecera,
  TablaCuerpo,
  TablaFila,
  Td,
  Th,
} from "@/components/ui/tabla";
import {
  adminActual,
  comerciosParaFiltro,
  DIAS_DE_SENALES,
  listarCanjesParaAdmin,
  senalesDeAuditoria,
} from "@/lib/admin-datos";
import { estadoEfectivoDelCanje } from "@/lib/canjes";
import {
  ESTADOS_CANJE,
  opcionesDe,
  TONO_ESTADO_CANJE,
} from "@/lib/etiquetas";
import { desdeFechaHoraLocal, fechaYHora } from "@/lib/fechas";
import { esUuid, leerOpcion, primero } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import {
  MINIMO_DE_CANJES_SEGUIDOS,
  MINIMO_PARA_PROPORCION,
  PROPORCION_DE_ANULACIONES,
} from "@/lib/senales";

export const metadata: Metadata = { title: "Canjes" };

const RUTA = "/admin/canjes";
const DIA = 24 * 60 * 60 * 1000;

type Parametros = Record<string, string | string[] | undefined>;

const FORMA_DE_DIA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Un día de un `<input type="date">`, como el instante en que empieza **en
 * Tucumán**. `undefined` si no es una fecha que exista: un valor raro en la
 * URL se ignora, no rompe la página.
 */
function comienzoDelDia(valor: string | undefined): {
  texto: string;
  instante: Date;
} | undefined {
  if (!valor || !FORMA_DE_DIA.test(valor)) return undefined;
  const instante = desdeFechaHoraLocal(`${valor}T00:00`);
  return instante ? { texto: valor, instante } : undefined;
}

/**
 * Todos los canjes, para auditar. Es de **lectura**: desde acá no se confirma,
 * no se anula ni se corrige nada; eso pasa en el mostrador, y queda acá.
 *
 * Es la única pantalla que muestra el nombre completo de quien canjeó. El
 * comercio ve sólo el nombre de pila, y el público, nada.
 */
export default async function CanjesDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);

  const comercioPedido = primero(parametros.comercio);
  const comercioId = esUuid(comercioPedido)
    ? comercioPedido.toLowerCase()
    : undefined;
  const estado = leerOpcion(parametros.estado, ESTADOS_CANJE);
  const desde = comienzoDelDia(primero(parametros.desde));
  const hasta = comienzoDelDia(primero(parametros.hasta));
  const ahora = new Date();

  const [listado, comercios, senales] = await Promise.all([
    listarCanjesParaAdmin({
      comercioId,
      estado,
      desde: desde?.instante,
      // «Hasta el 10» incluye todo el 10: el límite es el comienzo del 11.
      hasta: hasta ? new Date(hasta.instante.getTime() + DIA) : undefined,
      pagina: leerPagina(parametros.pagina),
      ahora,
      quienMira: admin,
    }),
    comerciosParaFiltro(),
    senalesDeAuditoria(ahora, admin),
  ]);

  const filtros = {
    comercio: comercioId,
    estado,
    desde: desde?.texto,
    hasta: hasta?.texto,
  };
  const hayFiltros = Object.values(filtros).some(Boolean);
  const haySenales = senales.pares.length + senales.anulaciones.length > 0;

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Canjes"
        bajada="Cada código que pidió un vecino y qué pasó con él. Es sólo de lectura: los canjes se confirman y se anulan en el mostrador de cada local."
      />

      <section
        aria-labelledby="titulo-senales"
        className="rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-7"
      >
        <p className="volanta text-slate-500">Para revisar</p>
        <h2 id="titulo-senales" className="titulo mt-3 text-xl text-tinta-900">
          {haySenales
            ? "Casos que conviene mirar"
            : "Nada llama la atención"}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Son dos reglas fijas sobre los canjes confirmados de los últimos{" "}
          {DIAS_DE_SENALES} días, no una evaluación automática: un mismo vecino
          con {MINIMO_DE_CANJES_SEGUIDOS} o más canjes en un mismo local dentro
          de 24 horas, y locales que anularon el{" "}
          {Math.round(PROPORCION_DE_ANULACIONES * 100)} % o más de lo que
          confirmaron (con al menos {MINIMO_PARA_PROPORCION} canjes). Que un
          caso aparezca acá no quiere decir que haya algo mal: es por dónde
          empezar a mirar.
          {senales.parcial &&
            " Hubo más canjes de los que se analizan de una vez: se miraron los más recientes."}
        </p>

        {haySenales && (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {senales.pares.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-tinta-900">
                  Muchos canjes de una misma persona en un local
                </h3>
                <ul className="mt-2 divide-y divide-tinta-900/10">
                  {senales.pares.map((par) => (
                    <li
                      key={`${par.vecino}-${par.comercio.id}-${par.desde.getTime()}`}
                      className="py-2.5 text-sm text-slate-700"
                    >
                      <span className="font-medium text-tinta-900">
                        {par.vecino}
                      </span>{" "}
                      en{" "}
                      <Link
                        href={`${RUTA}?comercio=${par.comercio.id}`}
                        className={ENLACE}
                      >
                        {par.comercio.nombre}
                      </Link>
                      : {par.cantidad} canjes entre el{" "}
                      {fechaYHora(par.desde, ahora)} y el{" "}
                      {fechaYHora(par.hasta, ahora)}.
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {senales.anulaciones.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-tinta-900">
                  Locales con muchas anulaciones
                </h3>
                <ul className="mt-2 divide-y divide-tinta-900/10">
                  {senales.anulaciones.map((caso) => (
                    <li
                      key={caso.comercio.id}
                      className="py-2.5 text-sm text-slate-700"
                    >
                      <Link
                        href={`${RUTA}?comercio=${caso.comercio.id}&estado=ANULADO`}
                        className={ENLACE}
                      >
                        {caso.comercio.nombre}
                      </Link>
                      : anuló {caso.anulados} de {caso.confirmados} canjes
                      confirmados ({Math.round(caso.proporcion * 100)} %).
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      <form
        method="get"
        action={RUTA}
        className="grid gap-3 rounded-3xl border border-tinta-900/10 bg-white p-4 sm:grid-cols-2 sm:items-end sm:p-5 lg:grid-cols-[1fr_12rem_10rem_10rem_auto]"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="comercio"
            className="block text-sm font-medium text-slate-700"
          >
            Comercio
          </label>
          <Seleccion
            name="comercio"
            defaultValue={comercioId ?? ""}
            placeholder="Todos los comercios"
            opciones={comercios.map((comercio) => ({
              valor: comercio.id,
              etiqueta: comercio.nombre,
            }))}
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="estado"
            className="block text-sm font-medium text-slate-700"
          >
            Estado
          </label>
          <Seleccion
            name="estado"
            defaultValue={estado ?? ""}
            placeholder="Todos"
            opciones={opcionesDe(ESTADOS_CANJE)}
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="desde"
            className="block text-sm font-medium text-slate-700"
          >
            Pedidos desde
          </label>
          <Entrada name="desde" type="date" defaultValue={desde?.texto ?? ""} />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="hasta"
            className="block text-sm font-medium text-slate-700"
          >
            Hasta
          </label>
          <Entrada name="hasta" type="date" defaultValue={hasta?.texto ?? ""} />
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className={estilosBoton("primario", "md")}>
            Filtrar
          </button>
          {hayFiltros && (
            <Link href={RUTA} className={ENLACE}>
              Limpiar
            </Link>
          )}
        </div>
      </form>

      {listado.total === 0 ? (
        <EstadoVacio
          icono={IconoQr}
          titulo={
            hayFiltros
              ? "Ningún canje coincide con esos filtros"
              : "Todavía no hay canjes"
          }
          descripcion={
            hayFiltros
              ? "Probá con otro rango de fechas o con otro estado."
              : "Cuando un vecino pida un cupón, va a aparecer acá."
          }
        />
      ) : (
        <>
          <p className="text-sm text-slate-500" aria-live="polite">
            {listado.total === 1 ? "1 canje" : `${listado.total} canjes`} ·
            fechas en hora de Tucumán
          </p>

          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Pedido</Th>
                  <Th>Comercio</Th>
                  <Th>Cupón</Th>
                  <Th>Vecino</Th>
                  <Th>Estado</Th>
                  <Th>Qué pasó</Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {listado.canjes.map((canje) => {
                  const efectivo = estadoEfectivoDelCanje(canje, ahora);
                  return (
                    <TablaFila key={canje.id}>
                      <Td className="whitespace-nowrap">
                        {fechaYHora(canje.emitidoEn, ahora)}
                      </Td>
                      <Td>
                        <div className="flex min-w-[10rem] flex-wrap items-center gap-2">
                          <Link
                            href={`/admin/comercios/${canje.cupon.comercio.id}`}
                            className="font-medium text-tinta-900 underline-offset-4 hover:underline"
                          >
                            {canje.cupon.comercio.nombre}
                          </Link>
                          {canje.cupon.comercio.esEjemplo && <MarcaDeEjemplo />}
                        </div>
                      </Td>
                      <Td>
                        <span className="block min-w-[10rem]">
                          {canje.cupon.titulo}
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap">
                        {canje.usuario.nombre}
                      </Td>
                      <Td>
                        <Badge tono={TONO_ESTADO_CANJE[efectivo]} conPunto>
                          {ESTADOS_CANJE[efectivo]}
                        </Badge>
                      </Td>
                      <Td className="whitespace-nowrap text-slate-600">
                        {canje.canjeadoEn && (
                          <span className="block">
                            Confirmado el {fechaYHora(canje.canjeadoEn, ahora)}
                          </span>
                        )}
                        {canje.estado === "ANULADO" && (
                          <span className="block">
                            {canje.anuladoEn
                              ? `Anulado el ${fechaYHora(canje.anuladoEn, ahora)}`
                              : "Anulado"}
                          </span>
                        )}
                        {efectivo === "VENCIDO" && (
                          <span className="block">
                            Venció el {fechaYHora(canje.expiraEn, ahora)}
                          </span>
                        )}
                        {efectivo === "EMITIDO" && (
                          <span className="block">
                            Vence el {fechaYHora(canje.expiraEn, ahora)}
                          </span>
                        )}
                      </Td>
                    </TablaFila>
                  );
                })}
              </TablaCuerpo>
            </Tabla>
          </MarcoDeTabla>

          <Paginacion
            pagina={listado.pagina}
            paginas={listado.paginas}
            ruta={RUTA}
            parametros={filtros}
          />
        </>
      )}
    </div>
  );
}
