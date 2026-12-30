import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import { cambiarQrDeCaja } from "@/actions/tucus";
import { BotonImprimir } from "@/components/admin/boton-imprimir";
import { AlTope } from "@/components/canje/al-tope";
import { CodigoQr } from "@/components/canje/codigo-qr";
import { EncabezadoDePantalla, Tarjeta } from "@/components/tucus/billetera";
import { FormularioDeRegla } from "@/components/tucus/formulario-de-regla";
import { Alerta, type TipoAlerta } from "@/components/ui/alerta";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { fechaYHora } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { origenPublico } from "@/lib/origen";
import { contextoDelPanel } from "@/lib/panel";
import { formatearTucus, textoDeRegla, textoDeVisita } from "@/lib/tucus";
import { codigoDeCajaDelComercio, historialDeReglas, reglaVigente } from "@/lib/tucus-datos";

export const metadata: Metadata = { title: "Regla y cartel QR" };

type Parametros = Record<string, string | string[] | undefined>;

const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  "regla-guardada": {
    tipo: "exito",
    texto: "Regla guardada. Vale para las cargas de ahora en adelante.",
  },
  "sin-cambios": { tipo: "info", texto: "La regla ya era esa: no cambió nada." },
  "pesos-invalido": {
    tipo: "error",
    texto: "No entendimos el importe por Tucu. Escribilo como «1.000» o «1500».",
  },
  "pesos-fuera-de-rango": {
    tipo: "error",
    texto: "El importe por Tucu tiene que estar entre $1 y $100.000.",
  },
  "visita-invalida": {
    tipo: "error",
    texto: "Los Tucus por visita tienen que ser un número entero.",
  },
  "visita-fuera-de-rango": {
    tipo: "error",
    texto: "Los Tucus por visita van de 0 a 50.",
  },
  "qr-nuevo": {
    tipo: "exito",
    texto: "Listo: hay un QR nuevo. Imprimilo y reemplazá el de la caja; el anterior ya no sirve.",
  },
  error: {
    tipo: "error",
    texto: "No pudimos completar la operación. Probá de nuevo en un momento.",
  },
};

const PASOS = [
  {
    titulo: "Escaneá el QR",
    texto: "Con la cámara del celular, cuando estés pagando. Entrás con tu cuenta de MODO NORTE+.",
  },
  {
    titulo: "Avisale a quien te atiende",
    texto: "Te ve en su pantalla y carga tu compra. Los Tucus salen del importe.",
  },
  {
    titulo: "Te llegan al momento",
    texto: "En tu celular aparece cuántos sumaste. Son para usar en este local.",
  },
] as const;

/**
 * Los Tucus del local, del lado del dueño: la regla —cuántos pesos de compra
 * dan un Tucu y cuántos da una visita— y el QR fijo de la caja, para imprimir
 * una vez y pegar en el mostrador.
 *
 * El QR lleva la dirección completa, de `origenPublico`, como el cartel de
 * alta del panel municipal. Si el cartel se pierde o alguien lo fotografió
 * para usarlo de lejos, «Cambiar el QR» hace uno nuevo y el viejo deja de
 * servir. (Igual, un QR fotografiado no carga nada solo: el vendedor tiene que
 * elegir a la persona en la caja.)
 */
export default async function TucusDelLocal({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [{ comercio }, parametros, cabeceras] = await Promise.all([
    contextoDelPanel(),
    searchParams,
    headers(),
  ]);
  const ahora = new Date();

  const [regla, historial] = await Promise.all([
    reglaVigente(comercio.id),
    historialDeReglas(comercio.id),
  ]);
  const aprobado = comercio.estado === "APROBADO";
  const codigo = aprobado ? await codigoDeCajaDelComercio(comercio.id) : null;
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, cabeceras);
  const destino = origen && codigo ? `${origen}/mis-tucus/caja/${codigo}` : null;
  const esLocal =
    destino !== null && /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(destino);

  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  return (
    <>
      <EncabezadoDePantalla titulo="Regla y cartel QR" volverA="/negocios/panel" />
      <div className="space-y-6 px-4 lg:px-0 print:p-0">
      <div className="space-y-6 print:hidden">
        {aviso && <AlTope clave={clave} />}
        <p className="px-1 text-sm leading-relaxed text-slate-600">
          Los Tucus de tu local son puntos para tus clientes: los juntan comprando y visitándote, y
          sólo sirven acá. No son dinero ni se pasan a otro local.
        </p>

        {aviso && (
          <Alerta tipo={aviso.tipo} className="rounded-2xl">
            {aviso.texto}
          </Alerta>
        )}

        <Tarjeta>
          <h2 className="text-lg font-bold text-[#102641]">La regla del local</h2>
          <p className="mt-1 text-sm text-slate-600">
            Hoy: <strong className="text-[#102641]">{textoDeRegla(regla)}</strong> ·{" "}
            {textoDeVisita(regla)}
            {regla.id === null && " (la regla inicial: todavía no la cambiaste)"}.
          </p>
          <div className="mt-6">
            <FormularioDeRegla
              pesosPorTucu={regla.centavosPorTucu / 100}
              tucusPorVisita={regla.tucusPorVisita}
            />
          </div>

          {historial.length > 0 && (
            <details className="mt-6 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">
                Historial de la regla
              </summary>
              <ul className="mt-2 divide-y divide-tinta-900/10">
                {historial.map((r) => (
                  <li key={r.id} className="py-2 text-slate-600">
                    Desde el {fechaYHora(r.vigenteDesde, ahora)}: {textoDeRegla(r)} ·{" "}
                    {textoDeVisita(r)}
                    {r.creadaPor && ` · ${r.creadaPor.nombre}`}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Tarjeta>

        <Tarjeta>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#102641]">El cartel del QR</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Es fijo: se imprime una vez y se pega en el mostrador. Cuando un
                cliente lo escanea, aparece en tu caja y le cargás la compra.
              </p>
            </div>
            {destino && <BotonImprimir />}
          </div>
          {!aprobado && (
            <Alerta tipo="advertencia" className="mt-4 rounded-2xl">
              El QR aparece cuando la Municipalidad apruebe el alta de tu local.
            </Alerta>
          )}
          {aprobado && !destino && (
            <Alerta tipo="error" className="mt-4 rounded-2xl">
              Falta configurar la dirección pública del sitio, así que el QR no
              tendría a dónde apuntar.
            </Alerta>
          )}
          {esLocal && (
            <Alerta tipo="advertencia" className="mt-4 rounded-2xl wrap-anywhere">
              Este QR apunta a esta computadora ({destino}): sirve para probar,
              no para imprimir.
            </Alerta>
          )}
          {codigo && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span>
                Código de la caja: <code className="font-mono font-semibold break-all text-[#102641]">{codigo}</code>
              </span>
              <BotonConfirmar
                accion={cambiarQrDeCaja}
                campos={{}}
                variante="contorno"
                confirmacion="¿Hacer un QR nuevo? El que está impreso deja de funcionar y vas a tener que imprimir y pegar el nuevo."
              >
                Cambiar el QR
              </BotonConfirmar>
            </div>
          )}
          {codigo && (
            <Link
              href="/negocios/panel/qr"
              className="mt-4 flex h-12 items-center justify-center rounded-2xl bg-[#145ACB]/10 font-semibold text-[#145ACB] transition-colors hover:bg-[#145ACB]/15"
            >
              Mostrarlo en la pantalla
            </Link>
          )}
        </Tarjeta>
      </div>

      {destino && (
        <article className="cartel-a4 mx-auto flex max-w-[210mm] flex-col items-center vidrio rounded-3xl px-6 py-10 text-center sm:px-12 sm:py-14 print:max-w-none print:rounded-none print:border-0 print:p-0">
          <p className="volanta text-municipal-600">Mercado del Norte · MODO NORTE+</p>
          {/* Es papel, no app: el título conserva su cuerpo para leerse de lejos. */}
          <h2 className="titulo mt-4 max-w-xl text-4xl text-tinta-900 sm:text-[3rem] sm:leading-[3.5rem]">
            Sumá Tucus en {comercio.nombre}
          </h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-700">
            {textoDeRegla(regla)} de compra
            {regla.tucusPorVisita > 0 && `, y ${formatearTucus(regla.tucusPorVisita)} por visita`}.
          </p>

          <CodigoQr
            contenido={destino}
            alt={`Código QR de la caja de ${comercio.nombre}`}
            className="mt-8 size-60 sm:size-72 print:size-[90mm]"
          />
          <p className="mt-3 font-mono text-sm break-all text-slate-500">{codigo}</p>

          <ol className="mt-10 grid w-full max-w-2xl gap-6 text-left sm:grid-cols-3 print:grid-cols-3">
            {PASOS.map((paso, indice) => (
              <li key={paso.titulo}>
                <span
                  aria-hidden="true"
                  className="titulo grid size-8 place-items-center rounded-full bg-acento-400 text-lg text-tinta-950"
                >
                  {indice + 1}
                </span>
                <p className="mt-3 font-semibold text-tinta-900">
                  <span className="sr-only">Paso {indice + 1}: </span>
                  {paso.titulo}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{paso.texto}</p>
              </li>
            ))}
          </ol>
          <p className="mt-10 text-xs text-slate-500">
            Los Tucus son puntos de este local. No son dinero y no se pueden
            transferir.
          </p>
        </article>
      )}
      </div>
    </>
  );
}
