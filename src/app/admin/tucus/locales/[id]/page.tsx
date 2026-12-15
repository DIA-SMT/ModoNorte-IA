import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
import {
  Dato,
  ENLACE,
  EncabezadoDePagina,
  MarcaDeEjemplo,
  MarcoDeTabla,
  Seccion,
} from "@/components/admin/piezas";
import { Alerta, type TipoAlerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import {
  Tabla,
  TablaCabecera,
  TablaCuerpo,
  TablaFila,
  Td,
  Th,
} from "@/components/ui/tabla";
import { bloquearVisitas, desbloquearVisitas, revertirVisita } from "@/actions/tucus-admin";
import { adminActual } from "@/lib/admin-datos";
import { fechaYHora } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import {
  DIAS_DE_AUDITORIA,
  MAXIMO_DE_VISITAS_DEL_LOCAL,
  visitasDelLocal,
} from "@/lib/tucus-auditoria";

export const metadata: Metadata = { title: "Visitas de un local" };

type Parametros = Record<string, string | string[] | undefined>;

const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  bloqueado: {
    tipo: "exito",
    texto: "El local ya no puede sumar visitas. Su panel se lo dice cuando lo intente.",
  },
  desbloqueado: {
    tipo: "exito",
    texto: "El local vuelve a poder sumar visitas.",
  },
  revertida: {
    tipo: "exito",
    texto: "La visita quedó revertida y sus Tucus se descontaron. Está anotado en Actividad.",
  },
};

/**
 * Cada visita que sumó un local en el período: a quién, quién la confirmó y
 * si se anuló. Es donde se ve el caso «siempre los mismos amigos».
 *
 * Desde acá se revierten visitas y se le quita al local la posibilidad de
 * sumar.
 */
export default async function VisitasDeUnLocal({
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
  const datos = await visitasDelLocal(id, ahora, admin);
  if (!datos) notFound();

  const { local, visitas } = datos;
  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;
  const puedeActuar = !admin.esDemo || local.esEjemplo;

  const vigentes = visitas.filter((visita) => !visita.anuladaEn);
  const vecinos = new Set(vigentes.map((visita) => visita.vecino.id)).size;

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href="/admin/tucus" className={ENLACE}>
          ← Tucus
        </Link>
      </p>

      <EncabezadoDePagina
        titulo={local.nombre}
        bajada={`Visitas de los últimos ${DIAS_DE_AUDITORIA} días.`}
      />

      {aviso && <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>}

      <Seccion titulo="Resumen">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato rotulo="Visitas vigentes">{vigentes.length}</Dato>
          <Dato rotulo="Vecinos distintos">{vecinos}</Dato>
          <Dato rotulo="Dueño">
            {local.duenio ? (
              <Link href={`/admin/tucus/cuentas/${local.duenio.id}`} className={ENLACE}>
                {local.duenio.nombre}
              </Link>
            ) : null}
          </Dato>
          <Dato rotulo="Visitas">
            <span className="flex flex-wrap items-center gap-2">
              {local.visitasBloqueadas ? (
                <Badge tono="rojo">Bloqueadas</Badge>
              ) : (
                <Badge tono="verde">Puede sumar</Badge>
              )}
              {local.esEjemplo && <MarcaDeEjemplo />}
            </span>
          </Dato>
        </dl>

        {puedeActuar && (
          <div className="mt-5">
            {local.visitasBloqueadas ? (
              <AccionDirecta
                accion={desbloquearVisitas}
                campos={{ id: local.id }}
                variante="contorno"
                confirmacion={`¿Devolverle a «${local.nombre}» la posibilidad de sumar visitas?`}
              >
                Desbloquear las visitas
              </AccionDirecta>
            ) : (
              <AccionConMotivo
                accion={bloquearVisitas}
                campos={{ id: local.id }}
                etiqueta="¿Por qué se bloquean sus visitas?"
                ayuda="Queda en Actividad. El local sigue en el directorio y con sus cupones; sólo deja de poder sumar visitas."
                textoDeEnvio="Bloquear las visitas"
                confirmacion={`¿Bloquear las visitas de «${local.nombre}»?`}
              >
                Bloquear las visitas…
              </AccionConMotivo>
            )}
          </div>
        )}
      </Seccion>

      <div className="space-y-3">
        <h2 className="titulo text-xl text-tinta-900">Cada visita</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          De la más reciente a la más vieja. «Dueño de otro local» marca las
          visitas de comerciantes: si dos dueños se suman entre ellos, se ve acá.
          {datos.recortada && ` Se muestran las últimas ${MAXIMO_DE_VISITAS_DEL_LOCAL}.`}
        </p>

        {visitas.length === 0 ? (
          <p className="text-sm text-slate-500">No sumó visitas en el período.</p>
        ) : (
          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Cuándo</Th>
                  <Th>Vecino</Th>
                  <Th>Confirmó</Th>
                  <Th className="text-right">Tucus</Th>
                  <Th>Estado</Th>
                  <Th>
                    <span className="sr-only">Acciones</span>
                  </Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {visitas.map((visita) => (
                  <TablaFila key={visita.id}>
                    <Td className="whitespace-nowrap">{fechaYHora(visita.creadoEn, ahora)}</Td>
                    <Td>
                      <span className="flex min-w-[10rem] flex-wrap items-center gap-2">
                        <Link href={`/admin/tucus/cuentas/${visita.vecino.id}`} className={ENLACE}>
                          {visita.vecino.nombre}
                        </Link>
                        {visita.vecino.esDuenioDeOtroLocal && (
                          <Badge tono="amarillo" tamanio="sm">
                            Dueño de otro local
                          </Badge>
                        )}
                      </span>
                    </Td>
                    <Td>{visita.confirmadaPor}</Td>
                    <Td className="text-right tabular-nums">{visita.tucus}</Td>
                    <Td>
                      {visita.anuladaEn ? (
                        <Badge tono="neutro" tamanio="sm">
                          Anulada
                        </Badge>
                      ) : (
                        <Badge tono="verde" tamanio="sm">
                          Vigente
                        </Badge>
                      )}
                    </Td>
                    <Td>
                      {puedeActuar && !visita.anuladaEn && (
                        // Abierto, el formulario del motivo necesita ancho: en una columna
                        // angosta de la tabla quedaba de una palabra por renglón.
                        <div className="[&_form]:w-72">
                        <AccionConMotivo
                          accion={revertirVisita}
                          campos={{ id: visita.id, volver: "local" }}
                          etiqueta="¿Por qué se revierte esta visita?"
                          ayuda="Queda en Actividad. Se le descuentan los Tucus al vecino aunque ya los haya gastado: el saldo puede quedar negativo."
                          textoDeEnvio="Revertir la visita"
                          confirmacion="¿Revertir esta visita y descontar sus Tucus?"
                        >
                          Revertir…
                        </AccionConMotivo>
                        </div>
                      )}
                    </Td>
                  </TablaFila>
                ))}
              </TablaCuerpo>
            </Tabla>
          </MarcoDeTabla>
        )}
      </div>
    </div>
  );
}
