import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
import { GraficoDeTucus } from "@/components/tablero/graficos";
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
import { tucusEntregados } from "@/lib/tablero";
import { serieDelLocal } from "@/lib/tablero-datos";
import { formatearPesos } from "@/lib/tucus";
import { primero } from "@/lib/filtros-publicos";
import {
  DIAS_DE_AUDITORIA,
  MAXIMO_DE_VISITAS_DEL_LOCAL,
  visitasDelLocal,
} from "@/lib/tucus-auditoria";

export const metadata: Metadata = { title: "Tucus de un local" };

type Parametros = Record<string, string | string[] | undefined>;

const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  bloqueado: {
    tipo: "exito",
    texto: "El local ya no puede cargar Tucus. Su caja se lo dice cuando lo intente.",
  },
  desbloqueado: {
    tipo: "exito",
    texto: "El local vuelve a poder cargar Tucus.",
  },
  revertida: {
    tipo: "exito",
    texto: "La carga quedó revertida y sus Tucus se descontaron. Está anotado en Actividad.",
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
  const serie = await serieDelLocal(local, ahora, admin);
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
        bajada={`Compras y visitas cargadas en los últimos ${DIAS_DE_AUDITORIA} días.`}
      />

      {aviso && <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>}

      <Seccion titulo="Resumen">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato rotulo="Cargas vigentes">{vigentes.length}</Dato>
          <Dato rotulo="Vecinos distintos">{vecinos}</Dato>
          <Dato rotulo="Dueño">
            {local.duenio ? (
              <Link href={`/admin/tucus/cuentas/${local.duenio.id}`} className={ENLACE}>
                {local.duenio.nombre}
              </Link>
            ) : null}
          </Dato>
          <Dato rotulo="Cargas de Tucus">
            <span className="flex flex-wrap items-center gap-2">
              {local.visitasBloqueadas ? (
                <Badge tono="rojo">En pausa</Badge>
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
                confirmacion={`¿Devolverle a «${local.nombre}» la posibilidad de cargar Tucus?`}
              >
                Reanudar las cargas
              </AccionDirecta>
            ) : (
              <AccionConMotivo
                accion={bloquearVisitas}
                campos={{ id: local.id }}
                etiqueta="¿Por qué se pausan sus cargas?"
                ayuda="Queda en Actividad. El local sigue en el directorio y con sus cupones; sólo deja de poder cargar Tucus (compras y visitas)."
                textoDeEnvio="Pausar las cargas"
                confirmacion={`¿Pausar las cargas de Tucus de «${local.nombre}»?`}
              >
                Pausar las cargas…
              </AccionConMotivo>
            )}
          </div>
        )}
      </Seccion>

      {serie?.some(({ tucus }) => tucusEntregados(tucus) + tucus.usados > 0) && (
        <Seccion
          titulo="Tucus por día"
          nota="Para arriba, los que entregó. Para abajo, los que le usaron para pagar beneficios."
        >
          <GraficoDeTucus serie={serie} porSemana={false} />
        </Seccion>
      )}

      <div className="space-y-3">
        <h2 className="titulo text-xl text-tinta-900">Cada carga</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          De la más reciente a la más vieja. «Dueño de otro local» marca las
          cargas a comerciantes: si dos dueños se cargan entre ellos, se ve acá.
          {datos.recortada && ` Se muestran las últimas ${MAXIMO_DE_VISITAS_DEL_LOCAL}.`}
        </p>

        {visitas.length === 0 ? (
          <p className="text-sm text-slate-500">No cargó Tucus en el período.</p>
        ) : (
          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Cuándo</Th>
                  <Th>Qué</Th>
                  <Th>Cliente</Th>
                  <Th>Cargó</Th>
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
                    <Td className="whitespace-nowrap">
                      {visita.tipo === "compra" && visita.importeCentavos !== null
                        ? `Compra de ${formatearPesos(visita.importeCentavos)}`
                        : "Visita"}
                    </Td>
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
                          campos={{ id: visita.id, tipo: visita.tipo, volver: "local" }}
                          etiqueta="¿Por qué se revierte esta carga?"
                          ayuda="Queda en Actividad. Se le descuentan los Tucus al cliente aunque ya los haya usado: su saldo en el local puede quedar negativo."
                          textoDeEnvio="Revertir la carga"
                          confirmacion="¿Revertir esta carga y descontar sus Tucus?"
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
