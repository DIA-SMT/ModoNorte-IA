import { randomUUID } from "node:crypto";

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { anularCarga, cargarVisitaEnCaja } from "@/actions/tucus";
import { AlTope } from "@/components/canje/al-tope";
import { Resultado } from "@/components/canje/resultado";
import { CargaDeCompra } from "@/components/tucus/carga-de-compra";
import { RefrescoAutomatico } from "@/components/tucus/refresco-automatico";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { IconoQr } from "@/components/ui/iconos";
import { horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { contextoDelPanel } from "@/lib/panel";
import {
  formatearPesos,
  formatearTucus,
  textoDeNoCargar,
  textoDeRegla,
  textoDeVisita,
  type MotivoDeNoCargar,
} from "@/lib/tucus";
import {
  cargasRecientesDelComercio,
  clienteParaCargar,
  clientesEnCaja,
  comprobanteDelLocal,
  reglaVigente,
  resumenDelDia,
} from "@/lib/tucus-datos";

export const metadata: Metadata = {
  title: "Caja",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const RUTA = "/negocios/panel/caja";
const RUTA_TUCUS_DEL_LOCAL = "/negocios/panel/tucus";

type Parametros = Record<string, string | string[] | undefined>;

const MOTIVOS_DE_NO_CARGAR: ReadonlySet<string> = new Set<MotivoDeNoCargar>([
  "comercio-no-aprobado",
  "cargas-bloqueadas",
  "no-esta-en-caja",
  "propio",
  "es-admin",
  "en-revision",
  "no-corresponde",
  "visitas-apagadas",
  "ya-sumada",
]);

/** Lo que las acciones dejan en la URL, dicho para quien está en la caja. */
const AVISOS: Record<string, { tipo: "exito" | "advertencia"; texto: string }> = {
  ritmo: {
    tipo: "advertencia",
    texto: "Hiciste muchas operaciones seguidas. Esperá unos minutos y volvé a probar.",
  },
  error: {
    tipo: "advertencia",
    texto: "No pudimos completar la operación. Probá de nuevo en un momento.",
  },
  invalido: { tipo: "advertencia", texto: "No entendimos el importe. Escribilo de nuevo." },
  cero: { tipo: "advertencia", texto: "El importe tiene que ser mayor que cero." },
  excesivo: {
    tipo: "advertencia",
    texto: "Ese importe es demasiado alto para una sola compra. Revisalo.",
  },
  "no-alcanza": {
    tipo: "advertencia",
    texto: "Con ese importe no llega a un Tucu, así que no hay nada que cargar.",
  },
  "ticket-invalido": {
    tipo: "advertencia",
    texto: "El número de ticket sólo puede tener letras, números y guiones.",
  },
  "ticket-repetido": {
    tipo: "advertencia",
    texto: "Ese número de ticket ya se cargó en este local. No se cargó de nuevo.",
  },
  "regla-cambio": {
    tipo: "advertencia",
    texto: "La regla del local cambió mientras cargabas. Revisá los Tucus y confirmá de nuevo.",
  },
  "clave-usada": {
    tipo: "advertencia",
    texto: "Esa operación ya se había enviado con otros datos. Empezá la carga de nuevo.",
  },
  "no-encontrado": { tipo: "advertencia", texto: "No encontramos a esa persona." },
  anulada: { tipo: "exito", texto: "Carga anulada. Le descontamos los Tucus al cliente." },
  "ya-anulada": { tipo: "advertencia", texto: "Esa carga ya estaba anulada." },
  "fuera-de-plazo": {
    tipo: "advertencia",
    texto: "Pasaron más de 24 horas: esa carga ya no se puede anular.",
  },
  "no-encontrada": { tipo: "advertencia", texto: "No encontramos esa carga." },
  "ya-usados": {
    tipo: "advertencia",
    texto: "El cliente ya usó esos Tucus en tu local, así que la carga no se puede anular.",
  },
};

const ENLACE_GRANDE =
  "flex h-16 w-full items-center justify-center rounded-2xl bg-municipal-500 text-xl font-semibold text-white transition-colors hover:bg-municipal-600 active:bg-municipal-700";

function Tarjeta({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-3xl border border-tinta-900/10 bg-white p-4 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] sm:p-7 ${className ?? ""}`}
    >
      {children}
    </section>
  );
}

function hace(desde: Date, ahora: Date): string {
  const minutos = Math.floor((ahora.getTime() - desde.getTime()) / 60_000);
  if (minutos < 1) return "recién";
  return `hace ${minutos} min`;
}

/** Las cargas del local en las últimas 24 horas, para poder anularlas. */
async function Recientes({ comercioId, ahora }: { comercioId: string; ahora: Date }) {
  const cargas = await cargasRecientesDelComercio(comercioId, ahora);
  if (cargas.length === 0) return null;

  return (
    <section aria-labelledby="recientes" className="mt-8">
      <h2 id="recientes" className="volanta text-slate-500">
        Últimas 24 horas
      </h2>
      <ul className="mt-3 divide-y divide-tinta-900/10 rounded-2xl border border-tinta-900/10 bg-white">
        {cargas.map((carga) => (
          <li key={carga.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-tinta-900">{carga.nombre}</p>
              <p className="text-sm text-slate-500">
                {horaDelDia(carga.creadoEn)} h ·{" "}
                {carga.tipo === "compra" && carga.importeCentavos !== null
                  ? `Compra de ${formatearPesos(carga.importeCentavos)}`
                  : "Visita"}
                {carga.numeroDeTicket && ` · Ticket ${carga.numeroDeTicket}`} ·{" "}
                {carga.anuladaEn ? (
                  <span className="text-slate-400 line-through">+{carga.tucus}</span>
                ) : (
                  <span className="font-semibold text-emerald-700">+{carga.tucus}</span>
                )}
              </p>
            </div>
            {carga.anulable && (
              <BotonConfirmar
                accion={anularCarga}
                campos={{ id: carga.id, tipo: carga.tipo }}
                confirmacion={`¿Anular esta carga de ${carga.nombre}? Se le descuentan ${formatearTucus(carga.tucus)}.`}
                variante="fantasma"
              >
                Anular
              </BotonConfirmar>
            )}
            {carga.anuladaEn && <span className="text-sm text-slate-400">Anulada</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * La caja: a quién cargarle Tucus y cuántos.
 *
 * El cliente escanea el QR fijo del local con su celular y aparece en la
 * lista «En caja» durante 15 minutos. El vendedor lo elige, escribe el importe
 * de la compra —los Tucus salen de la regla del local—, revisa y confirma. La
 * visita del día va en la misma carga; si no compró, se carga sola.
 *
 * Tres pantallas en la misma dirección: la lista (sin parámetros), la carga
 * (`?cliente=`) y el comprobante (`?listo=`).
 */
export default async function Caja({ searchParams }: { searchParams: Promise<Parametros> }) {
  const [{ sesion, comercio }, parametros] = await Promise.all([
    contextoDelPanel(),
    searchParams,
  ]);
  const ahora = new Date();

  if (comercio.estado !== "APROBADO") {
    const { titulo, texto } = textoDeNoCargar("comercio-no-aprobado");
    return (
      <Alerta tipo="advertencia" titulo={titulo} className="rounded-2xl">
        {texto}
      </Alerta>
    );
  }

  if (comercio.visitasBloqueadas) {
    const { titulo, texto } = textoDeNoCargar("cargas-bloqueadas");
    return (
      <>
        <Alerta tipo="advertencia" titulo={titulo} className="rounded-2xl">
          {texto}
        </Alerta>
        <Recientes comercioId={comercio.id} ahora={ahora} />
      </>
    );
  }

  const claveDeAviso = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, claveDeAviso) ? AVISOS[claveDeAviso] : undefined;
  const listo = primero(parametros.listo);
  const cliente = primero(parametros.cliente);

  // ----------------------------------------------------- El comprobante
  if (listo !== undefined) {
    const comprobante = await comprobanteDelLocal(listo, comercio.id);
    if (comprobante) {
      return (
        <>
          <AlTope clave={`listo:${listo}`} />
          <h1 className="sr-only">Compra cargada</h1>
          <Resultado
            tono="exito"
            titulo={`+${formatearTucus(comprobante.tucus + (comprobante.visita?.tucus ?? 0))} para ${comprobante.nombre}`}
          >
            <dl className="mt-2 space-y-1 text-sm text-slate-700">
              {comprobante.importeCentavos !== null && (
                <div>
                  <dt className="inline">Compra: </dt>
                  <dd className="inline font-semibold">
                    {formatearPesos(comprobante.importeCentavos)} · +{formatearTucus(comprobante.tucus)}
                  </dd>
                </div>
              )}
              {comprobante.visita && (
                <div>
                  <dt className="inline">Visita de hoy: </dt>
                  <dd className="inline font-semibold">+{formatearTucus(comprobante.visita.tucus)}</dd>
                </div>
              )}
              {comprobante.numeroDeTicket && (
                <div>
                  <dt className="inline">Ticket: </dt>
                  <dd className="inline font-mono">{comprobante.numeroDeTicket}</dd>
                </div>
              )}
              <div>
                <dt className="inline">Ahora tiene en tu local: </dt>
                <dd className="inline font-semibold">{formatearTucus(comprobante.saldoNuevo)}</dd>
              </div>
              <div>
                <dt className="inline">Hora: </dt>
                <dd className="inline">{horaDelDia(comprobante.creadoEn)} h</dd>
              </div>
            </dl>
            <p className="mt-2 text-sm text-slate-600">
              Al cliente le aparece en su celular en este momento.
            </p>
          </Resultado>
          <Link href={RUTA} className={`${ENLACE_GRANDE} mt-4`}>
            Nueva venta
          </Link>
          <p className="mt-4 text-center text-sm leading-relaxed text-slate-600">
            ¿Te equivocaste? Podés anular la compra o la visita abajo durante 24 horas.
          </p>
          <Recientes comercioId={comercio.id} ahora={ahora} />
        </>
      );
    }
  }

  // ---------------------------------------------------- La visita cargada
  if (claveDeAviso === "visita") {
    const nombre = (primero(parametros.nombre) ?? "").slice(0, 40);
    const tucus = Number(primero(parametros.tucus));
    return (
      <>
        <AlTope clave="visita" />
        <h1 className="sr-only">Visita cargada</h1>
        <Resultado tono="exito" titulo="¡Visita cargada!">
          <p className="font-semibold text-tinta-900">
            {Number.isSafeInteger(tucus) && tucus > 0 ? `+${formatearTucus(tucus)}` : "Listo"}
            {nombre && ` para ${nombre}`}
          </p>
        </Resultado>
        <Link href={RUTA} className={`${ENLACE_GRANDE} mt-4`}>
          Volver a la caja
        </Link>
        <Recientes comercioId={comercio.id} ahora={ahora} />
      </>
    );
  }

  // ---------------------------------------------------- Cargarle a alguien
  if (cliente !== undefined) {
    const datos = await clienteParaCargar({
      comercio,
      vendedorId: sesion.id,
      usuarioId: cliente,
      ahora,
    });

    if (!datos) {
      return (
        <>
          <Resultado tono="error" titulo="No encontramos a esa persona">
            <p className="text-sm">Volvé a la caja y elegila de la lista.</p>
          </Resultado>
          <Link href={RUTA} className={`${ENLACE_GRANDE} mt-4`}>
            Volver a la caja
          </Link>
        </>
      );
    }

    // Lo que no deja cargar nada: se dice y se vuelve.
    if (!datos.compra.ok && !datos.visita.ok && datos.compra.motivo !== "no-esta-en-caja") {
      const { titulo, texto } = textoDeNoCargar(datos.compra.motivo);
      return (
        <>
          <AlTope clave={`no:${datos.compra.motivo}`} />
          <Resultado tono="error" titulo={titulo}>
            <p className="text-sm">{texto}</p>
          </Resultado>
          <Link href={RUTA} className={`${ENLACE_GRANDE} mt-4`}>
            Volver a la caja
          </Link>
        </>
      );
    }

    const importe = Number(primero(parametros.importe));
    const pesosIniciales =
      Number.isSafeInteger(importe) && importe > 0 ? String(Math.floor(importe / 100)) : "";
    const motivoDeAviso = MOTIVOS_DE_NO_CARGAR.has(claveDeAviso)
      ? textoDeNoCargar(claveDeAviso as MotivoDeNoCargar)
      : null;

    return (
      <>
        <AlTope clave={`cliente:${cliente}:${claveDeAviso}`} />
        <p className="mb-2">
          <Link href={RUTA} className="text-sm font-medium text-slate-600 hover:text-tinta-900">
            ← Volver a la caja
          </Link>
        </p>
        {aviso && (
          <Alerta tipo={aviso.tipo} className="mb-3 rounded-2xl">
            {aviso.texto}
          </Alerta>
        )}
        {motivoDeAviso && (
          <Alerta tipo="advertencia" titulo={motivoDeAviso.titulo} className="mb-3 rounded-2xl">
            {motivoDeAviso.texto}
          </Alerta>
        )}

        <Tarjeta>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="titulo truncate text-3xl text-tinta-900">{datos.nombre}</h1>
              <p className="mt-1 text-sm text-slate-600">
                Tiene {formatearTucus(datos.saldo)} en tu local
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-700/20">
              {textoDeRegla(datos.regla)}
            </span>
          </div>

          {datos.compra.ok ? (
            <CargaDeCompra
              cliente={{ usuarioId: datos.usuarioId, nombre: datos.nombre }}
              centavosPorTucu={datos.regla.centavosPorTucu}
              clave={randomUUID()}
              pesosIniciales={pesosIniciales}
              visita={datos.visita.ok ? { tucus: datos.regla.tucusPorVisita } : null}
              sinVisita={
                !datos.visita.ok && datos.visita.motivo === "ya-sumada"
                  ? "Ya sumó la visita de hoy: esta vez va sólo la compra."
                  : null
              }
              visitaInicial={primero(parametros.visita) !== "0"}
            />
          ) : (
            <Alerta
              tipo="advertencia"
              titulo={textoDeNoCargar(datos.compra.motivo).titulo}
              className="rounded-2xl"
            >
              {textoDeNoCargar(datos.compra.motivo).texto}
            </Alerta>
          )}
        </Tarjeta>

        {datos.visita.ok && (
          <Tarjeta className="mt-4">
            <form action={cargarVisitaEnCaja} className="space-y-3">
              <input type="hidden" name="cliente" value={datos.usuarioId} />
              <div>
                <h2 className="font-semibold text-tinta-900">¿No compró nada?</h2>
                <p className="text-sm text-slate-600">Cargale sólo la visita de hoy.</p>
              </div>
              <BotonEnvio
                variante="secundario"
                ancho
                textoEnviando="Cargando…"
                className="h-12 rounded-2xl font-semibold"
              >
                Visita · +{formatearTucus(datos.regla.tucusPorVisita)}
              </BotonEnvio>
            </form>
          </Tarjeta>
        )}
      </>
    );
  }

  // ---------------------------------------------------------- La lista
  const [enCaja, resumen, regla] = await Promise.all([
    clientesEnCaja(comercio.id, ahora),
    resumenDelDia(comercio.id, ahora),
    reglaVigente(comercio.id),
  ]);

  return (
    <>
      <RefrescoAutomatico />
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="titulo text-3xl text-tinta-900">Caja</h1>
          <p className="text-sm text-slate-600">
            {textoDeRegla(regla)} · {textoDeVisita(regla)}
          </p>
        </div>
        <Link
          href={RUTA_TUCUS_DEL_LOCAL}
          className="shrink-0 text-sm font-medium text-municipal-700 hover:text-municipal-800"
        >
          Regla y QR
        </Link>
      </div>

      {aviso && (
        <Alerta tipo={aviso.tipo} className="mb-4 rounded-2xl">
          {aviso.texto}
        </Alerta>
      )}

      <Tarjeta>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-tinta-900">En caja ahora</h2>
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-emerald-500" />
            Se actualiza sola
          </span>
        </div>

        {enCaja.length === 0 ? (
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-papel-50 p-4 text-sm leading-relaxed text-slate-600">
            <IconoQr className="mt-0.5 size-6 shrink-0 text-municipal-600" />
            <p>
              Nadie está esperando. Pedile al cliente que escanee el QR de la
              caja con la cámara del celular: aparece acá en unos segundos.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {enCaja.map((persona) => (
              <li key={persona.usuarioId}>
                <Link
                  href={`${RUTA}?cliente=${persona.usuarioId}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-tinta-900/10 bg-papel-50 px-4 py-3 transition-colors hover:border-municipal-500 hover:bg-white"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-semibold text-tinta-900">
                      {persona.nombre}
                    </span>
                    <span className="block text-sm text-slate-500">
                      Escaneó {hace(persona.llegadaEn, ahora)} · tiene {formatearTucus(persona.saldo)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-municipal-700">Cargar →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-tinta-900/10 ring-1 ring-tinta-900/10">
        {[
          ["Compras hoy", resumen.compras],
          ["Visitas hoy", resumen.visitas],
          ["Tucus cargados", resumen.tucus],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="bg-white px-3 py-2.5 text-center">
            <dt className="text-xs text-slate-500">{rotulo}</dt>
            <dd className="text-xl font-bold tabular-nums text-tinta-900">
              {Number(valor).toLocaleString("es-AR")}
            </dd>
          </div>
        ))}
      </dl>

      <Recientes comercioId={comercio.id} ahora={ahora} />
    </>
  );
}
