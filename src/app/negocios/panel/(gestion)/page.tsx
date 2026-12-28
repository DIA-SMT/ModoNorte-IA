import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { cerrarSesion } from "@/actions/auth";
import { AvisosDeCambios } from "@/components/comerciante/avisos-de-cambios";
import { IconoQrDeCaja } from "@/components/comerciante/app-del-mostrador";
import { PrimerosPasos } from "@/components/comerciante/primeros-pasos";
import { ReenviarAlta } from "@/components/comerciante/reenviar-alta";
import { SemanaDelLocal } from "@/components/comerciante/semana-del-local";
import { InstalarApp } from "@/components/tucus/app/instalar-app";
import { CurvasMunicipales, InicialDeLocal, Tarjeta, TituloDeBloque } from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";
import { destinoParaCambiarClave } from "@/lib/destinos";
import { ESTADOS_COMERCIO } from "@/lib/etiquetas";
import { cambiosEsperando, cambiosNoPublicados } from "@/lib/revision-datos";
import { contextoDelPanel, DIAS_POR_VENCER, fueSuspendido, resumenDelComercio, yaEmpezo } from "@/lib/panel";
import { conCambios } from "@/lib/revision-reglas";
import { semanaDelLocal } from "@/lib/tablero-datos";
import { textoDeRegla } from "@/lib/tucus";
import { reglaVigente } from "@/lib/tucus-datos";

// La plantilla del marco no alcanza a la página de su mismo nivel: el título va entero.
export const metadata: Metadata = { title: { absolute: "Mi local" } };

const BASE = "/negocios/panel";

/** Los cuatro accesos grandes: lo que se viene a hacer a la app. */
function Acceso({
  href,
  titulo,
  detalle,
  icono,
  destacado = false,
}: {
  href: string;
  titulo: string;
  detalle: string;
  icono: ReactNode;
  destacado?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-28 flex-col justify-between rounded-[22px] p-4 transition-transform active:scale-[0.98]",
        destacado ? "bg-[#F5D90A] text-[#102641]" : "bg-white text-[#102641] hover:bg-white/80",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-10 place-items-center rounded-full",
          destacado ? "bg-white/70" : "bg-[#145ACB]/10 text-[#145ACB]",
        )}
      >
        {icono}
      </span>
      <span>
        <span className="block font-bold">{titulo}</span>
        <span className={cn("block text-xs", destacado ? "text-[#102641]/75" : "text-slate-500")}>{detalle}</span>
      </span>
    </Link>
  );
}

function Trazo({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5">
      {children}
    </svg>
  );
}

/** Una cifra de los cupones, con un enlace opcional debajo. */
function Cifra({ rotulo, valor, enlace }: { rotulo: string; valor: number; enlace?: { href: string; texto: string } }) {
  return (
    <div className="rounded-[18px] bg-[#F3F5F9] p-3">
      <dt className="text-xs leading-tight text-slate-500">{rotulo}</dt>
      <dd className="mt-1 text-2xl font-bold text-[#102641] tabular-nums">{valor.toLocaleString("es-AR")}</dd>
      {enlace && (
        <Link href={enlace.href} className="mt-1 block text-xs font-semibold text-[#145ACB]">
          {enlace.texto} →
        </Link>
      )}
    </div>
  );
}

function Fila({ href, children, detalle }: { href: string; children: ReactNode; detalle?: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-[#102641]">{children}</span>
          {detalle && <span className="block text-sm text-slate-500">{detalle}</span>}
        </span>
        <span aria-hidden="true" className="text-xl text-slate-400">
          ›
        </span>
      </Link>
    </li>
  );
}

const PILDORA_DE_ESTADO = {
  APROBADO: "bg-[#EAF7F3] text-[#087350]",
  PENDIENTE: "bg-[#FFF8CC] text-[#6B5A00]",
  RECHAZADO: "bg-rose-100 text-rose-800",
} as const;

/**
 * El inicio de «Mi local»: el local y cómo está su alta, los accesos de todos
 * los días y, abajo, todo lo demás, como el Perfil de la app del vecino.
 */
export default async function InicioDeMiLocal() {
  const { sesion, comercio } = await contextoDelPanel();
  const ahora = new Date();
  const resumen = await resumenDelComercio(comercio.id, ahora);
  // Rechazar el alta y suspender un local ya aprobado dejan el mismo estado;
  // lo que cambia es qué se le dice al comerciante.
  const suspendido = comercio.estado === "RECHAZADO" && (await fueSuspendido(comercio.id));
  const aprobado = comercio.estado === "APROBADO";
  const [esperando, noPublicados] = aprobado
    ? await Promise.all([cambiosEsperando(comercio.id), cambiosNoPublicados(comercio.id, ahora)])
    : [[], []];
  // Lo de un local que ya trabaja: antes de aprobarlo no hay ni caja ni público.
  const marcha = aprobado
    ? await Promise.all([yaEmpezo(comercio.id), semanaDelLocal(comercio.id, ahora), reglaVigente(comercio.id)])
    : null;

  return (
    <>
      <div className="relative overflow-hidden bg-[#145ACB] px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16 text-white lg:rounded-[28px] lg:px-10 lg:pt-8 lg:pb-16">
        <CurvasMunicipales />
        <div className="relative flex items-center gap-4">
          <InicialDeLocal id={comercio.id} nombre={comercio.nombre} className="size-14 text-2xl ring-4 ring-white/25" />
          <div className="min-w-0">
            <p className="text-sm text-white/75">Mi local</p>
            <h1 className="text-2xl leading-tight font-bold break-words lg:text-3xl">{comercio.nombre}</h1>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
              PILDORA_DE_ESTADO[comercio.estado],
            )}
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {suspendido ? "Suspendido" : ESTADOS_COMERCIO[comercio.estado]}
          </span>
          {aprobado && (
            <Link href={`/locales/${comercio.slug}`} className="text-sm font-semibold text-white/85 hover:text-white">
              Ver mi página en el sitio →
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-6 px-5 pt-5 lg:px-0 lg:pt-8">
        {comercio.estado === "PENDIENTE" && (
          <Tarjeta className="bg-[#FFF8CC] text-[#3d3300]">
            <h2 className="text-lg font-bold">Tu local está en revisión</h2>
            <p className="mt-2 text-sm leading-relaxed">
              La Municipalidad revisa los datos y, cuando apruebe el alta, tu local aparece en el
              Mercado y podés cargar Tucus y canjear cupones. Mientras tanto podés{" "}
              <Link href={`${BASE}/local`} className="font-semibold underline">
                sumar el logo, las fotos y los horarios
              </Link>{" "}
              y{" "}
              <Link href={`${BASE}/cupones`} className="font-semibold underline">
                preparar cupones en borrador
              </Link>
              .
            </p>
          </Tarjeta>
        )}

        {comercio.estado === "RECHAZADO" && (
          <Tarjeta className="space-y-3 bg-rose-50 text-rose-950">
            <h2 className="text-lg font-bold">{suspendido ? "Tu local fue suspendido" : "El alta no fue aprobada"}</h2>
            {suspendido && (
              <p className="text-sm leading-relaxed">
                Salió del directorio del Mercado y sus cupones dejaron de verse y de poder canjearse.
                No se borró nada: si la Municipalidad vuelve a aprobarlo, todo queda como estaba.
              </p>
            )}
            {comercio.motivoRechazo?.trim() ? (
              <>
                <p className="text-sm">La Municipalidad dejó este motivo:</p>
                <blockquote className="rounded-2xl bg-white px-4 py-3 text-sm whitespace-pre-line text-[#102641]">
                  {comercio.motivoRechazo.trim()}
                </blockquote>
              </>
            ) : (
              <p className="text-sm">La revisión no dejó un motivo escrito.</p>
            )}
            <p className="text-sm leading-relaxed">
              Corregí lo que haga falta en la{" "}
              <Link href={`${BASE}/local`} className="font-semibold underline">
                ficha del local
              </Link>{" "}
              y después volvé a enviar el alta. Guardar la ficha no la reenvía: eso lo decidís vos con
              este botón.
            </p>
            <ReenviarAlta />
          </Tarjeta>
        )}

        <AvisosDeCambios esperando={esperando.map((cambio) => cambio.seccion)} noPublicados={noPublicados} />

        {aprobado && (
          <section aria-label="Accesos" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Acceso
              href={`${BASE}/caja`}
              titulo="Cargar Tucus"
              detalle="A quien está en la caja"
              icono={
                <Trazo>
                  <path d="M12 5v14M5 12h14" />
                </Trazo>
              }
            />
            <Acceso
              href={`${BASE}/canjear`}
              titulo="Canjear un cupón"
              detalle="Con el código del vecino"
              icono={
                <Trazo>
                  <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" />
                </Trazo>
              }
            />
            <Acceso
              href={`${BASE}/qr`}
              titulo="Mostrar QR"
              detalle="El de la caja, en pantalla"
              icono={<IconoQrDeCaja className="size-5" />}
              destacado
            />
            <Acceso
              href={`${BASE}/cupones/nuevo`}
              titulo="Nuevo cupón"
              detalle="De regalo o con Tucus"
              icono={
                <Trazo>
                  <path d="M4 4h7.2L20 12.8 12.8 20 4 11.2z" />
                  <circle cx="8.3" cy="8.3" r="1.4" />
                </Trazo>
              }
            />
          </section>
        )}

        <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
          <div className="space-y-6">
            {marcha && (
              <>
                <PrimerosPasos
                  {...marcha[0]}
                  // Con lo que mandó a revisar: ese paso ya lo dio.
                  conHorarios={Boolean(conCambios(comercio, esperando).horarios?.trim())}
                  regla={textoDeRegla(marcha[2])}
                />
                {/* Antes de la primera carga serían siete ceros. */}
                {(marcha[0].cargo || resumen.canjes > 0) && <SemanaDelLocal {...marcha[1]} />}
              </>
            )}

            <section aria-labelledby="titulo-cupones">
              <TituloDeBloque enlace={{ href: `${BASE}/cupones`, texto: "Ver todos" }}>
                <span id="titulo-cupones">Tus cupones</span>
              </TituloDeBloque>
              <Tarjeta>
                <dl className="grid grid-cols-3 gap-2">
                  <Cifra rotulo="Publicados" valor={resumen.publicados} />
                  <Cifra
                    rotulo="Canjes"
                    valor={resumen.canjes}
                    enlace={resumen.canjes > 0 ? { href: `${BASE}/canjes`, texto: "Historial" } : undefined}
                  />
                  <Cifra
                    rotulo={`Vencen en ${DIAS_POR_VENCER} días`}
                    valor={resumen.porVencer}
                    enlace={resumen.porVencer > 0 ? { href: `${BASE}/cupones`, texto: "Revisar" } : undefined}
                  />
                </dl>
                <p className="mt-3 text-sm text-slate-500">
                  {!aprobado
                    ? resumen.borradores > 0
                      ? `Tenés ${resumen.borradores} en borrador, listos para cuando se apruebe el alta.`
                      : "Se publican cuando se apruebe el alta."
                    : resumen.publicados !== resumen.aLaVista
                      ? `${resumen.aLaVista} a la vista hoy.`
                      : resumen.borradores > 0
                        ? `Y ${resumen.borradores} en borrador.`
                        : resumen.publicados === 0
                          ? "Todavía no tenés ninguno publicado."
                          : "Los cupones con Tucus los ven sólo tus clientes."}
                </p>
              </Tarjeta>
            </section>

            <div className="lg:hidden">
              <InstalarApp app="local" />
            </div>
          </div>

          <div className="space-y-6">
            <Tarjeta className="overflow-hidden p-0">
              <ul className="divide-y divide-slate-100">
                {aprobado && (
                  <Fila href={`${BASE}/tucus`} detalle="Cuántos Tucus da tu local y el cartel para imprimir">
                    Regla y cartel QR
                  </Fila>
                )}
                {/* Un local suspendido puede tener canjes de antes. */}
                {(aprobado || resumen.canjes > 0) && (
                  <>
                    <Fila href={`${BASE}/movimiento`} detalle="Gráficos de tus atenciones, clientes y Tucus">
                      Movimiento
                    </Fila>
                    <Fila href={`${BASE}/canjes`} detalle="Los cupones que confirmaste">
                      Historial de canjes
                    </Fila>
                  </>
                )}
                <Fila href={`${BASE}/local`} detalle="Lo que ven los vecinos de tu local">
                  Ficha del local
                </Fila>
                <Fila href="/mis-tucus" detalle="Tu billetera, como cliente de otros locales">
                  Mis Tucus
                </Fila>
                {sesion.tieneClave && (
                  // Después del cambio vuelve acá, a la app.
                  <Fila href={destinoParaCambiarClave(BASE)}>Cambiar la contraseña</Fila>
                )}
                <Fila href="/" detalle="Sale de la app: historia y novedades">
                  Ir al sitio del Mercado del Norte
                </Fila>
              </ul>
            </Tarjeta>

            <form action={cerrarSesion}>
              <button
                type="submit"
                className="h-12 w-full rounded-2xl bg-white font-semibold text-rose-700 transition-colors hover:bg-rose-50"
              >
                Salir
              </button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
