import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ReenviarAlta } from "@/components/comerciante/reenviar-alta";
import { BotonLink } from "@/components/ui/boton";
import { IconoQr } from "@/components/ui/iconos";
import {
  contextoDelPanel,
  DIAS_POR_VENCER,
  fueSuspendido,
  resumenDelComercio,
} from "@/lib/panel";

export const metadata: Metadata = { title: "Resumen" };

const ENLACE =
  "font-medium text-municipal-600 underline decoration-municipal-600/30 underline-offset-4 transition-colors duration-300 hover:text-municipal-700";

function Cifra({
  rotulo,
  valor,
  nota,
}: {
  rotulo: string;
  valor: number;
  nota?: ReactNode;
}) {
  return (
    <div className="bg-white p-6 sm:p-7">
      <dt className="text-sm text-slate-500">{rotulo}</dt>
      <dd className="titulo mt-3 text-5xl text-tinta-900 tabular-nums">
        {valor.toLocaleString("es-AR")}
      </dd>
      {nota && <p className="mt-2 text-sm text-slate-500">{nota}</p>}
    </div>
  );
}

/** El recuadro grande que dice en qué está el alta. */
function Estado({
  tono,
  volanta,
  titulo,
  children,
}: {
  tono: "espera" | "rechazo" | "aprobado";
  volanta: string;
  titulo: string;
  children: ReactNode;
}) {
  const borde = {
    espera: "border-acento-500 bg-acento-50",
    rechazo: "border-red-300 bg-red-50",
    aprobado: "border-tinta-900/10 bg-white",
  }[tono];

  return (
    <section
      aria-labelledby="titulo-estado"
      className={`rounded-3xl border p-6 sm:p-9 ${borde}`}
    >
      <p className="volanta text-slate-600">{volanta}</p>
      <h1
        id="titulo-estado"
        className="titulo mt-4 text-3xl text-tinta-900 sm:text-4xl"
      >
        {titulo}
      </h1>
      <div className="mt-5 max-w-2xl space-y-4 leading-relaxed text-slate-700">
        {children}
      </div>
    </section>
  );
}

export default async function ResumenDelPanel() {
  const { comercio } = await contextoDelPanel();
  const resumen = await resumenDelComercio(comercio.id, new Date());
  // Rechazar el alta y suspender un local ya aprobado dejan el mismo estado;
  // lo que cambia es qué se le dice al comerciante.
  const suspendido =
    comercio.estado === "RECHAZADO" && (await fueSuspendido(comercio.id));

  return (
    <div className="space-y-8">
      {comercio.estado === "PENDIENTE" && (
        <Estado
          tono="espera"
          volanta="Estado del alta"
          titulo="Tu local está en revisión"
        >
          <p>
            Recibimos tu pedido. El personal de la Municipalidad revisa los
            datos y, cuando lo apruebe, tu local aparece en el directorio del
            Mercado. Hasta entonces no se publica nada.
          </p>
          <p>
            Mientras tanto podés{" "}
            <Link href="/negocios/panel/local" className={ENLACE}>
              completar la ficha
            </Link>{" "}
            y{" "}
            <Link href="/negocios/panel/cupones" className={ENLACE}>
              preparar cupones en borrador
            </Link>
            : quedan guardados y los publicás cuando el alta esté aprobada.
          </p>
        </Estado>
      )}

      {comercio.estado === "RECHAZADO" && (
        <Estado
          tono="rechazo"
          volanta={suspendido ? "Estado del local" : "Estado del alta"}
          titulo={
            suspendido ? "Tu local fue suspendido" : "El alta no fue aprobada"
          }
        >
          {suspendido && (
            <p>
              Salió del directorio del Mercado y sus cupones dejaron de verse
              y de poder canjearse. No se borró nada: si la Municipalidad
              vuelve a aprobarlo, todo queda como estaba.
            </p>
          )}
          {comercio.motivoRechazo?.trim() ? (
            <>
              <p>La Municipalidad dejó este motivo:</p>
              <blockquote className="rounded-2xl border border-red-200 bg-white px-5 py-4 whitespace-pre-line text-tinta-900">
                {comercio.motivoRechazo.trim()}
              </blockquote>
            </>
          ) : (
            <p>La revisión no dejó un motivo escrito.</p>
          )}
          <p>
            Corregí lo que haga falta en{" "}
            <Link href="/negocios/panel/local" className={ENLACE}>
              Mi local
            </Link>{" "}
            y después volvé a enviar el alta. Guardar la ficha no la reenvía:
            eso lo decidís vos con este botón.
          </p>
          <ReenviarAlta />
        </Estado>
      )}

      {comercio.estado === "APROBADO" && (
        <Estado
          tono="aprobado"
          volanta="Estado del alta"
          titulo="Tu local está publicado"
        >
          <p>
            Aparece en el directorio del Mercado y los cambios que hagas en la
            ficha o en tus cupones se ven en el acto.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            {/* Primero y más grande: es lo que se viene a hacer al panel
                cuando hay un vecino en el mostrador. */}
            <BotonLink
              href="/negocios/panel/canjear"
              tamanio="lg"
              className="w-full sm:w-auto"
            >
              <IconoQr className="size-5" />
              Canjear un cupón
            </BotonLink>
            <BotonLink
              href="/negocios/panel/visita"
              tamanio="lg"
              variante="acento"
              className="w-full sm:w-auto"
            >
              <IconoQr className="size-5" />
              Sumar una visita
            </BotonLink>
          </div>
          <div className="flex flex-wrap gap-3">
            <BotonLink href={`/locales/${comercio.slug}`} variante="contorno">
              Ver la página de mi local
            </BotonLink>
            <BotonLink href="/negocios/panel/cupones/nuevo" variante="contorno">
              Crear un cupón
            </BotonLink>
          </div>
        </Estado>
      )}

      <section aria-labelledby="titulo-numeros">
        <h2 id="titulo-numeros" className="volanta text-slate-500">
          Tus cupones
        </h2>
        <dl className="mt-4 grid gap-px overflow-hidden rounded-3xl bg-tinta-900/10 ring-1 ring-tinta-900/10 sm:grid-cols-3">
          <Cifra
            rotulo="Cupones publicados"
            valor={resumen.publicados}
            nota={
              comercio.estado !== "APROBADO"
                ? "Se publican con el alta aprobada."
                : resumen.publicados === resumen.aLaVista
                  ? resumen.borradores > 0
                    ? `Y ${resumen.borradores} en borrador.`
                    : undefined
                  : `${resumen.aLaVista} a la vista hoy.`
            }
          />
          <Cifra
            rotulo="Canjes realizados"
            valor={resumen.canjes}
            nota={
              resumen.canjes > 0 ? (
                <Link href="/negocios/panel/canjes" className={ENLACE}>
                  Ver el historial
                </Link>
              ) : (
                "Entre todos tus cupones."
              )
            }
          />
          <Cifra
            rotulo={`Vencen en ${DIAS_POR_VENCER} días`}
            valor={resumen.porVencer}
            nota={
              resumen.porVencer > 0 ? (
                <Link href="/negocios/panel/cupones" className={ENLACE}>
                  Revisar la vigencia
                </Link>
              ) : undefined
            }
          />
        </dl>
        {comercio.estado !== "APROBADO" && resumen.borradores > 0 && (
          <p className="mt-4 text-sm text-slate-600">
            Tenés {resumen.borradores}{" "}
            {resumen.borradores === 1
              ? "cupón en borrador"
              : "cupones en borrador"}
            , listos para cuando se apruebe el alta.
          </p>
        )}
      </section>
    </div>
  );
}
