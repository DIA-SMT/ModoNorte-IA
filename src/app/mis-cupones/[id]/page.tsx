import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { obtenerCupon } from "@/actions/canjes";
import { AlTope } from "@/components/canje/al-tope";
import { CodigoQr } from "@/components/canje/codigo-qr";
import { Resultado } from "@/components/canje/resultado";
import { SeguimientoDelCanje } from "@/components/canje/seguimiento";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
import {
  estadoEfectivoDelCanje,
  formatearCodigoCorto,
  momentoDeAnulacion,
  textoDeNoEmitir,
} from "@/lib/canjes";
import {
  datosParaEmitir,
  obtenerCanjeDelUsuario,
  veredictoDeEmision,
  type CanjeDelVecino,
} from "@/lib/canjes-datos";
import { ubicacionDeLocal } from "@/lib/etiquetas";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { origenPublico } from "@/lib/origen";
import { requerirSesion, type SesionApp } from "@/lib/session";

/*
  Esta página muestra un código que vale un beneficio. No se indexa, no se
  guarda en ninguna caché —es dinámica, y Next la sirve con `no-store`— y no
  manda su dirección a nadie: `referrer: "no-referrer"` es por si algún día se
  le agrega un enlace hacia afuera.
*/
export const metadata: Metadata = {
  title: "Tu código",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

/**
 * La URL que va adentro del QR: la pantalla de confirmación del comercio, con
 * el código largo.
 *
 * El comerciante la abre con la cámara de su celular, en el navegador donde ya
 * tiene su sesión. Quien la abra sin ser de ese local no consigue nada: la
 * página responde «no encontramos ese código».
 */
async function urlDeConfirmacion(codigo: string): Promise<string | null> {
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, await headers());
  return origen ? `${origen}/negocios/panel/canjear?c=${codigo}` : null;
}

/** El botón de pedir otro código, o por qué no se puede. */
async function OtroCodigo({
  sesion,
  canje,
}: {
  sesion: SesionApp;
  canje: CanjeDelVecino;
}) {
  const ahora = new Date();
  const datos = await datosParaEmitir(sesion.id, canje.cupon.id);
  const veredicto = datos ? veredictoDeEmision(datos, sesion, ahora) : null;

  if (!veredicto) return null;

  if (!veredicto.ok) {
    const motivo = textoDeNoEmitir(veredicto, canje.cupon.limitePorUsuario);
    return (
      <p className="mt-5 text-sm leading-relaxed text-slate-600">
        <strong className="font-semibold text-tinta-900">{motivo.titulo}.</strong>{" "}
        {motivo.texto}
      </p>
    );
  }

  // Ya hay otro código vivo para este cupón (se pidió desde otra pestaña).
  if (veredicto.reutilizar) {
    return (
      <Link
        href={`/mis-cupones/${veredicto.reutilizar.id}`}
        className="mt-5 flex h-14 w-full items-center justify-center rounded-2xl bg-municipal-500 text-lg font-semibold text-white transition-colors hover:bg-municipal-600"
      >
        Ver mi código vigente
      </Link>
    );
  }

  return (
    <form action={obtenerCupon.bind(null, canje.cupon.id)} className="mt-5">
      <BotonEnvio
        ancho
        textoEnviando="Generando…"
        className="h-14 rounded-2xl text-lg font-semibold"
      >
        Generar otro
      </BotonEnvio>
    </form>
  );
}

export default async function MiCodigo({ params }: Props) {
  const sesion = await requerirSesion();
  const { id } = await params;

  // Sólo el dueño del canje. El de otra persona responde 404, igual que uno
  // que no existe: probar ids no sirve para saber cuáles hay.
  const canje = await obtenerCanjeDelUsuario(sesion.id, id);
  if (!canje) notFound();

  const ahora = new Date();
  const estado = estadoEfectivoDelCanje(canje, ahora);
  const { cupon } = canje;
  const { comercio } = cupon;
  const corto = formatearCodigoCorto(canje.codigoCorto);

  return (
    <CascaronPlataforma
      seccion="beneficios"
      sesion={<SesionEnBarra sesion={sesion} volverA={`/mis-cupones/${canje.id}`} />}
    >
      <AlTope clave={`${canje.id}:${estado}`} />
      <div className="mx-auto max-w-md px-4 pt-3 pb-24 sm:pt-10">
        <article className="rounded-3xl border border-tinta-900/10 bg-white px-4 py-4 text-center shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] sm:px-8 sm:py-8">
          <p className="volanta truncate text-municipal-600">{comercio.nombre}</p>
          <h1 className="titulo mt-1.5 line-clamp-2 text-2xl text-tinta-900 sm:text-3xl">
            {cupon.titulo}
          </h1>

          {estado === "EMITIDO" && (
            <CodigoVigente
              canje={canje}
              corto={corto}
              url={await urlDeConfirmacion(canje.codigo)}
              restanteMs={canje.expiraEn.getTime() - ahora.getTime()}
            />
          )}

          {estado === "CANJEADO" && (
            <Resultado tono="exito" titulo="¡Canjeado!" className="mt-4">
              <p>El local confirmó tu cupón.</p>
              {canje.canjeadoEn && (
                <p className="text-sm text-slate-600">
                  {fechaYHora(canje.canjeadoEn, ahora)}
                </p>
              )}
            </Resultado>
          )}

          {estado === "VENCIDO" && (
            <>
              <Resultado tono="espera" titulo="Este código venció" className="mt-4">
                <p>
                  Duran 10 minutos y éste no llegó a usarse. No perdiste nada:
                  podés pedir otro.
                </p>
              </Resultado>
              <OtroCodigo sesion={sesion} canje={canje} />
            </>
          )}

          {estado === "ANULADO" && (
            <>
              <Resultado tono="error" titulo="Canje anulado" className="mt-4">
                <p>El local anuló este canje, así que no cuenta como usado.</p>
                <p className="text-sm text-slate-600">
                  {fechaYHora(momentoDeAnulacion(canje), ahora)}
                </p>
              </Resultado>
              <OtroCodigo sesion={sesion} canje={canje} />
            </>
          )}
        </article>

        <p className="mt-4 text-center text-sm text-slate-500">
          {ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm font-medium">
          <Link
            href="/mis-cupones"
            className="inline-flex items-center gap-2 text-slate-600 transition-colors duration-300 hover:text-tinta-900"
          >
            <IconoFlechaIzquierda className="size-4" />
            Mis cupones
          </Link>
          <Link
            href={`/locales/${comercio.slug}`}
            className="text-municipal-600 transition-colors duration-300 hover:text-municipal-700"
          >
            Ver el local
          </Link>
        </div>
      </div>
    </CascaronPlataforma>
  );
}

/**
 * El código sin usar: el QR, el código corto y cuánto le queda.
 *
 * Es lo que se muestra en el mostrador, con el celular en una mano: todo entra
 * en una pantalla chica sin deslizar, el QR ocupa casi todo el ancho y el
 * código corto se lee a un metro.
 */
function CodigoVigente({
  canje,
  corto,
  url,
  restanteMs,
}: {
  canje: CanjeDelVecino;
  corto: string;
  url: string | null;
  restanteMs: number;
}) {
  return (
    <>
      {/* La instrucción va arriba del QR y no al pie: en una pantalla de 667
          de alto es lo primero que se corta si queda última. */}
      <p className="mt-1.5 text-sm font-semibold text-tinta-900">
        Mostrale este código al comercio
      </p>

      {url ? (
        <div className="mx-auto mt-2.5 w-full max-w-[14rem] overflow-hidden rounded-2xl ring-1 ring-tinta-900/15">
          <CodigoQr contenido={url} className="h-auto w-full" />
        </div>
      ) : (
        // Sin dirección pública no se puede armar el enlace del QR. El código
        // corto sirve igual.
        <p className="mt-4 rounded-2xl bg-acento-50 px-4 py-3 text-sm text-acento-900">
          No pudimos dibujar el QR. Dictale al comercio el código de abajo.
        </p>
      )}

      <p className="mt-2.5 text-xs text-slate-500">O dictale este código</p>
      <p
        className="mt-0.5 font-mono text-4xl font-bold tracking-[0.18em] text-tinta-950 select-all"
        // Un lector de pantalla lo deletrea en vez de intentar leerlo como
        // una palabra.
        aria-label={`Código: ${canje.codigoCorto.split("").join(" ")}`}
      >
        {corto}
      </p>

      <div className="mt-2">
        <SeguimientoDelCanje
          key={canje.id}
          canjeId={canje.id}
          restanteMs={restanteMs}
        />
        <p className="mt-0.5 text-xs text-slate-500">
          Vale hasta las {horaDelDia(canje.expiraEn)} h
        </p>
      </div>

      <noscript>
        <p className="mt-1 text-xs text-slate-500">
          Cuando el comercio lo confirme, recargá esta página para verlo.
        </p>
      </noscript>
    </>
  );
}
