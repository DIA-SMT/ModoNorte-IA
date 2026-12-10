import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import {
  AvisoDePlataforma,
  CascaronPlataforma,
} from "@/components/plataforma/marco";
import { Medallon } from "@/components/plataforma/medallon";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import {
  IconoFlechaIzquierda,
  IconoReloj,
  IconoUbicacion,
} from "@/components/ui/iconos";
import { obtenerCuponPublico } from "@/lib/consultas-publicas";
import {
  cuposRestantes,
  estadoPublicoDelCupon,
  type EstadoPublicoCupon,
} from "@/lib/cupones";
import { RUTA_INGRESO } from "@/lib/destinos";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";
import { textoDesde, textoHasta } from "@/lib/fechas";
import { obtenerSesion } from "@/lib/session";

// Depende de la base, de la sesión y de la hora: nunca se arma al compilar.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  // `obtenerCuponPublico` valida el id y devuelve `null` para todo lo que no
  // se puede mostrar; la página responde 404 por su cuenta.
  const cupon = await obtenerCuponPublico(id);
  if (!cupon) return { title: "Beneficio no encontrado" };

  return {
    title: `${cupon.titulo} · ${cupon.comercio.nombre}`,
    description: cupon.detalle,
    // Un local de ejemplo no tiene por qué salir en un buscador como si
    // ofreciera algo.
    ...(cupon.comercio.esEjemplo
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

/** Lo que se le dice a quien llega a un cupón que no se puede pedir. */
function avisoDeEstado(
  estado: Exclude<EstadoPublicoCupon, "vigente" | "no-publicado">,
  desde: string,
): { titulo: string; texto: string } {
  switch (estado) {
    case "todavia-no":
      return {
        titulo: "Todavía no empezó",
        texto: `Este beneficio se va a poder pedir ${desde}.`,
      };
    case "vencido":
      return {
        titulo: "Este beneficio ya venció",
        texto: "Terminó su vigencia y ya no se puede pedir.",
      };
    case "agotado":
      return {
        titulo: "Se agotaron los cupos",
        texto: "Ya se pidieron todos los que había disponibles.",
      };
    case "pausado":
      return {
        titulo: "Está en pausa",
        texto:
          "Por ahora no se puede pedir. Puede volver a estar disponible más adelante.",
      };
  }
}

function Dato({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="bg-white p-5 sm:p-6">
      <dt className="volanta text-slate-500">{rotulo}</dt>
      <dd className="mt-2 font-medium text-tinta-900">{children}</dd>
    </div>
  );
}

export default async function DetalleDelCupon({ params }: Props) {
  const { id } = await params;

  const [cupon, sesion] = await Promise.all([
    obtenerCuponPublico(id),
    obtenerSesion(),
  ]);
  if (!cupon) notFound();

  const ahora = new Date();
  const estado = estadoPublicoDelCupon(cupon, ahora);
  // La consulta ya dejó afuera borradores y finalizados; esto es por si la
  // regla y la consulta alguna vez dejan de coincidir. Ante la duda, 404.
  if (estado === "no-publicado") notFound();

  const { comercio } = cupon;
  const ruta = `/beneficios/${cupon.id}`;
  const restantes = cuposRestantes(cupon);
  const diasYHorarios = cupon.diasYHorarios?.trim();
  const condiciones = cupon.condiciones?.trim();

  const aviso =
    estado === "vigente"
      ? null
      : avisoDeEstado(
          estado,
          // «Desde el 5 de enero» → «desde el 5 de enero», para ir en una frase.
          textoDesde(cupon.vigenteDesde, ahora).replace(/^D/, "d"),
        );

  return (
    <CascaronPlataforma
      seccion="beneficios"
      sesion={<SesionEnBarra sesion={sesion} volverA={ruta} />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-8 pb-28 sm:px-8 sm:pt-12">
        <Link
          href="/beneficios"
          className="inline-flex items-center gap-2 rounded-full text-sm font-medium text-slate-600 transition-colors duration-300 hover:text-tinta-900"
        >
          <IconoFlechaIzquierda className="size-4" />
          Todos los beneficios
        </Link>

        {comercio.esEjemplo && (
          <div className="mt-6">
            <AvisoDePlataforma aviso="ejemplos" />
          </div>
        )}

        <div
          className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-start lg:gap-8"
          style={{ animation: "entrar 0.9s var(--ease-salida) both" }}
        >
          <article className="rounded-3xl border border-tinta-900/10 bg-white p-7 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] sm:p-10">
            <div className="flex items-start justify-between gap-5">
              <p className="volanta pt-3 text-municipal-600">
                {RUBROS[comercio.rubro]}
              </p>
              <span className="titulo grid size-28 shrink-0 -rotate-6 place-items-center rounded-full bg-acento-400 px-2 text-center text-3xl leading-none break-words text-tinta-950 sm:size-36 sm:text-4xl">
                {cupon.sello}
              </span>
            </div>

            <h1 className="titulo mt-6 text-4xl text-tinta-900 sm:text-5xl lg:text-6xl">
              {cupon.titulo}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              {cupon.detalle}
            </p>

            <dl className="mt-9 grid gap-px overflow-hidden rounded-2xl bg-tinta-900/10 ring-1 ring-tinta-900/10 sm:grid-cols-2">
              <Dato rotulo="Vigencia">
                {estado === "todavia-no"
                  ? `${textoDesde(cupon.vigenteDesde, ahora)}. `
                  : null}
                {textoHasta(cupon.vigenteHasta, ahora, { conHora: true })}
              </Dato>
              {diasYHorarios && (
                <Dato rotulo="Días y horarios">{diasYHorarios}</Dato>
              )}
              {restantes !== null && (
                <Dato rotulo="Cupos">
                  {restantes === 0
                    ? "Agotados"
                    : restantes === 1
                      ? "Queda 1"
                      : `Quedan ${restantes}`}
                  <span className="font-normal text-slate-500">
                    {" "}
                    de {cupon.cupoTotal}
                  </span>
                </Dato>
              )}
              <Dato rotulo="Por persona">
                {cupon.limitePorUsuario === 1
                  ? "Uno por persona"
                  : `Hasta ${cupon.limitePorUsuario} por persona`}
              </Dato>
            </dl>

            {condiciones && (
              <div className="mt-8">
                <h2 className="volanta text-slate-500">Condiciones</h2>
                <p className="mt-3 leading-relaxed whitespace-pre-line text-slate-600">
                  {condiciones}
                </p>
              </div>
            )}

            <div className="mt-10 border-t border-dashed border-tinta-900/15 pt-8">
              {aviso ? (
                // No está a la vista: se explica por qué y no hay nada que pedir.
                <Alerta
                  tipo="advertencia"
                  titulo={aviso.titulo}
                  className="rounded-2xl"
                >
                  {aviso.texto}
                </Alerta>
              ) : sesion ? (
                /*
                  ⚓ FASE D — acá engancha la emisión del canje.

                  En este punto ya se sabe todo lo que hace falta: hay sesión
                  (`sesion.id`) y el cupón está a la vista (`estado ===
                  "vigente"`). Este aviso se reemplaza por el formulario que
                  llama a la Server Action de emisión, que tiene que volver a
                  verificar las dos cosas —con `estaALaVista` de
                  src/lib/cupones.ts— además del `limitePorUsuario`, y mostrar
                  el QR o el canje EMITIDO que la persona ya tenga.
                */
                <Alerta
                  tipo="info"
                  titulo="El canje con QR se habilita próximamente"
                  className="rounded-2xl"
                >
                  Ya ingresaste, así que no te falta nada. Cuando el canje esté
                  activo, desde acá vas a poder generar tu código para mostrar
                  en el local.
                </Alerta>
              ) : (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Link
                    href={`${RUTA_INGRESO}?volverA=${encodeURIComponent(ruta)}`}
                    className="rounded-full bg-municipal-500 px-8 py-4 text-base font-semibold text-white transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-municipal-600"
                  >
                    Quiero este cupón
                  </Link>
                  <p className="text-sm text-slate-500">
                    Te vamos a pedir que ingreses.
                  </p>
                </div>
              )}
            </div>
          </article>

          <aside
            aria-labelledby="titulo-local"
            className="rounded-3xl border border-tinta-900/10 bg-white p-7"
          >
            <p className="volanta text-slate-500">Dónde se usa</p>
            <div className="mt-5 flex items-center gap-4">
              <Medallon
                nombre={comercio.nombre}
                rubro={comercio.rubro}
                logo={comercio.logo}
              />
              <div className="min-w-0">
                <h2 id="titulo-local" className="titulo text-2xl text-tinta-900">
                  {comercio.nombre}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {RUBROS[comercio.rubro]}
                </p>
              </div>
            </div>

            <ul className="mt-6 space-y-3 text-[0.95rem] text-slate-600">
              <li className="flex items-start gap-3">
                <IconoUbicacion className="mt-0.5 size-5 shrink-0 text-municipal-500" />
                <span>
                  <span className="sr-only">Ubicación: </span>
                  {ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}
                </span>
              </li>
              {comercio.horarios && (
                <li className="flex items-start gap-3">
                  <IconoReloj className="mt-0.5 size-5 shrink-0 text-municipal-500" />
                  <span>
                    <span className="sr-only">Horarios: </span>
                    {comercio.horarios}
                  </span>
                </li>
              )}
            </ul>

            <Link
              href={`/locales/${comercio.slug}`}
              className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold text-municipal-600 transition-colors duration-300 hover:text-municipal-700"
            >
              Ver el local
              <span
                aria-hidden="true"
                className="transition-transform duration-500 group-hover:translate-x-1.5"
              >
                →
              </span>
            </Link>
          </aside>
        </div>
      </div>
    </CascaronPlataforma>
  );
}
