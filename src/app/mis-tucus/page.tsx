import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { renovarMiQr } from "@/actions/tucus";
import { CodigoQr } from "@/components/canje/codigo-qr";
import { CuentaRegresiva } from "@/components/canje/cuenta-regresiva";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { formatearCodigoCorto } from "@/lib/canjes";
import { destinoSegunRol } from "@/lib/destinos";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { origenPublico } from "@/lib/origen";
import { requerirSesion } from "@/lib/session";
import {
  conSigno,
  formatearTucus,
  textoDelMovimiento,
  TUCUS_DE_BIENVENIDA,
  TUCUS_POR_VISITA,
  VISITAS_POR_DIA,
} from "@/lib/tucus";
import {
  libretaDelUsuario,
  otorgarBienvenida,
  paseDelUsuario,
  MAXIMO_DE_MOVIMIENTOS_EN_LISTA,
  type PaseDelVecino,
} from "@/lib/tucus-datos";

export const metadata: Metadata = {
  title: "Mis Tucus",
  robots: { index: false, follow: false },
  // La página lleva el QR del vecino: su dirección no viaja a otro sitio.
  referrer: "no-referrer",
};

// Depende de quién mira y de la hora.
export const dynamic = "force-dynamic";

type Parametros = Record<string, string | string[] | undefined>;

const AVISOS: Record<string, { tipo: "exito" | "advertencia"; texto: string }> = {
  nuevo: { tipo: "exito", texto: "Listo: tenés un QR nuevo. El anterior ya no sirve." },
  ritmo: {
    tipo: "advertencia",
    texto: "Pediste muchos QR seguidos. Esperá unos minutos y volvé a probar.",
  },
  error: {
    tipo: "advertencia",
    texto: "No pudimos completar la operación. Probá de nuevo en un momento.",
  },
};

async function urlDelPase(codigo: string): Promise<string | null> {
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, await headers());
  return origen ? `${origen}/negocios/panel/visita?p=${codigo}` : null;
}

/** «Mi QR»: lo que el vecino muestra en cada local para sumar la visita. */
async function MiQr({ pase, ahora }: { pase: PaseDelVecino; ahora: Date }) {
  const url = await urlDelPase(pase.codigo);
  const corto = formatearCodigoCorto(pase.codigoCorto);

  return (
    <section
      aria-labelledby="mi-qr"
      className="rounded-3xl border border-tinta-900/10 bg-white px-4 py-5 text-center shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] sm:px-8 sm:py-7"
    >
      <h2 id="mi-qr" className="volanta text-municipal-600">
        Mi QR
      </h2>
      <p className="mt-1.5 text-sm font-semibold text-tinta-900">
        Mostralo en cada local que visites y sumá {formatearTucus(TUCUS_POR_VISITA)}
      </p>

      {url ? (
        <div className="mx-auto mt-3 w-full max-w-[14rem] overflow-hidden rounded-2xl ring-1 ring-tinta-900/15">
          <CodigoQr contenido={url} alt="Tu código QR de visitas" className="h-auto w-full" />
        </div>
      ) : (
        <p className="mt-4 rounded-2xl bg-acento-50 px-4 py-3 text-sm text-acento-900">
          No pudimos dibujar el QR. Dictale al comercio el código de abajo.
        </p>
      )}

      <p className="mt-2.5 text-xs text-slate-500">O dictale este código</p>
      <p
        className="mt-0.5 font-mono text-4xl font-bold tracking-[0.18em] text-tinta-950 select-all"
        aria-label={`Código: ${pase.codigoCorto.split("").join(" ")}`}
      >
        {corto}
      </p>

      <p className="mt-2 text-xs text-slate-500">
        {/* Al llegar a cero la página se vuelve a pedir y trae un QR nuevo. */}
        Se renueva en{" "}
        <CuentaRegresiva
          key={pase.codigo}
          restanteMs={pase.expiraEn.getTime() - ahora.getTime()}
        />{" "}
        · vale hasta las {horaDelDia(pase.expiraEn)} h
      </p>

      <form action={renovarMiQr} className="mt-4">
        <BotonEnvio variante="fantasma" tamanio="sm" textoEnviando="Generando…">
          Generar otro QR
        </BotonEnvio>
      </form>
    </section>
  );
}

export default async function MisTucus({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [sesion, parametros] = await Promise.all([requerirSesion(), searchParams]);

  // El personal municipal no junta Tucus.
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const ahora = new Date();
  // Las cuentas que nacieron antes de los Tucus, o por otro camino que el de
  // CiDiTuc, reciben la bienvenida la primera vez que llegan acá.
  const recienLlegado = await otorgarBienvenida(sesion, ahora);
  const [{ saldo, disponibles, congelada, movimientos }, pase] = await Promise.all([
    libretaDelUsuario(sesion.id, ahora),
    paseDelUsuario(sesion.id, ahora),
  ]);

  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  return (
    <CascaronPlataforma
      seccion="beneficios"
      sesion={<SesionEnBarra sesion={sesion} volverA="/mis-tucus" />}
    >
      <div className="mx-auto max-w-4xl px-5 pt-8 pb-28 sm:px-8 sm:pt-12">
        <p className="volanta text-municipal-600">MODO NORTE+</p>
        <h1 className="titulo mt-4 text-4xl text-tinta-900 sm:text-5xl">Mis Tucus</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-slate-600">
          La moneda del Mercado del Norte. Se juntan visitando los locales y
          pronto vas a poder usarlos para comprar cupones.
        </p>

        {recienLlegado && (
          <Alerta tipo="exito" titulo="¡Bienvenida, bienvenido!" className="mt-6 rounded-2xl">
            Te regalamos {formatearTucus(TUCUS_DE_BIENVENIDA)} para que empieces.
          </Alerta>
        )}
        {aviso && (
          <Alerta tipo={aviso.tipo} className="mt-6 rounded-2xl">
            {aviso.texto}
          </Alerta>
        )}

        {/* En el celular el QR va justo debajo del saldo: es lo que se muestra en
            el mostrador y no tiene que hacer falta deslizar. En pantallas anchas
            pasa a la columna de la derecha. */}
        <div className="mt-8 grid items-start gap-6 md:grid-cols-[1fr_minmax(0,22rem)]">
          <section
            aria-labelledby="saldo"
            className="rounded-3xl bg-tinta-900 px-6 py-7 text-white sm:px-8 md:col-start-1 md:row-start-1"
          >
            <h2 id="saldo" className="volanta text-acento-300">
              Tu saldo
            </h2>
            <p className="mt-2 flex items-baseline gap-3">
              <span className="titulo text-6xl tabular-nums sm:text-7xl">
                {new Intl.NumberFormat("es-AR").format(saldo)}
              </span>
              <span className="text-xl font-semibold text-acento-300">
                {saldo === 1 ? "Tucu" : "Tucus"}
              </span>
            </p>
            {/* Lo que todavía madura se dice aparte: así nadie se sorprende
                el día que pueda gastar y le alcance menos que el saldo. */}
            {saldo !== disponibles && (
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                {formatearTucus(Math.max(disponibles, 0))} para usar ya. Los de
                cada visita se pueden usar a las 48 horas.
              </p>
            )}
            {congelada && (
              <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-sm leading-relaxed text-white">
                Tus Tucus están en revisión de la Municipalidad. Mientras tanto
                no se suman visitas.
              </p>
            )}
          </section>

          <div className="md:col-start-2 md:row-span-2 md:row-start-1">
            <MiQr pase={pase} ahora={ahora} />
          </div>

          <section aria-labelledby="como" className="rounded-3xl border border-tinta-900/10 bg-white p-6 sm:p-7 md:col-start-1 md:row-start-2">
            <h2 id="como" className="volanta text-slate-500">
              Cómo se juntan
            </h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              <li>
                <strong className="font-semibold text-tinta-900">
                  +{TUCUS_POR_VISITA} por visita.
                </strong>{" "}
                Mostrá tu QR en el local y el comercio la suma. Una por local
                por día, en hasta {VISITAS_POR_DIA} locales distintos.
              </li>
              <li>
                <strong className="font-semibold text-tinta-900">
                  +{TUCUS_DE_BIENVENIDA} de bienvenida,
                </strong>{" "}
                una sola vez, al crear tu cuenta.
              </li>
              <li>
                Cada movimiento queda registrado y la Municipalidad lo puede
                auditar. Los Tucus de visitas que no fueron reales se revierten.
              </li>
              <li className="text-slate-500">
                Muy pronto: cambiá tus Tucus por cupones de los locales.
              </li>
            </ul>
          </section>
        </div>

        <section aria-labelledby="libreta" className="mt-12">
          <h2 id="libreta" className="volanta text-slate-500">
            Movimientos
          </h2>
          {movimientos.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">Todavía no hay movimientos.</p>
          ) : (
            <ul className="mt-4 divide-y divide-tinta-900/10 rounded-3xl border border-tinta-900/10 bg-white">
              {movimientos.map((movimiento) => (
                <li key={movimiento.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-tinta-900">
                      {textoDelMovimiento(movimiento.motivo, movimiento.local)}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {fechaYHora(movimiento.creadoEn, ahora)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-lg font-bold tabular-nums ${
                      movimiento.cantidad > 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {conSigno(movimiento.cantidad)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {movimientos.length >= MAXIMO_DE_MOVIMIENTOS_EN_LISTA && (
            <p className="mt-3 text-sm text-slate-500">
              Se muestran los últimos {MAXIMO_DE_MOVIMIENTOS_EN_LISTA}.
            </p>
          )}
        </section>
      </div>
    </CascaronPlataforma>
  );
}
