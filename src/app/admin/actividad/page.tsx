import type { Metadata } from "next";
import Link from "next/link";

import { EncabezadoDePagina, MarcoDeTabla } from "@/components/admin/piezas";
import { Badge } from "@/components/ui/badge";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoDocumento } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import {
  Tabla,
  TablaCabecera,
  TablaCuerpo,
  TablaFila,
  Td,
  Th,
} from "@/components/ui/tabla";
import { adminActual, listarActividad } from "@/lib/admin-datos";
import { ACCIONES_DE_ADMIN, TONO_ACCION_DE_ADMIN } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import { leerPagina } from "@/lib/paginacion";

export const metadata: Metadata = { title: "Actividad" };

type Parametros = Record<string, string | string[] | undefined>;

/**
 * El registro de lo que se hizo desde el panel municipal: quién, qué, sobre
 * qué, por qué y cuándo.
 *
 * Es de lectura y no tiene filtros ni forma de borrar: cada renglón se
 * escribió en la misma transacción que la decisión que cuenta, y lo que vale
 * de un registro es que esté entero.
 */
export default async function ActividadDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  const listado = await listarActividad(leerPagina(parametros.pagina), admin);
  const ahora = new Date();

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Actividad"
        bajada="Cada decisión tomada desde este panel, de la más reciente a la más vieja. Se anota sola, junto con la decisión, y no se puede editar."
      />

      {listado.total === 0 ? (
        <EstadoVacio
          icono={IconoDocumento}
          titulo="Todavía no hay actividad"
          descripcion="Cuando alguien apruebe, rechace o suspenda un comercio, pause un cupón, cree una cuenta o actúe sobre los Tucus, va a quedar anotado acá."
        />
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {listado.total === 1 ? "1 registro" : `${listado.total} registros`}{" "}
            · fechas en hora de Tucumán
          </p>

          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Cuándo</Th>
                  <Th>Quién</Th>
                  <Th>Qué</Th>
                  <Th>Sobre qué</Th>
                  <Th>Motivo</Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {listado.registros.map((registro) => (
                  <TablaFila key={registro.id}>
                    <Td className="whitespace-nowrap">
                      {fechaYHora(registro.creadoEn, ahora)}
                    </Td>
                    <Td className="whitespace-nowrap">{registro.admin.nombre}</Td>
                    <Td>
                      <Badge tono={TONO_ACCION_DE_ADMIN[registro.accion]}>
                        {ACCIONES_DE_ADMIN[registro.accion]}
                      </Badge>
                    </Td>
                    <Td>
                      <span className="block min-w-[10rem]">
                        {registro.accion === "CONGELAR_TUCUS" ||
                        registro.accion === "DESCONGELAR_TUCUS" ||
                        registro.accion === "REVERTIR_VISITA" ? (
                          // Sobre los Tucus de una cuenta: va a su ficha.
                          registro.usuario?.id ? (
                            <Link
                              href={`/admin/tucus/cuentas/${registro.usuario.id}`}
                              className="font-medium text-tinta-900 underline-offset-4 hover:underline"
                            >
                              {registro.usuario.nombre}
                            </Link>
                          ) : (
                            <span className="text-slate-500">
                              {registro.usuario?.nombre ?? "Una cuenta que ya no existe"}
                            </span>
                          )
                        ) : registro.accion === "BLOQUEAR_VISITAS" ||
                          registro.accion === "DESBLOQUEAR_VISITAS" ? (
                          registro.comercio ? (
                            <Link
                              href={`/admin/tucus/locales/${registro.comercio.id}`}
                              className="font-medium text-tinta-900 underline-offset-4 hover:underline"
                            >
                              {registro.comercio.nombre}
                            </Link>
                          ) : (
                            <span className="text-slate-500">Un comercio que ya no existe</span>
                          )
                        ) : registro.accion === "CREAR_CUENTA" ||
                        registro.accion === "RESTABLECER_CLAVE" ? (
                          // Son sobre una cuenta, no sobre un comercio. Acá
                          // va quién; la clave no se anota en ningún lado.
                          registro.usuario && !registro.usuario.email ? (
                            // Sin correo: quien mira no puede ver de quién
                            // es la cuenta (administrador de demostración).
                            <span className="text-slate-500">
                              {registro.usuario.nombre}
                            </span>
                          ) : registro.usuario ? (
                            <>
                              <Link
                                href={`/admin/cuentas?${new URLSearchParams({ q: registro.usuario.email })}`}
                                className="font-medium text-tinta-900 underline-offset-4 hover:underline"
                              >
                                {registro.usuario.nombre}
                              </Link>
                              <span className="mt-0.5 block text-xs break-all text-slate-500">
                                {registro.usuario.email}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-500">
                              Una cuenta que ya no existe
                            </span>
                          )
                        ) : registro.accion === "ACEPTAR_POSTULACION" ||
                          registro.accion === "RECHAZAR_POSTULACION" ? (
                          registro.postulacion ? (
                            <Link
                              href={`/admin/postulaciones/${registro.postulacion.id}`}
                              className="font-medium text-tinta-900 underline-offset-4 hover:underline"
                            >
                              {registro.postulacion.nombre}
                            </Link>
                          ) : (
                            <span className="text-slate-500">
                              Una postulación que ya no existe
                            </span>
                          )
                        ) : registro.comercio ? (
                          <Link
                            href={`/admin/comercios/${registro.comercio.id}`}
                            className="font-medium text-tinta-900 underline-offset-4 hover:underline"
                          >
                            {registro.comercio.nombre}
                          </Link>
                        ) : (
                          // La referencia se pierde si el comercio se borra;
                          // el renglón queda.
                          <span className="text-slate-500">
                            Un comercio que ya no existe
                          </span>
                        )}
                        {registro.accion === "REVERTIR_VISITA" && registro.comercio && (
                          <span className="mt-0.5 block text-xs text-slate-500">
                            Visita en {registro.comercio.nombre}
                          </span>
                        )}
                        {(registro.accion === "PAUSAR_CUPON" ||
                          registro.accion === "REANUDAR_CUPON") && (
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {registro.cupon
                              ? `Cupón: ${registro.cupon.titulo}`
                              : "Un cupón que ya no existe"}
                          </span>
                        )}
                      </span>
                    </Td>
                    <Td>
                      {registro.motivo ? (
                        <span className="block max-w-md min-w-[14rem] whitespace-pre-line">
                          {registro.motivo}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Td>
                  </TablaFila>
                ))}
              </TablaCuerpo>
            </Tabla>
          </MarcoDeTabla>

          <Paginacion
            pagina={listado.pagina}
            paginas={listado.paginas}
            ruta="/admin/actividad"
          />
        </>
      )}
    </div>
  );
}
