import { randomUUID } from "node:crypto";

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { anularCarga, cargarVisitaEnCaja } from "@/actions/tucus";
import { AlTope } from "@/components/canje/al-tope";
import {
  Aviso,
  Avatar,
  BOTON_PRINCIPAL,
  BOTON_SECUNDARIO,
  CONTENIDO,
  ResultadoEnMostrador,
} from "@/components/comerciante/mostrador";
import { FOTO_DEL_MERCADO, Portada } from "@/components/tucus/app/escena";
import { CargaDeCompra } from "@/components/tucus/carga-de-compra";
import { RefrescoAutomatico } from "@/components/tucus/refresco-automatico";
import {
  EncabezadoDePantalla,
  iniciales,
  Tarjeta,
  TituloDeBloque,
} from "@/components/tucus/billetera";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { nombreDePila } from "@/lib/canjes";
import { horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { urlPublica } from "@/lib/media";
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
const NUMERO = new Intl.NumberFormat("es-AR");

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
    <section aria-labelledby="recientes" className={CONTENIDO}>
      <TituloDeBloque>
        <span id="recientes">Últimas 24 horas</span>
      </TituloDeBloque>
      <Tarjeta className="py-1">
        <ul className="divide-y divide-[#145ACB]/10">
          {cargas.map((carga) => (
            <li key={carga.id} className="flex items-center gap-3 py-4">
              <span
                aria-hidden="true"
                className={
                  carga.anuladaEn
                    ? "grid size-12 shrink-0 place-items-center rounded-full bg-slate-100 text-lg font-bold text-slate-400"
                    : "grid size-12 shrink-0 place-items-center rounded-full bg-[#EAF7F3] text-lg font-bold text-[#087350]"
                }
              >
                {carga.tipo === "compra" ? "$" : "+"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-[#102641]">{carga.nombre}</p>
                <p className="text-sm leading-snug text-slate-500">
                  {carga.tipo === "compra" && carga.importeCentavos !== null
                    ? `Compra de ${formatearPesos(carga.importeCentavos)}`
                    : "Visita"}
                  {carga.numeroDeTicket && ` · Ticket ${carga.numeroDeTicket}`} · {horaDelDia(carga.creadoEn)} h
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p
                  className={
                    carga.anuladaEn
                      ? "font-bold text-slate-400 tabular-nums line-through"
                      : "font-bold text-[#087350] tabular-nums"
                  }
                >
                  +{NUMERO.format(carga.tucus)}
                </p>
                {carga.anulable && (
                  <BotonConfirmar
                    accion={anularCarga}
                    campos={{ id: carga.id, tipo: carga.tipo }}
                    confirmacion={`¿Anular esta carga de ${carga.nombre}? Se le descuentan ${formatearTucus(carga.tucus)}.`}
                    variante="fantasma"
                    className="-mr-3 px-3 text-xs text-slate-500"
                  >
                    Anular
                  </BotonConfirmar>
                )}
                {carga.anuladaEn && <p className="text-xs text-slate-400">Anulada</p>}
              </div>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </section>
  );
}

/** Volver a la caja, grande, al pie de los resultados. */
function VolverALaCaja({ texto = "Volver a la caja" }: { texto?: string }) {
  return (
    <Link href={RUTA} className={BOTON_PRINCIPAL}>
      {texto}
    </Link>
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
 * Tres pantallas en la misma dirección: el inicio con la lista (sin
 * parámetros), la carga (`?cliente=`) y el comprobante (`?listo=`). Tiene el
 * dibujo de la app de Tucus del vecino: la foto con lo cargado hoy,
 * las hojas de vidrio y la barra de abajo del mostrador.
 */
export default async function Caja({ searchParams }: { searchParams: Promise<Parametros> }) {
  const [{ sesion, comercio }, parametros] = await Promise.all([
    contextoDelPanel(),
    searchParams,
  ]);
  const ahora = new Date();

  if (comercio.estado !== "APROBADO" || comercio.visitasBloqueadas) {
    const { titulo, texto } = textoDeNoCargar(
      comercio.estado !== "APROBADO" ? "comercio-no-aprobado" : "cargas-bloqueadas",
    );
    return (
      <>
        <EncabezadoDePantalla titulo="Caja" volverA="/negocios/panel" />
        <div className="space-y-8">
          <div className={CONTENIDO}>
            <Aviso tono="advertencia" titulo={titulo}>
              {texto}
            </Aviso>
          </div>
          {comercio.estado === "APROBADO" && <Recientes comercioId={comercio.id} ahora={ahora} />}
        </div>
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
      const total = comprobante.tucus + (comprobante.visita?.tucus ?? 0);
      return (
        <>
          <AlTope clave={`listo:${listo}`} />
          <EncabezadoDePantalla titulo="" volverA={RUTA} />
          <h1 className="sr-only">Compra cargada</h1>
          <div className="space-y-8">
            <div className={`${CONTENIDO} space-y-4 lg:max-w-lg`}>
              <ResultadoEnMostrador tono="exito" titulo={`+${formatearTucus(total)}`}>
                <p className="text-lg font-semibold">para {comprobante.nombre}</p>
                <dl className="mx-auto mt-4 max-w-xs divide-y divide-[#087350]/15 rounded-2xl bg-white/70 text-left text-sm">
                  {comprobante.importeCentavos !== null && (
                    <div className="flex justify-between gap-3 px-4 py-2">
                      <dt>Compra de {formatearPesos(comprobante.importeCentavos)}</dt>
                      <dd className="font-semibold">+{NUMERO.format(comprobante.tucus)}</dd>
                    </div>
                  )}
                  {comprobante.visita && (
                    <div className="flex justify-between gap-3 px-4 py-2">
                      <dt>Visita de hoy</dt>
                      <dd className="font-semibold">+{NUMERO.format(comprobante.visita.tucus)}</dd>
                    </div>
                  )}
                  {comprobante.numeroDeTicket && (
                    <div className="flex justify-between gap-3 px-4 py-2">
                      <dt>Ticket</dt>
                      <dd className="font-mono">{comprobante.numeroDeTicket}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 px-4 py-2">
                    <dt>Ahora tiene en tu local</dt>
                    <dd className="font-semibold">{formatearTucus(comprobante.saldoNuevo)}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-sm">
                  {horaDelDia(comprobante.creadoEn)} h · Al cliente le aparece en su celular ahora.
                </p>
              </ResultadoEnMostrador>
              <VolverALaCaja texto="Nueva venta" />
              <p className="text-center text-sm leading-relaxed text-slate-500">
                ¿Te equivocaste? Podés anular la compra o la visita abajo durante 24 horas.
              </p>
            </div>
            <Recientes comercioId={comercio.id} ahora={ahora} />
          </div>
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
        <EncabezadoDePantalla titulo="" volverA={RUTA} />
        <h1 className="sr-only">Visita cargada</h1>
        <div className="space-y-8">
          <div className={`${CONTENIDO} space-y-4 lg:max-w-lg`}>
            <ResultadoEnMostrador
              tono="exito"
              titulo={Number.isSafeInteger(tucus) && tucus > 0 ? `+${formatearTucus(tucus)}` : "Visita cargada"}
            >
              <p className="text-lg font-semibold">
                {nombre ? `para ${nombre} · ` : ""}por su visita
              </p>
            </ResultadoEnMostrador>
            <VolverALaCaja />
          </div>
          <Recientes comercioId={comercio.id} ahora={ahora} />
        </div>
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
          <EncabezadoDePantalla titulo="" volverA={RUTA} />
          <div className={`${CONTENIDO} space-y-4 lg:max-w-lg`}>
            <ResultadoEnMostrador tono="error" titulo="No encontramos a esa persona">
              <p>Volvé a la caja y elegila de la lista.</p>
            </ResultadoEnMostrador>
            <VolverALaCaja />
          </div>
        </>
      );
    }

    // Lo que no deja cargar nada: se dice y se vuelve.
    if (!datos.compra.ok && !datos.visita.ok && datos.compra.motivo !== "no-esta-en-caja") {
      const { titulo, texto } = textoDeNoCargar(datos.compra.motivo);
      return (
        <>
          <AlTope clave={`no:${datos.compra.motivo}`} />
          <EncabezadoDePantalla titulo="" volverA={RUTA} />
          <div className={`${CONTENIDO} space-y-4 lg:max-w-lg`}>
            <ResultadoEnMostrador tono="error" titulo={titulo}>
              <p>{texto}</p>
            </ResultadoEnMostrador>
            <VolverALaCaja />
          </div>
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
        <EncabezadoDePantalla titulo="Cargar Tucus" volverA={RUTA} />
        <div className={`${CONTENIDO} space-y-4 lg:grid lg:max-w-4xl lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0`}>
          <div className="space-y-4">
            {/* A quién se le carga: siempre a la vista. */}
            <Tarjeta className="flex items-center gap-3 p-4 lg:flex-col lg:p-6 lg:text-center">
              <Avatar id={datos.usuarioId} nombre={datos.nombre} className="lg:size-16 lg:text-xl" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-xl font-bold text-[#102641]">{datos.nombre}</h2>
                <p className="text-sm text-slate-500">
                  Tiene {formatearTucus(datos.saldo)} en tu local
                </p>
              </div>
            </Tarjeta>

            {aviso && <Aviso tono={aviso.tipo}>{aviso.texto}</Aviso>}
            {motivoDeAviso && (
              <Aviso tono="advertencia" titulo={motivoDeAviso.titulo}>
                {motivoDeAviso.texto}
              </Aviso>
            )}

            {datos.visita.ok && (
              <Tarjeta className="hidden space-y-3 lg:block">
                <VisitaSola usuarioId={datos.usuarioId} tucus={datos.regla.tucusPorVisita} />
              </Tarjeta>
            )}
          </div>

          <div className="space-y-4">
            <Tarjeta>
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
                <Aviso tono="advertencia" titulo={textoDeNoCargar(datos.compra.motivo).titulo}>
                  {textoDeNoCargar(datos.compra.motivo).texto}
                </Aviso>
              )}
            </Tarjeta>

            {datos.visita.ok && (
              <Tarjeta className="space-y-3 lg:hidden">
                <VisitaSola usuarioId={datos.usuarioId} tucus={datos.regla.tucusPorVisita} />
              </Tarjeta>
            )}
          </div>
        </div>
      </>
    );
  }

  // ---------------------------------------------------------- El inicio
  const [enCaja, resumen, regla] = await Promise.all([
    clientesEnCaja(comercio.id, ahora),
    resumenDelDia(comercio.id, ahora),
    reglaVigente(comercio.id),
  ]);

  return (
    <>
      <RefrescoAutomatico />
      <h1 className="sr-only">Caja de {comercio.nombre}</h1>

      <Portada
        foto={urlPublica(comercio.imagenPortada) ?? FOTO_DEL_MERCADO}
        className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16 lg:px-8 lg:pt-8"
      >
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="vidrio-noche grid size-12 shrink-0 place-items-center rounded-full font-semibold"
          >
            {iniciales(sesion.nombre)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">Hola, {nombreDePila(sesion.nombre)}</p>
            <p className="truncate text-sm text-white/90">{comercio.nombre}</p>
          </div>
        </div>

        {/* Sin accesos, que ya están en la barra: acá lo urgente es la lista. */}
        <div className="vidrio-noche mt-12 rounded-[32px] p-4 lg:mt-24 lg:max-w-lg lg:p-6">
          <div className="p-2 lg:p-0">
            <p className="text-sm text-white/90">Cargaste hoy</p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-6xl font-bold tracking-tight tabular-nums">{NUMERO.format(resumen.tucus)}</span>
              <span className="font-semibold">Tucus</span>
            </p>
            <p className="mt-2 text-sm">
              {NUMERO.format(resumen.compras)} {resumen.compras === 1 ? "compra" : "compras"} y{" "}
              {NUMERO.format(resumen.visitas)} {resumen.visitas === 1 ? "visita" : "visitas"}
            </p>
          </div>
        </div>
      </Portada>

      <div className="mt-6 space-y-8 lg:mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className={`${CONTENIDO} space-y-4`}>
          {aviso && <Aviso tono={aviso.tipo}>{aviso.texto}</Aviso>}

          <Tarjeta>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#102641]">En caja ahora</h2>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-emerald-500" />
                Se actualiza sola
              </span>
            </div>

            {enCaja.length === 0 ? (
              <div className="mt-4 flex items-center gap-4">
                <Image
                  src="/tucus/tucus-cara.webp"
                  alt=""
                  width={64}
                  height={64}
                  className="size-14 shrink-0 rounded-full"
                />
                <p className="text-sm leading-relaxed text-slate-600">
                  <span className="block font-semibold text-[#102641]">Nadie está esperando</span>
                  Cuando un cliente escanea el QR de la caja, aparece acá en unos segundos.{" "}
                  <Link href="/negocios/panel/qr" className="font-semibold text-[#145ACB]">
                    Mostrar el QR →
                  </Link>
                </p>
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-[#145ACB]/10">
                {enCaja.map((persona) => (
                  <li key={persona.usuarioId}>
                    <Link
                      href={`${RUTA}?cliente=${persona.usuarioId}`}
                      className="flex items-center gap-3 py-4"
                    >
                      <Avatar id={persona.usuarioId} nombre={persona.nombre} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-[#102641]">{persona.nombre}</span>
                        <span className="block text-sm text-slate-500">
                          Escaneó {hace(persona.llegadaEn, ahora)} · tiene {NUMERO.format(persona.saldo)}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[#145ACB] px-4 py-2 text-sm font-semibold text-white">
                        Cargar
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          <p className="px-1 text-sm text-slate-500">
            {textoDeRegla(regla)} de compra · {textoDeVisita(regla)}.{" "}
            <Link href="/negocios/panel/tucus" className="font-semibold text-[#145ACB]">
              Cambiar
            </Link>
          </p>
        </div>

        <Recientes comercioId={comercio.id} ahora={ahora} />
      </div>
    </>
  );
}

/** «¿No compró nada?»: la visita sola. */
function VisitaSola({ usuarioId, tucus }: { usuarioId: string; tucus: number }) {
  return (
    <form action={cargarVisitaEnCaja} className="space-y-3">
      <input type="hidden" name="cliente" value={usuarioId} />
      <div>
        <h2 className="font-semibold text-[#102641]">¿No compró nada?</h2>
        <p className="text-sm text-slate-500">Cargale sólo la visita de hoy.</p>
      </div>
      <BotonEnvio variante="secundario" ancho textoEnviando="Cargando…" className={BOTON_SECUNDARIO}>
        Cargar la visita · +{formatearTucus(tucus)}
      </BotonEnvio>
    </form>
  );
}
