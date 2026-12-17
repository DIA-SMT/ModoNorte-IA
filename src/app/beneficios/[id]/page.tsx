import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { obtenerCupon } from "@/actions/canjes";
import {
  AvisoDePlataforma,
  CascaronPlataforma,
} from "@/components/plataforma/marco";
import { Medallon } from "@/components/plataforma/medallon";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import {
  IconoFlechaIzquierda,
  IconoReloj,
  IconoUbicacion,
} from "@/components/ui/iconos";
import { textoDeNoEmitir } from "@/lib/canjes";
import { datosParaEmitir, veredictoDeEmision } from "@/lib/canjes-datos";
import { obtenerCuponPublico } from "@/lib/consultas-publicas";
import {
  cuposRestantes,
  estadoPublicoDelCupon,
  type EstadoPublicoCupon,
} from "@/lib/cupones";
import { RUTA_INGRESO } from "@/lib/destinos";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";
import { textoDesde, textoHasta } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { obtenerSesion } from "@/lib/session";

// Depende de la base, de la sesión y de la hora: nunca se arma al compilar.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** El botón de pedir el cupón, con la forma de los llamados del sitio. */
const BOTON_PEDIR =
  "h-auto rounded-full px-8 py-4 text-base font-semibold transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5";

/** Lo que la acción de emitir deja en la URL cuando no pudo. */
const AVISOS_DE_EMISION: Record<string, string> = {
  ritmo:
    "Pediste muchos códigos seguidos. Esperá unos minutos y volvé a probar.",
  error: "No pudimos generar tu código. Probá de nuevo en un momento.",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  // `obtenerCuponPublico` valida el id y devuelve `null` para todo lo que no
  // se puede mostrar; la página responde 404 por su cuenta.
  const cupon = await obtenerCuponPublico(id);
  if (!cupon) return { title: "Beneficio no encontrado" };
  // Los de Tucus no tienen página en el sitio (ver la página).
  if (cupon.tucusPorCanje !== null) return { title: "Beneficio", robots: { index: false, follow: false } };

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

/**
 * Lo que ve quien ya ingresó, debajo de un cupón que está a la vista: el botón
 * para pedirlo, el enlace a su código si ya tiene uno, o por qué no puede.
 *
 * El botón es un formulario con la Server Action `obtenerCupon`: anda sin
 * JavaScript, y la acción vuelve a decidir todo por su cuenta. Lo que se
 * muestra acá sale de la misma regla (`puedeEmitir`), así que la pantalla y
 * el servidor no se contradicen; si igual cambiara algo entre que se dibujó y
 * que se tocó, la acción devuelve a esta página, que lo explica.
 */
function SeccionDePedido({
  cuponId,
  limitePorUsuario,
  emision,
  aviso,
}: {
  cuponId: string;
  limitePorUsuario: number;
  emision: ReturnType<typeof veredictoDeEmision> | null;
  aviso: string | undefined;
}) {
  // No se pudo leer el cupón para decidir (se borró recién): no se ofrece nada.
  if (!emision) return null;

  if (!emision.ok) {
    const motivo = textoDeNoEmitir(emision, limitePorUsuario);
    return (
      <Alerta tipo="info" titulo={motivo.titulo} className="rounded-2xl">
        {motivo.texto}
        {emision.motivo === "limite-alcanzado" && (
          <>
            {" "}
            <Link href="/mis-cupones" className="font-semibold underline">
              Ver mis cupones
            </Link>
          </>
        )}
      </Alerta>
    );
  }

  return (
    <div className="space-y-4">
      {aviso && (
        <Alerta tipo="advertencia" className="rounded-2xl">
          {aviso}
        </Alerta>
      )}

      {emision.reutilizar ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link
            href={`/mis-cupones/${emision.reutilizar.id}`}
            className={`${BOTON_PEDIR} bg-municipal-500 text-white hover:bg-municipal-600`}
          >
            Ver mi código
          </Link>
          <p className="text-sm text-slate-500">
            Ya tenés un código vigente para este cupón.
          </p>
        </div>
      ) : (
        <form
          action={obtenerCupon.bind(null, cuponId)}
          className="flex flex-wrap items-center gap-x-6 gap-y-3"
        >
          <BotonEnvio textoEnviando="Generando tu código…" className={BOTON_PEDIR}>
            Quiero este cupón
          </BotonEnvio>
          <p className="max-w-xs text-sm text-slate-500">
            Te damos un código que vale 10 minutos. Pedilo cuando estés en el
            local.
          </p>
        </form>
      )}
    </div>
  );
}

export default async function DetalleDelCupon({ params, searchParams }: Props) {
  const [{ id }, parametros] = await Promise.all([params, searchParams]);

  const [cupon, sesion] = await Promise.all([
    obtenerCuponPublico(id),
    obtenerSesion(),
  ]);
  if (!cupon) notFound();
  // Un cupón con precio en Tucus es sólo para los clientes del local: vive en
  // la billetera, que pide la sesión y se fija que la persona tenga Tucus de
  // ese local (si no, responde 404 como acá).
  if (cupon.tucusPorCanje !== null) redirect(`/mis-tucus/beneficios/${cupon.id}`);

  const ahora = new Date();
  const estado = estadoPublicoDelCupon(cupon, ahora);
  // La consulta ya dejó afuera borradores y finalizados; esto es por si la
  // regla y la consulta alguna vez dejan de coincidir. Ante la duda, 404.
  if (estado === "no-publicado") notFound();

  // Si esta persona puede pedirlo, con la misma regla que después aplica la
  // acción. Acá decide qué se muestra; allá, qué se hace.
  const emision =
    sesion && estado === "vigente"
      ? await datosParaEmitir(sesion.id, cupon.id).then((datos) =>
          datos ? veredictoDeEmision(datos, sesion, ahora) : null,
        )
      : null;
  const avisoDeEmision = Object.hasOwn(
    AVISOS_DE_EMISION,
    primero(parametros.aviso) ?? "",
  )
    ? AVISOS_DE_EMISION[primero(parametros.aviso) ?? ""]
    : undefined;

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
                <SeccionDePedido
                  cuponId={cupon.id}
                  limitePorUsuario={cupon.limitePorUsuario}
                  emision={emision}
                  aviso={avisoDeEmision}
                />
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
