import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import {
  colorDeLocal,
  EncabezadoDePantalla,
  formatearNumero,
  Hoja,
  InicialDeLocal,
  Tarjeta,
} from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";
import { destinoSegunRol } from "@/lib/destinos";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { requerirSesion } from "@/lib/session";
import { conSigno, formatearPesos, formatearTucus, textoDelMovimiento } from "@/lib/tucus";
import { movimientoDelUsuario } from "@/lib/tucus-datos";
import type { MotivoDeTucus } from "@prisma/client";

export const metadata: Metadata = {
  title: "Movimiento",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const FECHA = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Tucuman",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** El título del comprobante, corto. */
const TITULOS: Record<MotivoDeTucus, string> = {
  COMPRA: "Tucus por tu compra",
  VISITA: "Tucus por tu visita",
  ANULACION_DE_COMPRA: "Compra anulada",
  ANULACION_DE_VISITA: "Visita anulada",
  REVERSION_MUNICIPAL: "Carga revertida",
  BIENVENIDA: "Bienvenida",
  CANJE_DE_CUPON: "Tucus usados",
  ANULACION_DE_CANJE: "Tucus devueltos",
};

/** Qué pasó, en una frase para quien no sabe cómo funciona por dentro. */
function explicacion(motivo: MotivoDeTucus, local: string): string {
  switch (motivo) {
    case "COMPRA":
      return `${local} te cargó estos Tucus por tu compra, con la regla del local.`;
    case "VISITA":
      return `${local} te cargó estos Tucus por pasar hoy por el local. Se suman una vez por día.`;
    case "ANULACION_DE_COMPRA":
      return `${local} anuló una compra que te había cargado, así que se descontaron sus Tucus.`;
    case "ANULACION_DE_VISITA":
      return `${local} anuló una visita que te había cargado, así que se descontaron sus Tucus.`;
    case "REVERSION_MUNICIPAL":
      return "La Municipalidad revisó esta carga y la revirtió.";
    case "BIENVENIDA":
      return "Tucus de bienvenida a MODO NORTE+.";
    case "CANJE_DE_CUPON":
      return `Usaste estos Tucus para un cupón de ${local}, cuando el local confirmó el canje.`;
    case "ANULACION_DE_CANJE":
      return `${local} anuló el canje de un cupón, así que te devolvió los Tucus que habías usado.`;
  }
}

function Renglon({ rotulo, children, fuerte = false }: { rotulo: string; children: ReactNode; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-sm text-slate-500">{rotulo}</dt>
      <dd className={cn("text-right", fuerte ? "text-lg font-bold text-[#102641]" : "font-semibold text-[#102641]")}>
        {children}
      </dd>
    </div>
  );
}

/**
 * El detalle de un movimiento de la billetera, como un comprobante: cuántos
 * Tucus, de qué local, por qué, cuándo y cómo quedó el saldo ahí. Si la carga
 * se anuló después, lo dice y lleva a la anulación (y al revés).
 */
export default async function DetalleDeMovimiento({ params }: { params: Promise<{ id: string }> }) {
  const [sesion, { id }] = await Promise.all([requerirSesion(), params]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  // Sólo los de esta cuenta: uno ajeno responde 404, igual que uno que no existe.
  const m = await movimientoDelUsuario(sesion.id, id);
  if (!m) notFound();

  const ahora = new Date();
  const positivo = m.cantidad > 0;
  const local = m.comercio?.nombre ?? "MODO NORTE+";
  const anulada = m.compra?.anuladaEn ?? m.visita?.anuladaEn ?? null;
  const esCarga = m.motivo === "COMPRA" || m.motivo === "VISITA" || m.motivo === "CANJE_DE_CUPON";
  const esCanje = m.motivo === "CANJE_DE_CUPON" || m.motivo === "ANULACION_DE_CANJE";
  const saldoAntes = m.saldoEnLocal !== null ? m.saldoEnLocal - m.cantidad : null;

  return (
    <>
      <EncabezadoDePantalla titulo="Detalle" volverA="/mis-tucus/actividad" />
      <div className="space-y-4 px-5 lg:max-w-xl lg:px-0">
        {/* El comprobante: arriba el local y la cantidad grande. */}
        <Tarjeta className="relative overflow-hidden px-0 pt-0 pb-2">
          <div
            style={{ backgroundColor: m.comercio ? colorDeLocal(m.comercio.id) : "#145ACB" }}
            className="relative flex flex-col items-center px-5 pt-6 pb-14 text-center text-white"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full border-[18px] border-white/10"
            />
            <p className="relative text-sm font-semibold text-white/85">{TITULOS[m.motivo]}</p>
            <p className="relative mt-2 text-5xl leading-none font-bold tabular-nums">{conSigno(m.cantidad)}</p>
            <p className="relative mt-1 text-sm font-semibold tracking-wide text-white/85">TUCUS</p>
            {anulada && esCarga && (
              <span className="relative mt-3 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                Anulada después
              </span>
            )}
          </div>
          {/* El borde de ticket: el blanco «muerde» el color de arriba. */}
          <div aria-hidden="true" className="relative -mt-5 flex justify-center gap-2 px-4">
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} className="size-5 shrink-0 rounded-full bg-white" />
            ))}
          </div>

          <div className="px-5">
            <div className="flex items-center gap-3 pt-2">
              {m.comercio ? (
                <InicialDeLocal id={m.comercio.id} nombre={m.comercio.nombre} />
              ) : (
                <span className="grid size-11 place-items-center rounded-full bg-[#145ACB] font-bold text-white">M</span>
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#102641]">{local}</p>
                <p className="text-sm text-slate-500">
                  {textoDelMovimiento(m.motivo, m.local, m.importeCentavos)}
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600">{explicacion(m.motivo, local)}</p>

            <dl className="mt-3 divide-y divide-dashed divide-slate-200">
              <Renglon rotulo="Fecha">
                <span className="first-letter:uppercase">{FECHA.format(m.creadoEn)}</span>
              </Renglon>
              <Renglon rotulo="Hora">{horaDelDia(m.creadoEn)} h</Renglon>
              {m.compra && (
                <>
                  <Renglon rotulo="Importe de la compra">{formatearPesos(m.compra.importeCentavos)}</Renglon>
                  <Renglon rotulo="Regla del local">1 Tucu cada {formatearPesos(m.compra.centavosPorTucu)}</Renglon>
                  {m.compra.numeroDeTicket && (
                    <Renglon rotulo="Ticket">
                      <span className="font-mono">{m.compra.numeroDeTicket}</span>
                    </Renglon>
                  )}
                </>
              )}
              {m.cupon && (
                <Renglon rotulo="Cupón">
                  <Link href={`/mis-tucus/beneficios/${m.cupon.id}`} className="text-[#145ACB] underline-offset-2 hover:underline">
                    {m.cupon.titulo}
                  </Link>
                </Renglon>
              )}
              {saldoAntes !== null && (
                <Renglon rotulo="Tenías en el local">{formatearTucus(saldoAntes)}</Renglon>
              )}
              <Renglon rotulo={positivo ? "Se sumaron" : "Se descontaron"}>
                <span className={positivo ? "text-[#087350]" : "text-rose-700"}>{conSigno(m.cantidad)}</span>
              </Renglon>
              {m.saldoEnLocal !== null && (
                <Renglon rotulo="Te quedaron" fuerte>
                  {formatearTucus(m.saldoEnLocal)}
                </Renglon>
              )}
              <Renglon rotulo="N.º de movimiento">
                <span className="font-mono text-sm">{formatearNumero(m.numero)}</span>
              </Renglon>
            </dl>
          </div>
        </Tarjeta>

        {/* El otro renglón del mismo hecho: la anulación de esta carga, o la carga anulada. */}
        {m.relacionado && (
          <Link
            href={`/mis-tucus/movimientos/${m.relacionado.id}`}
            className="flex items-center gap-3 rounded-[22px] bg-white p-4 transition-colors hover:bg-slate-50"
          >
            <Hoja />
            <span className="min-w-0 flex-1 text-sm leading-snug">
              <span className="block font-semibold text-[#102641]">
                {esCarga
                  ? esCanje
                    ? "Ver la devolución"
                    : "Ver la anulación"
                  : esCanje
                    ? "Ver el canje original"
                    : "Ver la carga original"}
              </span>
              <span className="text-slate-500">{fechaYHora(m.relacionado.creadoEn, ahora)}</span>
            </span>
            <span aria-hidden="true" className="text-slate-400">›</span>
          </Link>
        )}

        {m.comercio && (
          <Link
            href={`/mis-tucus/local/${m.comercio.id}`}
            className="flex h-12 items-center justify-center rounded-2xl bg-[#145ACB]/10 font-semibold text-[#145ACB] transition-colors hover:bg-[#145ACB]/15"
          >
            Ver mis Tucus en {m.comercio.nombre}
          </Link>
        )}
      </div>
    </>
  );
}
