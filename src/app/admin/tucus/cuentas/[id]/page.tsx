import type { MotivoDeTucus } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
import { GraficoDeSaldos } from "@/components/tablero/graficos";
import {
  Dato,
  ENLACE,
  EncabezadoDePagina,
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
import { congelarTucus, descongelarTucus, revertirVisita } from "@/actions/tucus-admin";
import { adminActual } from "@/lib/admin-datos";
import { ROLES } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { saldosDeLaCuenta } from "@/lib/tablero-datos";
import { conSigno, formatearTucus, textoDelMovimiento, formatearPesos } from "@/lib/tucus";
import { fichaDeTucus, MAXIMO_DE_RENGLONES_EN_FICHA } from "@/lib/tucus-auditoria";
import { textoDeVerificacion } from "@/lib/tucus-huella";

export const metadata: Metadata = { title: "Tucus de una cuenta" };

type Parametros = Record<string, string | string[] | undefined>;

const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  congelada: {
    tipo: "exito",
    texto: "Los Tucus de la cuenta quedaron congelados: no se le cargan Tucus en ningún local.",
  },
  descongelada: {
    tipo: "exito",
    texto: "Se levantó el congelamiento: la cuenta vuelve a funcionar normalmente.",
  },
  revertida: {
    tipo: "exito",
    texto: "La carga quedó revertida y sus Tucus se descontaron en ese local. Está anotado en Actividad.",
  },
};

/** Cómo empieza el renglón de un movimiento, antes del local. */
const PREFIJO: Record<MotivoDeTucus, string> = {
  BIENVENIDA: "Bienvenida",
  COMPRA: "Compra en",
  ANULACION_DE_COMPRA: "El local anuló una compra en",
  VISITA: "Visita a",
  ANULACION_DE_VISITA: "El local anuló una visita en",
  REVERSION_MUNICIPAL: "La Municipalidad revirtió una carga en",
  CANJE_DE_CUPON: "Canje de cupón en",
  ANULACION_DE_CANJE: "El local anuló un canje y devolvió Tucus en",
};

/**
 * La ficha de Tucus de una cuenta: de dónde salió cada uno, quién confirmó
 * cada carga y si la libreta está entera.
 *
 * Es lo que permite responder «¿estos Tucus se ganaron de verdad?» renglón por
 * renglón. Desde acá se congela la cuenta y se revierten cargas.
 */
export default async function FichaDeTucusDeAdmin({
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
  const ficha = await fichaDeTucus(id, ahora, admin);
  if (!ficha) notFound();

  const { cuenta, verificacion, renglones } = ficha;
  const evolucion = await saldosDeLaCuenta(cuenta, ahora);
  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;
  // El de demostración sólo actúa sobre cuentas de ejemplo; la ficha de una
  // real ni siquiera la abre (`fichaDeTucus`).
  const puedeActuar = !admin.esDemo || cuenta.esFicticia;

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href="/admin/tucus" className={ENLACE}>
          ← Tucus
        </Link>
      </p>

      <EncabezadoDePagina
        titulo={cuenta.nombre}
        bajada={`${ROLES[cuenta.rol]} · cuenta creada el ${fechaYHora(cuenta.creadoEn, ahora)}`}
      />

      {aviso && <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>}

      <Alerta
        tipo={verificacion.ok ? "exito" : "error"}
        titulo={verificacion.ok ? "Registro íntegro" : "Registro alterado"}
      >
        {textoDeVerificacion(verificacion, cuenta.saldo)}
      </Alerta>

      {/* Una línea quieta no dice nada que no diga el saldo. */}
      {new Set(evolucion.saldos).size > 1 && (
        <Seccion
          titulo="Cómo cambió el saldo"
          nota="Todos sus Tucus, sumando los locales, al cerrar cada uno de los últimos 30 días."
        >
          <GraficoDeSaldos
            nombre="Tucus de la cuenta"
            serie={evolucion.serie}
            saldos={evolucion.saldos}
            porSemana={false}
          />
        </Seccion>
      )}

      <Seccion titulo="Saldo">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato rotulo="Total">{formatearTucus(cuenta.saldo)}</Dato>
          <Dato rotulo="Locales">
            {cuenta.locales.length === 0
              ? "Ninguno"
              : cuenta.locales.map((l) => (
                  <span key={l.id} className="block">
                    <Link href={`/admin/tucus/locales/${l.id}`} className={ENLACE}>
                      {l.nombre}
                    </Link>
                    : {formatearTucus(l.saldo)}
                  </span>
                ))}
          </Dato>
          <Dato rotulo="Estado">
            {cuenta.congeladaEn ? (
              <Badge tono="rojo">Congelada desde el {fechaYHora(cuenta.congeladaEn, ahora)}</Badge>
            ) : (
              <Badge tono="verde">Normal</Badge>
            )}
          </Dato>
          <Dato rotulo="Local propio">
            {cuenta.local ? (
              <Link href={`/admin/tucus/locales/${cuenta.local.id}`} className={ENLACE}>
                {cuenta.local.nombre}
              </Link>
            ) : null}
          </Dato>
        </dl>

        {cuenta.saldo < 0 && (
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            El saldo es negativo porque se revirtieron cargas cuyos Tucus ya se
            habían usado. Lo que la cuenta gane de acá en adelante va cubriendo
            esa deuda.
          </p>
        )}

        {puedeActuar && (
          <div className="mt-5">
            {cuenta.congeladaEn ? (
              <AccionDirecta
                accion={descongelarTucus}
                campos={{ id: cuenta.id }}
                variante="contorno"
                confirmacion="¿Levantar el congelamiento? Se le vuelven a poder cargar Tucus."
              >
                Descongelar
              </AccionDirecta>
            ) : (
              <AccionConMotivo
                accion={congelarTucus}
                campos={{ id: cuenta.id }}
                etiqueta="¿Por qué se congelan sus Tucus?"
                ayuda="Queda en Actividad. Mientras esté congelada no se le cargan Tucus en ningún local. Los saldos no se tocan."
                textoDeEnvio="Congelar los Tucus"
                confirmacion={`¿Congelar los Tucus de ${cuenta.nombre}?`}
              >
                Congelar…
              </AccionConMotivo>
            )}
          </div>
        )}
      </Seccion>

      <div className="space-y-3">
        <h2 className="titulo text-xl text-tinta-900">Libreta</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          Cada movimiento, del último al primero, con su local y quién lo
          cargó en la caja. La huella encadena cada renglón con el anterior: si alguien
          cambia uno en la base, deja de coincidir.
          {ficha.recortada &&
            ` Se muestran los últimos ${MAXIMO_DE_RENGLONES_EN_FICHA}; la verificación de arriba los mira todos.`}
        </p>

        {renglones.length === 0 ? (
          <p className="text-sm text-slate-500">Esta cuenta todavía no tiene movimientos.</p>
        ) : (
          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>N.º</Th>
                  <Th>Cuándo</Th>
                  <Th>Qué</Th>
                  <Th>Confirmó</Th>
                  <Th className="text-right">Tucus</Th>
                  <Th className="text-right">Queda en el local</Th>
                  <Th>Huella</Th>
                  <Th>
                    <span className="sr-only">Acciones</span>
                  </Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {renglones.map((renglon) => (
                  <TablaFila key={renglon.numero}>
                    <Td className="tabular-nums">{renglon.numero}</Td>
                    <Td className="whitespace-nowrap">{fechaYHora(renglon.creadoEn, ahora)}</Td>
                    <Td>
                      <span className="block min-w-[12rem]">
                        {renglon.local ? (
                          <>
                            {PREFIJO[renglon.motivo]}{" "}
                            <Link href={`/admin/tucus/locales/${renglon.local.id}`} className={ENLACE}>
                              {renglon.local.nombre}
                            </Link>
                            {renglon.compra && ` · ${formatearPesos(renglon.compra.importeCentavos)}`}
                          </>
                        ) : (
                          textoDelMovimiento(renglon.motivo, null)
                        )}
                        {((renglon.motivo === "VISITA" && renglon.visita?.anulada) ||
                          (renglon.motivo === "COMPRA" && renglon.compra?.anulada)) && (
                          <Badge tono="neutro" tamanio="sm" className="ml-2">
                            Anulada
                          </Badge>
                        )}
                      </span>
                    </Td>
                    <Td>
                      {renglon.motivo === "VISITA"
                        ? renglon.visita?.confirmadaPor
                        : renglon.motivo === "COMPRA"
                          ? renglon.compra?.confirmadaPor
                          : null}
                    </Td>
                    <Td
                      className={`text-right font-semibold tabular-nums ${renglon.cantidad < 0 ? "text-red-700" : "text-emerald-700"}`}
                    >
                      {conSigno(renglon.cantidad)}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {renglon.saldoEnLocal ?? "—"}
                    </Td>
                    <Td>
                      <code className="text-xs text-slate-500" title={renglon.huella}>
                        {renglon.huella.slice(0, 10)}…
                      </code>
                    </Td>
                    <Td>
                      {puedeActuar &&
                        ((renglon.motivo === "VISITA" && renglon.visita && !renglon.visita.anulada) ||
                          (renglon.motivo === "COMPRA" && renglon.compra && !renglon.compra.anulada)) && (
                          // Abierto, el formulario del motivo necesita ancho: en una columna
                          // angosta de la tabla quedaba de una palabra por renglón.
                          <div className="[&_form]:w-72">
                          <AccionConMotivo
                            accion={revertirVisita}
                            campos={{
                              id: (renglon.motivo === "COMPRA" ? renglon.compra?.id : renglon.visita?.id) ?? "",
                              tipo: renglon.motivo === "COMPRA" ? "compra" : "visita",
                              volver: "cuenta",
                            }}
                            etiqueta="¿Por qué se revierte esta carga?"
                            ayuda="Queda en Actividad. Se le descuentan los Tucus en ese local aunque ya los haya usado: el saldo del local puede quedar negativo."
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
