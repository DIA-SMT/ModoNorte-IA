import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { obtenerCupon } from "@/actions/canjes";
import { AlTope } from "@/components/canje/al-tope";
import { CodigoQr } from "@/components/canje/codigo-qr";
import { SeguimientoDelCanje } from "@/components/canje/seguimiento";
import { Sello } from "@/components/tucus/app/cupones";
import { EncabezadoDePantalla, Tarjeta } from "@/components/tucus/billetera";
import { BotonEnvio } from "@/components/ui/boton-envio";
import {
  estadoEfectivoDelCanje,
  formatearCodigoCorto,
  momentoDeAnulacion,
  textoDeNoEmitir,
} from "@/lib/canjes";
import { datosParaEmitir, obtenerCanjeDelUsuario, veredictoDeEmision } from "@/lib/canjes-datos";
import { cn } from "@/lib/cn";
import { destinoSegunRol } from "@/lib/destinos";
import { ubicacionDeLocal } from "@/lib/etiquetas";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { origenPublico } from "@/lib/origen";
import { requerirSesion, type SesionApp } from "@/lib/session";

/*
  Igual que /mis-cupones/<id>: un código que vale un beneficio. No se indexa,
  no se guarda en caché y no manda su dirección a nadie.
*/
export const metadata: Metadata = {
  title: "Tu código",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

const BOTON =
  "flex h-14 w-full items-center justify-center rounded-2xl bg-[#145ACB] text-lg font-semibold text-white transition-colors hover:bg-[#0F4BAE]";

/** La URL del QR: la pantalla de confirmación del comercio, con el código largo. */
async function urlDeConfirmacion(codigo: string): Promise<string | null> {
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, await headers());
  return origen ? `${origen}/negocios/panel/canjear?c=${codigo}` : null;
}

function Estado({ tono, titulo, children }: { tono: "exito" | "espera" | "error"; titulo: string; children: ReactNode }) {
  return (
    <div
      role="status"
      className={cn(
        "mt-5 rounded-[18px] px-5 py-5 text-center",
        tono === "exito" && "bg-[#EAF7F3] text-[#0b3d2e]",
        tono === "espera" && "bg-amber-50 text-amber-900",
        tono === "error" && "bg-rose-50 text-rose-900",
      )}
    >
      <p className="text-2xl font-bold">{titulo}</p>
      <div className="mt-1 space-y-1 text-sm leading-relaxed">{children}</div>
    </div>
  );
}

/** Pedir otro código del mismo cupón, o por qué no se puede. */
async function OtroCodigo({ sesion, cuponId, limite }: { sesion: SesionApp; cuponId: string; limite: number }) {
  const datos = await datosParaEmitir(sesion.id, cuponId);
  const veredicto = datos ? veredictoDeEmision(datos, sesion, new Date()) : null;
  if (!veredicto) return null;

  if (!veredicto.ok) {
    const motivo = textoDeNoEmitir(veredicto, limite);
    return (
      <p className="mt-4 text-sm leading-relaxed text-slate-600">
        <strong className="font-semibold text-[#102641]">{motivo.titulo}.</strong> {motivo.texto}
      </p>
    );
  }
  if (veredicto.reutilizar) {
    return (
      <Link href={`/mis-tucus/cupones/${veredicto.reutilizar.id}`} className={cn(BOTON, "mt-4")}>
        Ver mi código vigente
      </Link>
    );
  }
  return (
    <form action={obtenerCupon.bind(null, cuponId)} className="mt-4">
      <input type="hidden" name="desde" value="app" />
      <BotonEnvio ancho textoEnviando="Generando…" className="h-14 rounded-2xl bg-[#145ACB] text-lg font-semibold hover:bg-[#0F4BAE]">
        Generar otro
      </BotonEnvio>
    </form>
  );
}

/**
 * Un cupón pedido, dentro de la app: el QR y el código corto para mostrar en
 * el mostrador, con cuánto le queda; o en qué quedó. Mismos datos y mismas
 * reglas que /mis-cupones/<id>.
 */
export default async function CuponEnLaApp({ params }: { params: Promise<{ id: string }> }) {
  const [sesion, { id }] = await Promise.all([requerirSesion(), params]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  // Sólo el dueño: uno ajeno responde 404, igual que uno que no existe.
  const canje = await obtenerCanjeDelUsuario(sesion.id, id);
  if (!canje) notFound();

  const ahora = new Date();
  const estado = estadoEfectivoDelCanje(canje, ahora);
  const { cupon } = canje;
  const { comercio } = cupon;
  const corto = formatearCodigoCorto(canje.codigoCorto);
  const url = estado === "EMITIDO" ? await urlDeConfirmacion(canje.codigo) : null;

  return (
    <>
      <AlTope clave={`${canje.id}:${estado}`} />
      <EncabezadoDePantalla titulo="" volverA="/mis-tucus/cupones" />
      <div className="space-y-4 px-5 lg:max-w-md lg:px-0">
        <Tarjeta className="px-5 pt-5 pb-6 text-center">
          <div className="flex items-center gap-3 text-left">
            <Sello apagado={estado === "VENCIDO" || estado === "ANULADO"}>{cupon.sello}</Sello>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#145ACB]">{comercio.nombre}</p>
              <h1 className="line-clamp-2 text-xl leading-tight font-bold text-[#102641]">{cupon.titulo}</h1>
            </div>
          </div>

          {estado === "EMITIDO" && (
            <>
              <p className="mt-5 text-sm font-semibold text-[#102641]">Mostrale este código al vendedor</p>
              {url ? (
                <div className="mx-auto mt-3 w-full max-w-[14rem] overflow-hidden rounded-2xl ring-1 ring-slate-200">
                  <CodigoQr contenido={url} className="h-auto w-full" />
                </div>
              ) : (
                <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  No pudimos dibujar el QR. Dictale el código de abajo.
                </p>
              )}
              <p className="mt-3 text-xs text-slate-500">O dictale este código</p>
              <p
                className="mt-0.5 font-mono text-4xl font-bold tracking-[0.18em] text-[#102641] select-all"
                aria-label={`Código: ${canje.codigoCorto.split("").join(" ")}`}
              >
                {corto}
              </p>
              <div className="mt-2">
                <SeguimientoDelCanje
                  key={canje.id}
                  canjeId={canje.id}
                  restanteMs={canje.expiraEn.getTime() - ahora.getTime()}
                />
                <p className="mt-0.5 text-xs text-slate-500">Vale hasta las {horaDelDia(canje.expiraEn)} h</p>
              </div>
              {canje.tucusPorCanje && (
                <p className="mt-4 rounded-2xl bg-[#FFF8CC] px-4 py-3 text-sm leading-snug text-[#102641]">
                  Cuando el local lo confirme se te descuentan{" "}
                  <strong className="font-bold">{canje.tucusPorCanje.toLocaleString("es-AR")} Tucus</strong> de ahí.
                </p>
              )}
            </>
          )}

          {estado === "CANJEADO" && (
            <Estado tono="exito" titulo="¡Canjeado!">
              <p>El local confirmó tu cupón.</p>
              {canje.tucusPorCanje && <p>Usaste {canje.tucusPorCanje.toLocaleString("es-AR")} Tucus del local.</p>}
              {canje.canjeadoEn && <p>{fechaYHora(canje.canjeadoEn, ahora)}</p>}
            </Estado>
          )}

          {estado === "VENCIDO" && (
            <>
              <Estado tono="espera" titulo="Este código venció">
                <p>Duran 10 minutos y éste no llegó a usarse. No perdiste nada: podés pedir otro.</p>
              </Estado>
              <OtroCodigo sesion={sesion} cuponId={cupon.id} limite={cupon.limitePorUsuario} />
            </>
          )}

          {estado === "ANULADO" && (
            <>
              <Estado tono="error" titulo="Canje anulado">
                <p>El local anuló este canje, así que no cuenta como usado.</p>
                <p>{fechaYHora(momentoDeAnulacion(canje), ahora)}</p>
              </Estado>
              <OtroCodigo sesion={sesion} cuponId={cupon.id} limite={cupon.limitePorUsuario} />
            </>
          )}
        </Tarjeta>

        <p className="text-center text-sm text-slate-500">{ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}</p>
        <Link
          href={`/mis-tucus/beneficios/${cupon.id}`}
          className="flex h-12 items-center justify-center rounded-2xl bg-[#145ACB]/10 font-semibold text-[#145ACB] transition-colors hover:bg-[#145ACB]/15"
        >
          Ver el beneficio
        </Link>
      </div>
    </>
  );
}
