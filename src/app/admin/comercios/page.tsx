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
import { IconoTienda } from "@/components/ui/iconos";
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
  contarComerciosPorEstado,
  listarComerciosParaAdmin,
} from "@/lib/admin-datos";
import { cn } from "@/lib/cn";
import {
  ESTADOS_COMERCIO,
  opcionesDe,
  RUBROS,
  TONO_ESTADO_COMERCIO,
  ubicacionDeLocal,
} from "@/lib/etiquetas";
import { fechaLarga } from "@/lib/fechas";
import {
  LARGO_MAXIMO_BUSQUEDA,
  leerBusqueda,
  leerOpcion,
  leerRubro,
} from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";

export const metadata: Metadata = { title: "Comercios" };

const RUTA = "/admin/comercios";

type Parametros = Record<string, string | string[] | undefined>;

/** La URL del listado con esos filtros. Los vacíos no se escriben. */
function hrefCon(filtros: Record<string, string | undefined>): string {
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor) consulta.set(clave, valor);
  }
  const texto = consulta.toString();
  return texto ? `${RUTA}?${texto}` : RUTA;
}

/**
 * Todos los comercios, con las altas pendientes primero.
 *
 * Los filtros viven en la URL, como en las páginas públicas: andan sin
 * JavaScript, se pueden mandar por chat («mirá éste») y sobreviven al botón de
 * atrás. Todo lo que llega por ahí se valida antes de ir a la base.
 */
export default async function ComerciosDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);

  const estado = leerOpcion(parametros.estado, ESTADOS_COMERCIO);
  const rubro = leerRubro(parametros.rubro);
  const q = leerBusqueda(parametros.q);

  const [listado, porEstado] = await Promise.all([
    listarComerciosParaAdmin({
      estado,
      rubro,
      q,
      pagina: leerPagina(parametros.pagina),
      quienMira: admin,
    }),
    contarComerciosPorEstado(),
  ]);

  const ahora = new Date();
  const hayFiltros = Boolean(estado || rubro || q);
  const todos = porEstado.PENDIENTE + porEstado.APROBADO + porEstado.RECHAZADO;

  const pestanias = [
    { valor: undefined, texto: "Todos", cantidad: todos },
    { valor: "PENDIENTE", texto: "Pendientes", cantidad: porEstado.PENDIENTE },
    { valor: "APROBADO", texto: "Aprobados", cantidad: porEstado.APROBADO },
    {
      valor: "RECHAZADO",
      texto: "Rechazados o suspendidos",
      cantidad: porEstado.RECHAZADO,
    },
  ] as const;

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Comercios"
        bajada="Las altas que pidieron los locales del Mercado. Aprobar una la publica en el directorio; rechazarla o suspenderla la saca, con un motivo que el comerciante lee en su panel."
      />

      <nav aria-label="Filtrar por estado">
        <ul className="flex flex-wrap gap-2">
          {pestanias.map((pestania) => {
            const actual = pestania.valor === estado;
            return (
              <li key={pestania.texto}>
                <Link
                  href={hrefCon({ estado: pestania.valor, rubro, q })}
                  aria-current={actual ? "true" : undefined}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-300",
                    actual
                      ? "border-tinta-900 bg-tinta-900 text-white"
                      : "border-tinta-900/15 bg-white text-slate-700 hover:border-tinta-900/40 hover:text-tinta-900",
                  )}
                >
                  {pestania.texto}
                  <span
                    className={cn(
                      "tabular-nums",
                      actual ? "text-white/70" : "text-slate-400",
                    )}
                  >
                    {pestania.cantidad}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <form
        method="get"
        action={RUTA}
        role="search"
        className="grid gap-3 rounded-3xl border border-tinta-900/10 bg-white p-4 sm:grid-cols-[1fr_14rem_auto] sm:items-end sm:p-5"
      >
        {/* El estado elegido en las pestañas se conserva al buscar. */}
        {estado && <input type="hidden" name="estado" value={estado} />}
        <div className="space-y-1.5">
          <label htmlFor="q" className="block text-sm font-medium text-slate-700">
            Buscar
          </label>
          <Entrada
            name="q"
            type="search"
            defaultValue={q}
            maxLength={LARGO_MAXIMO_BUSQUEDA}
            placeholder="Nombre, número de local, responsable, CUIT o correo"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="rubro"
            className="block text-sm font-medium text-slate-700"
          >
            Rubro
          </label>
          <Seleccion
            name="rubro"
            defaultValue={rubro ?? ""}
            placeholder="Todos los rubros"
            opciones={opcionesDe(RUBROS)}
          />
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
          icono={IconoTienda}
          titulo={
            hayFiltros
              ? "Ningún comercio coincide con esos filtros"
              : "Todavía no hay comercios"
          }
          descripcion={
            hayFiltros
              ? "Probá con otro estado o con menos palabras."
              : "Cuando un local pida el alta desde «Negocios», va a aparecer acá."
          }
        />
      ) : (
        <>
          <p className="text-sm text-slate-500" aria-live="polite">
            {listado.total === 1 ? "1 comercio" : `${listado.total} comercios`}
          </p>

          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Local</Th>
                  <Th>Rubro</Th>
                  <Th>Responsable</Th>
                  <Th>Estado</Th>
                  <Th>Pidió el alta</Th>
                  <Th className="text-right">Cupones</Th>
                  <Th>
                    <span className="sr-only">Acciones</span>
                  </Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {listado.comercios.map((comercio) => (
                  <TablaFila key={comercio.id}>
                    <Td>
                      <div className="flex min-w-[12rem] flex-wrap items-center gap-2">
                        <Link
                          href={`${RUTA}/${comercio.id}`}
                          className="font-semibold text-tinta-900 underline-offset-4 hover:underline"
                        >
                          {comercio.nombre}
                        </Link>
                        {comercio.esEjemplo && <MarcaDeEjemplo />}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">{RUBROS[comercio.rubro]}</Td>
                    <Td>{comercio.responsable}</Td>
                    <Td>
                      <Badge tono={TONO_ESTADO_COMERCIO[comercio.estado]} conPunto>
                        {ESTADOS_COMERCIO[comercio.estado]}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {fechaLarga(comercio.creadoEn, ahora)}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {comercio._count.cupones}
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <Link href={`${RUTA}/${comercio.id}`} className={ENLACE}>
                        {comercio.estado === "PENDIENTE" ? "Revisar" : "Ver"}
                        <span className="sr-only"> {comercio.nombre}</span>
                      </Link>
                    </Td>
                  </TablaFila>
                ))}
              </TablaCuerpo>
            </Tabla>
          </MarcoDeTabla>

          <Paginacion
            pagina={listado.pagina}
            paginas={listado.paginas}
            ruta={RUTA}
            parametros={{ estado, rubro, q: q || undefined }}
          />
        </>
      )}
    </div>
  );
}
