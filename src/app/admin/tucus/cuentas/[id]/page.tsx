import type { MotivoDeTucus } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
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
import { conSigno, formatearTucus, textoDelMovimiento } from "@/lib/tucus";
import { fichaDeTucus, MAXIMO_DE_RENGLONES_EN_FICHA } from "@/lib/tucus-auditoria";
import { textoDeVerificacion } from "@/lib/tucus-huella";

export const metadata: Metadata = { title: "Tucus de una cuenta" };

type Parametros = Record<string, string | string[] | undefined>;

const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  congelada: {
    tipo: "exito",
    texto: "Los Tucus de la cuenta quedaron congelados: no suma visitas ni los puede gastar.",
  },
  descongelada: {
    tipo: "exito",
    texto: "Se levantó el congelamiento: la cuenta vuelve a funcionar normalmente.",
  },
  revertida: {
    tipo: "exito",
    texto: "La visita quedó revertida y sus Tucus se descontaron. Está anotado en Actividad.",
  },
};

/** Cómo empieza el renglón de un movimiento con visita, antes del local. */
const PREFIJO_DE_VISITA: Record<MotivoDeTucus, string> = {
  BIENVENIDA: "Bienvenida",
  VISITA: "Visita a",
  ANULACION_DE_VISITA: "El local anuló una visita en",
  REVERSION_MUNICIPAL: "La Municipalidad revirtió una visita en",
};

/**
 * La ficha de Tucus de una cuenta: de dónde salió cada uno, quién confirmó
 * cada visita y si la libreta está entera.
 *
 * Es lo que permite responder «¿estos Tucus se ganaron de verdad?» renglón por
 * renglón. Desde acá se congela la cuenta y se revierten visitas.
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

      <Seccion titulo="Saldo">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato rotulo="Saldo">{formatearTucus(cuenta.saldo)}</Dato>
          <Dato rotulo="Para gastar ya">{formatearTucus(cuenta.disponibles)}</Dato>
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
            El saldo es negativo porque se revirtieron visitas cuyos Tucus ya se
            habían gastado. Lo que la cuenta gane de acá en adelante va cubriendo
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
                confirmacion="¿Levantar el congelamiento? La cuenta vuelve a sumar visitas."
              >
                Descongelar
              </AccionDirecta>
            ) : (
              <AccionConMotivo
                accion={congelarTucus}
                campos={{ id: cuenta.id }}
                etiqueta="¿Por qué se congelan sus Tucus?"
                ayuda="Queda en Actividad. Mientras esté congelada no suma visitas y no puede gastar Tucus. El saldo no se toca."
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
          Cada movimiento, del último al primero, con quién confirmó cada
          visita. La huella encadena cada renglón con el anterior: si alguien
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
                  <Th>Se puede gastar</Th>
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
                        {renglon.visita ? (
                          <>
                            {PREFIJO_DE_VISITA[renglon.motivo]}{" "}
                            <Link
                              href={`/admin/tucus/locales/${renglon.visita.local.id}`}
                              className={ENLACE}
                            >
                              {renglon.visita.local.nombre}
                            </Link>
                          </>
                        ) : (
                          textoDelMovimiento(renglon.motivo, null)
                        )}
                        {renglon.motivo === "VISITA" && renglon.visita?.anulada && (
                          <Badge tono="neutro" tamanio="sm" className="ml-2">
                            Anulada
                          </Badge>
                        )}
                      </span>
                    </Td>
                    <Td>
                      {renglon.motivo === "VISITA" ? renglon.visita?.confirmadaPor : null}
                    </Td>
                    <Td
                      className={`text-right font-semibold tabular-nums ${renglon.cantidad < 0 ? "text-red-700" : "text-emerald-700"}`}
                    >
                      {conSigno(renglon.cantidad)}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {renglon.disponibleDesde.getTime() <= ahora.getTime()
                        ? "Ya"
                        : `Desde el ${fechaYHora(renglon.disponibleDesde, ahora)}`}
                    </Td>
                    <Td>
                      <code className="text-xs text-slate-500" title={renglon.huella}>
                        {renglon.huella.slice(0, 10)}…
                      </code>
                    </Td>
                    <Td>
                      {puedeActuar &&
                        renglon.motivo === "VISITA" &&
                        renglon.visita &&
                        !renglon.visita.anulada && (
                          // Abierto, el formulario del motivo necesita ancho: en una columna
                          // angosta de la tabla quedaba de una palabra por renglón.
                          <div className="[&_form]:w-72">
                          <AccionConMotivo
                            accion={revertirVisita}
                            campos={{ id: renglon.visita.id, volver: "cuenta" }}
                            etiqueta="¿Por qué se revierte esta visita?"
                            ayuda="Queda en Actividad. Se le descuentan los Tucus aunque ya los haya gastado: el saldo puede quedar negativo."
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
