import type { Metadata } from "next";
import Link from "next/link";

import {
  levantarPausaDesdeAdmin,
  pausarCuponDesdeAdmin,
} from "@/actions/admin";
import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
import {
  ENLACE,
  EncabezadoDePagina,
  MarcaDeEjemplo,
} from "@/components/admin/piezas";
import { AlTope } from "@/components/canje/al-tope";
import { Alerta, type TipoAlerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import { Casilla, Seleccion } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoEtiqueta } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import {
  adminActual,
  comerciosParaFiltro,
  listarCuponesParaAdmin,
  type CuponEnListaDeAdmin,
} from "@/lib/admin-datos";
import {
  puedeLevantarsePausa,
  puedePausarseDesdeAdmin,
} from "@/lib/admin-reglas";
import { estadoPublicoDelCupon } from "@/lib/cupones";
import {
  ESTADOS_COMERCIO,
  ESTADOS_CUPON,
  opcionesDe,
  TONO_ESTADO_CUPON,
} from "@/lib/etiquetas";
import { textoDesde, textoHasta } from "@/lib/fechas";
import { esUuid, leerOpcion, primero } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";

export const metadata: Metadata = { title: "Cupones" };

const RUTA = "/admin/cupones";

type Parametros = Record<string, string | string[] | undefined>;

/** Lo que las acciones de pausa dejan en la URL. */
const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  pausado: {
    tipo: "exito",
    texto:
      "El cupón quedó pausado: ya no se ve ni se puede canjear. El comerciante lee el motivo en su panel y no puede reanudarlo.",
  },
  reanudado: {
    tipo: "exito",
    texto: "Se levantó la pausa municipal: el cupón volvió a estar publicado.",
  },
};

/** Por qué un cupón publicado no se está viendo, dicho corto. */
function notaDeVisibilidad(
  cupon: CuponEnListaDeAdmin,
  ahora: Date,
): string | null {
  if (cupon.estado !== "PUBLICADO") return null;

  switch (
    estadoPublicoDelCupon(
      { ...cupon, estadoDelComercio: cupon.comercio.estado },
      ahora,
    )
  ) {
    case "vigente":
    case "pausado":
      return null;
    case "todavia-no":
      return `Todavía no empezó. ${textoDesde(cupon.vigenteDesde, ahora)}.`;
    case "vencido":
      return "Venció: ya no se ve.";
    case "agotado":
      return "Se agotó el cupo: ya no se ve.";
    case "no-publicado":
      return `No se ve: el local está «${ESTADOS_COMERCIO[cupon.comercio.estado].toLowerCase()}».`;
  }
}

/**
 * Todos los cupones de todos los comercios.
 *
 * La Municipalidad no modera cada cupón —se publican sin revisión previa—,
 * pero puede **pausar** uno, con motivo. Acá se hace eso y nada más: no se
 * edita ni se borra el cupón de nadie.
 *
 * Van como tarjetas y no como tabla porque cada uno puede abrir un formulario
 * (el motivo de la pausa), y un formulario adentro de una fila de tabla no
 * entra en un celular.
 */
export default async function CuponesDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [, parametros] = await Promise.all([adminActual(), searchParams]);

  const estado = leerOpcion(parametros.estado, ESTADOS_CUPON);
  const comercioPedido = primero(parametros.comercio);
  const comercioId = esUuid(comercioPedido)
    ? comercioPedido.toLowerCase()
    : undefined;
  const aLaVista = primero(parametros.vista) === "1";
  const ahora = new Date();

  const [listado, comercios] = await Promise.all([
    listarCuponesParaAdmin({
      estado,
      comercioId,
      aLaVista,
      pagina: leerPagina(parametros.pagina),
      ahora,
    }),
    comerciosParaFiltro(),
  ]);

  const filtros = {
    estado,
    comercio: comercioId,
    vista: aLaVista ? "1" : undefined,
  };
  const hayFiltros = Boolean(estado || comercioId || aLaVista);

  // A dónde vuelve la acción: este mismo listado, con sus filtros y su página.
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor) consulta.set(clave, valor);
  }
  if (listado.pagina > 1) consulta.set("pagina", String(listado.pagina));
  const volver = consulta.size > 0 ? `${RUTA}?${consulta}` : RUTA;

  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Cupones"
        bajada="Los cupones se publican sin revisión previa. Si uno no corresponde, se puede pausar con un motivo: deja de verse y de canjearse hasta que se levante la pausa."
      />

      {aviso && (
        <>
          <AlTope clave={clave} />
          <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>
        </>
      )}

      <form
        method="get"
        action={RUTA}
        className="grid gap-3 rounded-3xl border border-tinta-900/10 bg-white p-4 sm:grid-cols-2 sm:items-end sm:p-5 lg:grid-cols-[14rem_1fr_auto_auto]"
      >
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
            placeholder="Todos los estados"
            opciones={opcionesDe(ESTADOS_CUPON)}
          />
        </div>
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
        <div className="pb-2">
          <Casilla
            name="vista"
            value="1"
            defaultChecked={aLaVista}
            etiqueta="A la vista ahora"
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
          icono={IconoEtiqueta}
          titulo={
            hayFiltros
              ? "Ningún cupón coincide con esos filtros"
              : "Todavía no hay cupones"
          }
          descripcion={
            hayFiltros
              ? "Probá con otro estado o con otro comercio."
              : "Cuando un local cargue uno, va a aparecer acá."
          }
        />
      ) : (
        <>
          <p className="text-sm text-slate-500" aria-live="polite">
            {listado.total === 1 ? "1 cupón" : `${listado.total} cupones`}
          </p>

          <ul className="space-y-3">
            {listado.cupones.map((cupon) => {
              const visible =
                estadoPublicoDelCupon(
                  { ...cupon, estadoDelComercio: cupon.comercio.estado },
                  ahora,
                ) === "vigente";
              const nota = notaDeVisibilidad(cupon, ahora);
              const campos = { id: cupon.id, volver };

              return (
                <li
                  key={cupon.id}
                  className="rounded-3xl border border-tinta-900/10 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
                    <span
                      aria-hidden="true"
                      className={`titulo grid size-12 shrink-0 -rotate-6 place-items-center rounded-full px-1 text-center text-xs leading-none break-words text-tinta-950 ${
                        visible ? "bg-acento-400" : "bg-slate-200"
                      }`}
                    >
                      {cupon.sello}
                    </span>

                    <div className="min-w-0 flex-1 basis-64">
                      <h2 className="titulo text-lg break-words text-tinta-900">
                        {cupon.titulo}
                      </h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                        <Link
                          href={`/admin/comercios/${cupon.comercio.id}`}
                          className={ENLACE}
                        >
                          {cupon.comercio.nombre}
                        </Link>
                        {cupon.comercio.esEjemplo && <MarcaDeEjemplo />}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        {textoHasta(cupon.vigenteHasta, ahora, { conHora: true })}{" "}
                        ·{" "}
                        <span className="tabular-nums">
                          {cupon.cupoTotal === null
                            ? `${cupon.canjesRealizados} ${cupon.canjesRealizados === 1 ? "canje" : "canjes"}, sin tope`
                            : `${cupon.canjesRealizados} de ${cupon.cupoTotal} canjes`}
                        </span>
                      </p>
                      {nota && (
                        <p className="mt-1 text-sm text-slate-500">{nota}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Badge tono={TONO_ESTADO_CUPON[cupon.estado]} conPunto>
                        {ESTADOS_CUPON[cupon.estado]}
                      </Badge>
                      {cupon.pausadoPorAdmin && (
                        <Badge tono="rojo">Pausa municipal</Badge>
                      )}
                      {visible && <Badge tono="azul">A la vista</Badge>}
                    </div>
                  </div>

                  {cupon.pausadoPorAdmin && cupon.motivoPausa?.trim() && (
                    <div className="mt-4 max-w-2xl">
                      <p className="text-sm font-medium text-slate-700">
                        Motivo de la pausa
                      </p>
                      <blockquote className="mt-1.5 rounded-2xl border border-red-200 bg-red-50/60 px-4 py-3 whitespace-pre-line text-tinta-900">
                        {cupon.motivoPausa.trim()}
                      </blockquote>
                    </div>
                  )}

                  {(puedePausarseDesdeAdmin(cupon).ok ||
                    puedeLevantarsePausa(cupon).ok) && (
                    <div className="mt-4">
                      {puedePausarseDesdeAdmin(cupon).ok && (
                        <AccionConMotivo
                          accion={pausarCuponDesdeAdmin}
                          campos={campos}
                          etiqueta="¿Por qué se pausa este cupón?"
                          ayuda="Lo lee el comerciante en su panel. Mientras dure la pausa no puede editarlo ni reanudarlo."
                          textoDeEnvio="Pausar el cupón"
                          confirmacion={`¿Pausar «${cupon.titulo}»? Deja de verse y de canjearse en el acto.`}
                        >
                          Pausar…
                          <span className="sr-only"> {cupon.titulo}</span>
                        </AccionConMotivo>
                      )}
                      {puedeLevantarsePausa(cupon).ok && (
                        <AccionDirecta
                          accion={levantarPausaDesdeAdmin}
                          campos={campos}
                          variante="contorno"
                          confirmacion={`¿Levantar la pausa de «${cupon.titulo}»? Vuelve a estar publicado.`}
                        >
                          Levantar la pausa
                          <span className="sr-only"> de {cupon.titulo}</span>
                        </AccionDirecta>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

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
