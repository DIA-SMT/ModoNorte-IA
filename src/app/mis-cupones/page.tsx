import type { Metadata } from "next";
import Link from "next/link";

import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoEtiqueta } from "@/components/ui/iconos";
import {
  estadoEfectivoDelCanje,
  formatearCodigoCorto,
  momentoDeAnulacion,
} from "@/lib/canjes";
import {
  listarCanjesDelUsuario,
  MAXIMO_DE_CANJES_EN_LISTA,
  type CanjeEnLista,
} from "@/lib/canjes-datos";
import { ESTADOS_CANJE, TONO_ESTADO_CANJE } from "@/lib/etiquetas";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { requerirSesion } from "@/lib/session";
import type { EstadoCanje } from "@prisma/client";

export const metadata: Metadata = {
  title: "Mis cupones",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Depende de quién mira y de la hora.
export const dynamic = "force-dynamic";

type Parametros = Record<string, string | string[] | undefined>;

type Fila = { canje: CanjeEnLista; estado: EstadoCanje };

/** Qué fecha cuenta de un canje, según en qué quedó. */
function cuando({ canje, estado }: Fila, ahora: Date): string {
  switch (estado) {
    case "EMITIDO":
      return `Vale hasta las ${horaDelDia(canje.expiraEn)} h`;
    case "CANJEADO":
      return `Canjeado el ${fechaYHora(canje.canjeadoEn ?? canje.actualizadoEn, ahora)}`;
    case "ANULADO":
      return `Anulado el ${fechaYHora(momentoDeAnulacion(canje), ahora)}`;
    case "VENCIDO":
      return `Venció el ${fechaYHora(canje.expiraEn, ahora)}`;
  }
}

function Tarjeta({ fila, ahora }: { fila: Fila; ahora: Date }) {
  const { canje, estado } = fila;
  const vigente = estado === "EMITIDO";

  return (
    <li
      className={
        vigente
          ? "relative rounded-3xl border-2 border-municipal-500 bg-white p-5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-municipal-500"
          : "relative rounded-3xl border border-tinta-900/10 bg-white p-5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-municipal-500"
      }
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className={`titulo grid size-14 shrink-0 -rotate-6 place-items-center rounded-full px-1 text-center text-sm leading-none break-words text-tinta-950 ${
            vigente || estado === "CANJEADO" ? "bg-acento-400" : "bg-slate-200"
          }`}
        >
          {canje.cupon.sello}
        </span>

        <div className="min-w-0 flex-1">
          <Badge tono={TONO_ESTADO_CANJE[estado]} conPunto>
            {ESTADOS_CANJE[estado]}
          </Badge>
          <h3 className="titulo mt-2 text-xl break-words text-tinta-900">
            {/* El enlace es el título y su `::after` cubre la tarjeta. */}
            <Link
              href={`/mis-cupones/${canje.id}`}
              className="outline-none after:absolute after:inset-0 after:rounded-3xl"
            >
              {canje.cupon.titulo}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            {canje.cupon.comercio.nombre}
          </p>
          <p className="mt-2 text-sm text-slate-500">{cuando(fila, ahora)}</p>
          {vigente && (
            <p className="mt-3 text-sm font-semibold text-municipal-700">
              Código{" "}
              <span className="font-mono tracking-wider">
                {formatearCodigoCorto(canje.codigoCorto)}
              </span>{" "}
              · Ver el QR →
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

function Grupo({
  id,
  titulo,
  bajada,
  filas,
  ahora,
}: {
  id: string;
  titulo: string;
  bajada?: string;
  filas: Fila[];
  ahora: Date;
}) {
  if (filas.length === 0) return null;

  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="volanta text-slate-500">
        {titulo}
      </h2>
      {bajada && <p className="mt-2 text-sm text-slate-600">{bajada}</p>}
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {filas.map((fila) => (
          <Tarjeta key={fila.canje.id} fila={fila} ahora={ahora} />
        ))}
      </ul>
    </section>
  );
}

export default async function MisCupones({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [sesion, parametros] = await Promise.all([
    requerirSesion(),
    searchParams,
  ]);

  const canjes = await listarCanjesDelUsuario(sesion.id);
  const ahora = new Date();

  // El estado que cuenta es el efectivo: un código que la base todavía dice
  // EMITIDO pero ya pasó su hora va con los vencidos.
  const filas: Fila[] = canjes.map((canje) => ({
    canje,
    estado: estadoEfectivoDelCanje(canje, ahora),
  }));
  const paraUsar = filas.filter((fila) => fila.estado === "EMITIDO");
  const usados = filas.filter((fila) => fila.estado === "CANJEADO");
  const caidos = filas.filter(
    (fila) => fila.estado === "VENCIDO" || fila.estado === "ANULADO",
  );

  return (
    <CascaronPlataforma
      seccion="beneficios"
      sesion={<SesionEnBarra sesion={sesion} volverA="/mis-cupones" />}
    >
      <div className="mx-auto max-w-4xl px-5 pt-8 pb-28 sm:px-8 sm:pt-12">
        <p className="volanta text-municipal-600">MODO NORTE+</p>
        <h1 className="titulo mt-4 text-4xl text-tinta-900 sm:text-5xl">
          Mis cupones
        </h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-slate-600">
          Los códigos que pediste. Cada uno vale 10 minutos y se usa una sola
          vez: mostralo en el local y el comercio lo confirma.
        </p>

        {primero(parametros.aviso) === "no-disponible" && (
          <Alerta tipo="advertencia" className="mt-6 rounded-2xl">
            Ese beneficio ya no está disponible: el local lo dio de baja.
          </Alerta>
        )}

        {filas.length === 0 ? (
          <EstadoVacio
            className="mt-10 rounded-3xl"
            icono={IconoEtiqueta}
            titulo="Todavía no pediste ningún cupón"
            descripcion="Elegí un beneficio, tocá «Quiero este cupón» y mostrá el código en el local."
            accion={<BotonLink href="/beneficios">Ver los beneficios</BotonLink>}
          />
        ) : (
          <div className="mt-10 space-y-12">
            <Grupo
              id="para-usar"
              titulo="Para usar ahora"
              bajada="Mostrale el código al comercio antes de que venza."
              filas={paraUsar}
              ahora={ahora}
            />
            <Grupo id="usados" titulo="Usados" filas={usados} ahora={ahora} />
            <Grupo
              id="caidos"
              titulo="Vencidos y anulados"
              bajada="No cuentan como usados. Si el beneficio sigue vigente, podés pedirlo de nuevo."
              filas={caidos}
              ahora={ahora}
            />

            {canjes.length >= MAXIMO_DE_CANJES_EN_LISTA && (
              <p className="text-sm text-slate-500">
                Se muestran los últimos {MAXIMO_DE_CANJES_EN_LISTA}.
              </p>
            )}

            <BotonLink href="/beneficios" variante="contorno">
              Ver más beneficios
            </BotonLink>
          </div>
        )}
      </div>
    </CascaronPlataforma>
  );
}
