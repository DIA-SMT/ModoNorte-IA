import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  aprobarComercio,
  reabrirComercio,
  rechazarComercio,
  suspenderComercio,
} from "@/actions/admin";
import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
import { GraficoDeAtenciones } from "@/components/tablero/graficos";
import {
  Cifra,
  Dato,
  ENLACE,
  GrillaDeCifras,
  MarcaDeEjemplo,
  Seccion,
} from "@/components/admin/piezas";
import { AlTope } from "@/components/canje/al-tope";
import { Alerta, type TipoAlerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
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
  obtenerComercioParaAdmin,
  type ComercioParaAdmin,
} from "@/lib/admin-datos";
import {
  decisionesPosibles,
  OCULTO_EN_DEMO,
  puedeDecidirSobre,
} from "@/lib/admin-reglas";
import { formatearCuit } from "@/lib/cuit";
import { estadoPublicoDelCupon } from "@/lib/cupones";
import {
  ACCIONES_DE_ADMIN,
  ESTADOS_COMERCIO,
  ESTADOS_CUPON,
  ROLES,
  RUBROS,
  TONO_ACCION_DE_ADMIN,
  TONO_ESTADO_COMERCIO,
  TONO_ESTADO_CUPON,
  ubicacionDeLocal,
} from "@/lib/etiquetas";
import { fechaYHora, textoHasta } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { totalDe } from "@/lib/tablero";
import { serieDelLocal } from "@/lib/tablero-datos";

export const metadata: Metadata = { title: "Comercio" };

type Parametros = Record<string, string | string[] | undefined>;

/** Lo que las acciones de `src/actions/admin.ts` dejan en la URL. */
const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  aprobado: {
    tipo: "exito",
    texto:
      "El alta quedó aprobada. El local ya aparece en el directorio y puede publicar cupones.",
  },
  rechazado: {
    tipo: "exito",
    texto:
      "El alta quedó rechazada. El comerciante ve el motivo en su panel y puede corregir y volver a enviarla.",
  },
  suspendido: {
    tipo: "exito",
    texto:
      "El local quedó suspendido: salió del directorio, sus cupones dejaron de verse y los códigos que tenía emitidos ya no se pueden confirmar.",
  },
  reabierto: {
    tipo: "exito",
    texto: "El alta volvió a quedar pendiente de revisión.",
  },
};

/** Qué dice el recuadro de la decisión según en qué está el alta. */
function textoDeEstado(comercio: ComercioParaAdmin): {
  titulo: string;
  texto: string;
} {
  switch (comercio.estado) {
    case "PENDIENTE":
      return {
        titulo: "Esta alta espera tu revisión",
        texto:
          "Hasta que se apruebe, el local no aparece en el directorio y sus cupones quedan en borrador.",
      };
    case "APROBADO":
      return {
        titulo: "El local está publicado",
        texto:
          "Aparece en el directorio y publica cupones sin revisión previa. Los cambios de su ficha se revisan antes de verse, en «Revisiones». Si hace falta sacarlo, se suspende con un motivo.",
      };
    case "RECHAZADO":
      return {
        titulo: "El local no está publicado",
        texto:
          "Fue rechazado o suspendido: no aparece en el directorio y nada suyo se puede canjear. El comerciante sigue entrando a su panel, donde ve el motivo.",
      };
  }
}

/**
 * La ficha completa de un comercio: lo que ve el público, lo que no, la cuenta
 * que lo pidió, sus cupones, sus números y todo lo que la Municipalidad decidió
 * sobre él.
 *
 * Es la única pantalla del sitio donde aparecen el responsable, el CUIT y los
 * datos de la cuenta. Por eso el id se valida, la consulta está en
 * `admin-datos.ts` y la página vuelve a pedir el rol aunque el layout ya lo
 * haya hecho.
 */
export default async function ComercioDeAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Parametros>;
}) {
  const [admin, { id }, parametros] = await Promise.all([
    adminActual(),
    params,
    searchParams,
  ]);

  const ahora = new Date();
  const comercio = await obtenerComercioParaAdmin(id, ahora, admin);
  if (!comercio) notFound();
  const serie = await serieDelLocal(comercio, ahora, admin);

  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  const decisiones = decisionesPosibles(comercio.estado);
  // Sólo para avisarlo: lo que niega es la escritura, contra la base.
  const alcance = puedeDecidirSobre(admin, comercio);
  const estado = textoDeEstado(comercio);
  const campos = { id: comercio.id };
  const { numeros } = comercio;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/comercios"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-tinta-900"
      >
        <IconoFlechaIzquierda className="size-4" />
        Todos los comercios
      </Link>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="titulo min-w-0 text-3xl break-words text-tinta-900 sm:text-4xl">
          {comercio.nombre}
        </h1>
        <Badge tono={TONO_ESTADO_COMERCIO[comercio.estado]} conPunto>
          {ESTADOS_COMERCIO[comercio.estado]}
        </Badge>
        {comercio.esEjemplo && <MarcaDeEjemplo />}
      </div>

      {aviso && (
        <>
          <AlTope clave={clave} />
          <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>
        </>
      )}

      {!alcance.ok && (
        <Alerta tipo="advertencia" titulo="Estás en una cuenta de demostración">
          Este comercio no es de ejemplo: sus datos restringidos están ocultos
          y no se puede decidir sobre él ni sobre sus cupones desde la
          demostración.
        </Alerta>
      )}

      {comercio.esEjemplo && (
        <Alerta tipo="advertencia" titulo="Es un comercio de ejemplo">
          Lo cargó el sistema para demostración: no hay un comerciante real
          detrás, y sus datos son inventados.
        </Alerta>
      )}

      <section
        aria-labelledby="titulo-decision"
        className={
          comercio.estado === "PENDIENTE"
            ? "rounded-3xl border border-acento-500 bg-acento-50 p-5 sm:p-7"
            : "rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-7"
        }
      >
        <p className="volanta text-slate-600">Decisión municipal</p>
        <h2 id="titulo-decision" className="titulo mt-3 text-2xl text-tinta-900">
          {estado.titulo}
        </h2>
        <p className="mt-2 max-w-2xl leading-relaxed text-slate-700">
          {estado.texto}
        </p>

        {comercio.motivoRechazo?.trim() && (
          <div className="mt-4 max-w-2xl">
            <p className="text-sm font-medium text-slate-700">
              Motivo que ve el comerciante
            </p>
            <blockquote className="mt-1.5 rounded-2xl border border-red-200 bg-white px-4 py-3 whitespace-pre-line text-tinta-900">
              {comercio.motivoRechazo.trim()}
            </blockquote>
          </div>
        )}

        {comercio.revisadoEn && (
          <p className="mt-3 text-sm text-slate-500">
            Última revisión: {fechaYHora(comercio.revisadoEn, ahora)}
            {comercio.revisadoPor ? `, por ${comercio.revisadoPor.nombre}` : ""}.
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-start gap-3">
          {decisiones.includes("aprobar") && (
            <AccionDirecta
              accion={aprobarComercio}
              campos={{
                ...campos,
                version: comercio.actualizadoEn.toISOString(),
              }}
              confirmacion={`¿Aprobar el alta de «${comercio.nombre}»? El local pasa a verse en el directorio y puede publicar cupones.`}
            >
              Aprobar el alta
            </AccionDirecta>
          )}
          {decisiones.includes("rechazar") && (
            <AccionConMotivo
              accion={rechazarComercio}
              campos={campos}
              etiqueta="¿Por qué se rechaza el alta?"
              ayuda="Lo lee el comerciante en su panel. Decile qué tiene que corregir para volver a enviarla."
              textoDeEnvio="Rechazar el alta"
              confirmacion={`¿Rechazar el alta de «${comercio.nombre}»? El comerciante va a ver el motivo.`}
            >
              Rechazar…
            </AccionConMotivo>
          )}
          {decisiones.includes("suspender") && (
            <AccionConMotivo
              accion={suspenderComercio}
              campos={campos}
              etiqueta="¿Por qué se suspende el local?"
              ayuda="Lo lee el comerciante en su panel. El local sale del directorio, sus cupones dejan de verse y los códigos ya emitidos no se pueden confirmar."
              textoDeEnvio="Suspender el local"
              confirmacion={`¿Suspender «${comercio.nombre}»? Sale del directorio en el acto, con todos sus cupones.`}
            >
              Suspender…
            </AccionConMotivo>
          )}
          {decisiones.includes("reabrir") && (
            <AccionDirecta
              accion={reabrirComercio}
              campos={campos}
              variante="contorno"
              confirmacion={`¿Reabrir el alta de «${comercio.nombre}»? Vuelve a quedar pendiente de revisión; no se publica hasta que se apruebe.`}
            >
              Reabrir la revisión
            </AccionDirecta>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Seccion
          titulo="Datos restringidos"
          nota="No se publican. Sólo se ven acá."
        >
          <dl className="grid gap-5 sm:grid-cols-2">
            <Dato rotulo="Responsable">{comercio.responsable}</Dato>
            <Dato rotulo="CUIT">
              {comercio.datosOcultos
                ? OCULTO_EN_DEMO
                : comercio.cuit
                  ? formatearCuit(comercio.cuit)
                  : null}
            </Dato>
            <Dato rotulo="Cuenta">{comercio.usuario.nombre}</Dato>
            <Dato rotulo="Correo de la cuenta">{comercio.usuario.email}</Dato>
            <Dato rotulo="Documento (CiDiTuc)">
              {comercio.datosOcultos
                ? OCULTO_EN_DEMO
                : comercio.usuario.documento}
            </Dato>
            <Dato rotulo="Rol de la cuenta">{ROLES[comercio.usuario.rol]}</Dato>
            <Dato rotulo="Pidió el alta">
              {fechaYHora(comercio.creadoEn, ahora)}
            </Dato>
            <Dato rotulo="Última edición de la ficha">
              {fechaYHora(comercio.actualizadoEn, ahora)}
            </Dato>
          </dl>
        </Seccion>

        <Seccion
          titulo="Ficha pública"
          nota={
            comercio.estado === "APROBADO" ? (
              <Link href={`/locales/${comercio.slug}`} className={ENLACE}>
                Ver la página del local
              </Link>
            ) : (
              "Lo que se va a ver cuando esté aprobado."
            )
          }
        >
          <dl className="grid gap-5 sm:grid-cols-2">
            <Dato rotulo="Rubro">{RUBROS[comercio.rubro]}</Dato>
            <Dato rotulo="Ubicación">
              {ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}
            </Dato>
            <Dato rotulo="Descripción" className="sm:col-span-2">
              <span className="whitespace-pre-line">{comercio.descripcion}</span>
            </Dato>
            <Dato rotulo="Horarios">{comercio.horarios}</Dato>
            <Dato rotulo="WhatsApp">{comercio.whatsapp}</Dato>
            <Dato rotulo="Teléfono">{comercio.telefono}</Dato>
            <Dato rotulo="Correo del local">{comercio.email}</Dato>
            <Dato rotulo="Instagram">
              {comercio.instagram ? `@${comercio.instagram}` : null}
            </Dato>
            <Dato rotulo="Sitio web">{comercio.sitioWeb}</Dato>
            <Dato rotulo="Imágenes">
              {[comercio.logo && "logo", comercio.imagenPortada && "portada"]
                .filter(Boolean)
                .join(" y ") || "Sin imágenes"}
            </Dato>
          </dl>
        </Seccion>
      </div>

      <section aria-labelledby="titulo-numeros">
        <h2 id="titulo-numeros" className="volanta text-slate-500">
          Sus números
        </h2>
        <GrillaDeCifras className="mt-4 sm:grid-cols-2 lg:grid-cols-4">
          <Cifra
            rotulo="Cupones a la vista"
            valor={numeros.cuponesALaVista}
            nota={`De ${comercio.cupones.length} cargados.`}
          />
          <Cifra
            rotulo="Canjes confirmados"
            valor={numeros.canjeados}
            nota={
              numeros.ultimoCanje
                ? `El último, el ${fechaYHora(numeros.ultimoCanje, ahora)}.`
                : "Todavía ninguno."
            }
          />
          <Cifra rotulo="Canjes anulados" valor={numeros.anulados} />
          <Cifra
            rotulo="Códigos sin usar"
            valor={numeros.codigosVigentes}
            nota="Pedidos y todavía vigentes."
          />
        </GrillaDeCifras>
        {numeros.canjeados + numeros.anulados > 0 && (
          <p className="mt-3 text-sm">
            <Link
              href={`/admin/canjes?comercio=${comercio.id}`}
              className={ENLACE}
            >
              Ver los canjes de este local
            </Link>
          </p>
        )}
        {serie && serie.some(({ cuenta }) => totalDe(cuenta) > 0) && (
          <Seccion
            titulo="Movimiento por día"
            nota="Lo que atendió en el mostrador en los últimos 30 días."
            className="mt-4"
          >
            <GraficoDeAtenciones serie={serie} porSemana={false} />
          </Seccion>
        )}
      </section>

      <Seccion
        titulo="Cupones"
        nota={
          comercio.cupones.length > 0 ? (
            <Link
              href={`/admin/cupones?comercio=${comercio.id}`}
              className={ENLACE}
            >
              Verlos en «Cupones», donde se pueden pausar
            </Link>
          ) : undefined
        }
      >
        {comercio.cupones.length === 0 ? (
          <p className="text-slate-600">Este local todavía no cargó cupones.</p>
        ) : (
          <div>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Cupón</Th>
                  <Th>Estado</Th>
                  <Th>Vigencia</Th>
                  <Th className="text-right">Canjes</Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {comercio.cupones.map((cupon) => {
                  const aLaVista =
                    estadoPublicoDelCupon(
                      { ...cupon, estadoDelComercio: comercio.estado },
                      ahora,
                    ) === "vigente";
                  return (
                    <TablaFila key={cupon.id}>
                      <Td>
                        <span className="font-medium text-tinta-900">
                          {cupon.titulo}
                        </span>{" "}
                        <span className="text-slate-500">· {cupon.sello}</span>
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tono={TONO_ESTADO_CUPON[cupon.estado]}>
                            {ESTADOS_CUPON[cupon.estado]}
                          </Badge>
                          {cupon.pausadoPorAdmin && (
                            <Badge tono="rojo">Pausa municipal</Badge>
                          )}
                          {aLaVista && <Badge tono="azul">A la vista</Badge>}
                        </div>
                      </Td>
                      <Td className="whitespace-nowrap">
                        {textoHasta(cupon.vigenteHasta, ahora)}
                      </Td>
                      <Td className="text-right whitespace-nowrap tabular-nums">
                        {cupon.canjesRealizados}
                        {cupon.cupoTotal !== null && ` de ${cupon.cupoTotal}`}
                      </Td>
                    </TablaFila>
                  );
                })}
              </TablaCuerpo>
            </Tabla>
          </div>
        )}
      </Seccion>

      <Seccion
        titulo="Historial de revisión"
        nota="Cada decisión municipal sobre este local y sus cupones, de la más reciente a la más vieja."
      >
        {comercio.registrosDeAdmin.length === 0 ? (
          <p className="text-slate-600">
            Todavía no se tomó ninguna decisión sobre este local desde el panel.
          </p>
        ) : (
          <ol className="space-y-4">
            {comercio.registrosDeAdmin.map((registro) => (
              <li
                key={registro.id}
                className="border-l-2 border-tinta-900/10 pl-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Badge tono={TONO_ACCION_DE_ADMIN[registro.accion]}>
                    {ACCIONES_DE_ADMIN[registro.accion]}
                  </Badge>
                  <span className="text-sm text-slate-600">
                    {registro.admin.nombre} ·{" "}
                    {fechaYHora(registro.creadoEn, ahora)}
                  </span>
                </div>
                {registro.cupon && (
                  <p className="mt-1 text-sm text-slate-600">
                    Cupón: {registro.cupon.titulo}
                  </p>
                )}
                {registro.motivo && (
                  <p className="mt-1.5 whitespace-pre-line text-tinta-900">
                    {registro.motivo}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Seccion>
    </div>
  );
}
