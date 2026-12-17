import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { obtenerCupon } from "@/actions/canjes";
import { Sello } from "@/components/tucus/app/cupones";
import { EncabezadoDePantalla, Hoja, InicialDeLocal, Tarjeta } from "@/components/tucus/billetera";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { textoDeNoEmitir } from "@/lib/canjes";
import { datosParaEmitir, veredictoDeEmision } from "@/lib/canjes-datos";
import { obtenerCuponPublico } from "@/lib/consultas-publicas";
import { cuposRestantes, estadoPublicoDelCupon } from "@/lib/cupones";
import { destinoSegunRol } from "@/lib/destinos";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";
import { textoDesde, textoHasta } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { requerirSesion } from "@/lib/session";
import { idDeLocalAprobado, saldosPorLocal } from "@/lib/tucus-datos";

export const metadata: Metadata = { title: "Beneficio" };

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const AVISOS: Record<string, string> = {
  ritmo: "Pediste muchos códigos seguidos. Esperá unos minutos y volvé a probar.",
  error: "No pudimos generar tu código. Probá de nuevo en un momento.",
};

const BOTON =
  "flex h-14 w-full items-center justify-center rounded-2xl bg-[#145ACB] text-lg font-semibold text-white transition-colors hover:bg-[#0F4BAE]";

function Dato({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-[#F3F5F9] px-4 py-3">
      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{rotulo}</dt>
      <dd className="mt-1 font-semibold text-[#102641]">{children}</dd>
    </div>
  );
}

function Aviso({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <div role="status" className="rounded-[18px] bg-amber-50 px-5 py-4 text-sm leading-relaxed text-amber-900">
      {titulo && <p className="font-semibold">{titulo}</p>}
      {children}
    </div>
  );
}

/** Por qué no se puede pedir un cupón que no está a la vista. */
function motivoDeEstado(estado: string, desde: string): { titulo: string; texto: string } | null {
  switch (estado) {
    case "todavia-no":
      return { titulo: "Todavía no empezó", texto: `Se va a poder pedir ${desde}.` };
    case "vencido":
      return { titulo: "Este beneficio ya venció", texto: "Terminó su vigencia y ya no se puede pedir." };
    case "agotado":
      return { titulo: "Se agotaron los cupos", texto: "Ya se pidieron todos los que había." };
    case "pausado":
      return { titulo: "Está en pausa", texto: "Por ahora no se puede pedir. Puede volver más adelante." };
    default:
      return null;
  }
}

/**
 * Un beneficio dentro de la app: qué es, dónde se usa y el botón para pedir el
 * código. La regla es la del sitio (`veredictoDeEmision`) y la acción también
 * (`obtenerCupon`), con `desde=app` para que el código se abra en la app.
 */
export default async function BeneficioEnLaApp({ params, searchParams }: Props) {
  const [sesion, { id }, parametros] = await Promise.all([requerirSesion(), params, searchParams]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const cupon = await obtenerCuponPublico(id);
  if (!cupon) notFound();
  const ahora = new Date();
  const estado = estadoPublicoDelCupon(cupon, ahora);
  if (estado === "no-publicado") notFound();

  const [emision, comercioId, saldos] = await Promise.all([
    estado === "vigente"
      ? datosParaEmitir(sesion.id, cupon.id).then((datos) => (datos ? veredictoDeEmision(datos, sesion, ahora) : null))
      : Promise.resolve(null),
    idDeLocalAprobado(cupon.comercio.slug),
    saldosPorLocal(sesion.id),
  ]);

  // Un cupón con precio es para los clientes del local: a los demás no les
  // aparece en la lista, y por la dirección tampoco.
  const precio = cupon.tucusPorCanje;
  if (precio && !saldos.has(cupon.comercioId)) notFound();
  const saldo = saldos.get(cupon.comercioId) ?? 0;

  const { comercio } = cupon;
  const restantes = cuposRestantes(cupon);
  const condiciones = cupon.condiciones?.trim();
  const diasYHorarios = cupon.diasYHorarios?.trim();
  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;
  const noSePuede = motivoDeEstado(estado, textoDesde(cupon.vigenteDesde, ahora).replace(/^D/, "d"));

  return (
    <>
      <EncabezadoDePantalla titulo="" volverA="/mis-tucus/beneficios" />
      <div className="space-y-4 px-5 lg:grid lg:max-w-4xl lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6 lg:space-y-0 lg:px-0">
        <div className="space-y-4">
          <Tarjeta className="p-6">
            <div className="flex items-start justify-between gap-4">
              <p className="flex items-center gap-2 pt-1 text-sm font-semibold text-[#145ACB]">
                <Hoja />
                {RUBROS[comercio.rubro]}
              </p>
              <Sello grande>{cupon.sello}</Sello>
            </div>
            <h1 className="mt-3 text-3xl leading-tight font-bold break-words text-[#102641]">{cupon.titulo}</h1>
            <p className="mt-3 leading-relaxed text-slate-600">{cupon.detalle}</p>

            <dl className="mt-5 grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <Dato rotulo="Vigencia">{textoHasta(cupon.vigenteHasta, ahora, { conHora: true })}</Dato>
              </div>
              {diasYHorarios && (
                <div className="col-span-2">
                  <Dato rotulo="Días y horarios">{diasYHorarios}</Dato>
                </div>
              )}
              <Dato rotulo="Por persona">
                {cupon.limitePorUsuario === 1 ? "Uno" : `Hasta ${cupon.limitePorUsuario}`}
              </Dato>
              <Dato rotulo="Cupos">
                {restantes === null ? "Sin límite" : restantes === 0 ? "Agotados" : `Quedan ${restantes}`}
              </Dato>
            </dl>

            {precio && (
              <div className="mt-4 rounded-2xl bg-[#145ACB] p-4 text-white">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold text-white/85">Se canjea con tus Tucus</p>
                  <p className="shrink-0 text-2xl font-bold whitespace-nowrap tabular-nums">
                    {precio.toLocaleString("es-AR")} <span className="text-sm font-semibold">Tucus</span>
                  </p>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Tus Tucus en ${comercio.nombre}`}
                  aria-valuemin={0}
                  aria-valuemax={precio}
                  aria-valuenow={Math.min(saldo, precio)}
                  className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/25"
                >
                  <div
                    className="h-full rounded-full bg-[#F5D90A]"
                    style={{ width: `${Math.min(100, Math.round((saldo / precio) * 100))}%` }}
                  />
                </div>
                <p className="mt-2 text-sm text-white/90">
                  Tenés {saldo.toLocaleString("es-AR")} en {comercio.nombre}
                  {saldo >= precio
                    ? ". ¡Te alcanzan!"
                    : ` · te faltan ${(precio - saldo).toLocaleString("es-AR")}`}
                </p>
              </div>
            )}

            {condiciones && (
              <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-slate-600">
                <strong className="font-semibold text-[#102641]">Condiciones:</strong> {condiciones}
              </p>
            )}
          </Tarjeta>

          {/* Pedirlo, o por qué no se puede. */}
          {noSePuede ? (
            <Aviso titulo={noSePuede.titulo}>{noSePuede.texto}</Aviso>
          ) : emision && !emision.ok ? (
            <Aviso titulo={textoDeNoEmitir(emision, cupon.limitePorUsuario).titulo}>
              {textoDeNoEmitir(emision, cupon.limitePorUsuario).texto}
              {emision.motivo === "limite-alcanzado" && (
                <>
                  {" "}
                  <Link href="/mis-tucus/cupones" className="font-semibold underline">
                    Ver mis cupones
                  </Link>
                </>
              )}
            </Aviso>
          ) : emision?.reutilizar ? (
            <div className="space-y-2">
              <Link href={`/mis-tucus/cupones/${emision.reutilizar.id}`} className={BOTON}>
                Ver mi código
              </Link>
              <p className="text-center text-sm text-slate-500">Ya tenés un código vigente para este cupón.</p>
            </div>
          ) : emision ? (
            <form action={obtenerCupon.bind(null, cupon.id)} className="space-y-2">
              <input type="hidden" name="desde" value="app" />
              {aviso && <Aviso>{aviso}</Aviso>}
              <BotonEnvio ancho textoEnviando="Generando tu código…" className="h-14 rounded-2xl bg-[#145ACB] text-lg font-semibold hover:bg-[#0F4BAE]">
                Quiero este cupón
              </BotonEnvio>
              <p className="text-center text-sm text-slate-500">
                Te damos un código que vale 10 minutos. Pedilo cuando estés en el local.
                {precio ? " Los Tucus se descuentan cuando el local confirma el canje." : ""}
              </p>
            </form>
          ) : null}
        </div>

        <Tarjeta>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Dónde se usa</p>
          <div className="mt-3 flex items-center gap-3">
            {comercioId && <InicialDeLocal id={comercioId} nombre={comercio.nombre} />}
            <div className="min-w-0">
              <p className="font-semibold break-words text-[#102641]">{comercio.nombre}</p>
              <p className="text-sm text-slate-500">{ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}</p>
            </div>
          </div>
          {comercio.horarios && <p className="mt-3 text-sm text-slate-600">Horarios: {comercio.horarios}</p>}
          {comercioId && (
            <Link
              href={`/mis-tucus/local/${comercioId}`}
              className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#145ACB]"
            >
              Ver el local →
            </Link>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
