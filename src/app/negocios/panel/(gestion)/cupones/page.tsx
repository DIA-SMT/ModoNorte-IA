import type { Metadata } from "next";
import Link from "next/link";

import { BOTON_PRINCIPAL } from "@/components/comerciante/mostrador";
import { visibilidadDelCupon } from "@/components/comerciante/visibilidad";
import { EncabezadoDePantalla, formatearNumero, Tarjeta } from "@/components/tucus/billetera";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { ESTADOS_CUPON, TONO_ESTADO_CUPON } from "@/lib/etiquetas";
import { textoDesde, textoHasta } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { contextoDelPanel, listarCuponesDelComercio } from "@/lib/panel";

export const metadata: Metadata = { title: "Cupones" };

type Parametros = Record<string, string | string[] | undefined>;

/** Los cupones del local, como una lista de la app: de regalo o con precio en Tucus. */
export default async function CuponesDelPanel({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [{ comercio }, parametros] = await Promise.all([contextoDelPanel(), searchParams]);
  const cupones = await listarCuponesDelComercio(comercio.id);
  const ahora = new Date();

  return (
    <>
      <EncabezadoDePantalla titulo="Cupones" volverA="/negocios/panel" />
      <div className="space-y-5 px-5 lg:px-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="min-w-0 flex-1 basis-56 text-sm leading-relaxed text-slate-600">
            Los beneficios de tu local: de regalo para todos, o para que tus clientes los canjeen con
            sus Tucus.
          </p>
          <Link
            href="/negocios/panel/canjes"
            className="text-sm font-semibold whitespace-nowrap text-[#145ACB]"
          >
            Historial de canjes →
          </Link>
        </div>

        <Link href="/negocios/panel/cupones/nuevo" className={BOTON_PRINCIPAL}>
          <span aria-hidden="true" className="mr-2 text-2xl leading-none">
            +
          </span>
          Nuevo cupón
        </Link>

        {primero(parametros.aviso) === "borrado" && <Alerta tipo="exito">El cupón se borró.</Alerta>}

        {comercio.estado !== "APROBADO" && (
          <Alerta tipo="advertencia">
            {comercio.estado === "PENDIENTE"
              ? "Tu local está en revisión. Podés guardar cupones en borrador y publicarlos cuando la Municipalidad apruebe el alta."
              : "El alta de tu local no fue aprobada. Podés guardar borradores, pero para publicar hay que corregirla y volver a enviarla."}
          </Alerta>
        )}

        {cupones.length === 0 ? (
          <Tarjeta className="py-10 text-center">
            <p className="text-lg font-bold text-[#102641]">Todavía no cargaste ningún cupón</p>
            <p className="mt-1 text-sm text-slate-500">
              Armá el primero: se guarda como borrador y lo publicás cuando quieras.
            </p>
          </Tarjeta>
        ) : (
          <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {cupones.map((cupon) => {
              const visibilidad = visibilidadDelCupon(cupon, comercio.estado, ahora);

              return (
                <li
                  key={cupon.id}
                  className="relative rounded-[22px] bg-white p-4 transition-shadow has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#145ACB] hover:shadow-[0_12px_28px_-18px_rgb(16_38_65/0.45)]"
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="grid size-14 shrink-0 -rotate-6 place-items-center rounded-full bg-[#F5D90A] px-1 text-center text-sm leading-none font-bold break-words text-[#102641]"
                    >
                      {cupon.sello}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tono={TONO_ESTADO_CUPON[cupon.estado]} conPunto>
                          {ESTADOS_CUPON[cupon.estado]}
                        </Badge>
                        {cupon.pausadoPorAdmin && <Badge tono="rojo">Pausado por la Municipalidad</Badge>}
                        <span
                          className={
                            cupon.tucusPorCanje === null
                              ? "rounded-full bg-[#EAF7F3] px-2.5 py-0.5 text-xs font-semibold text-[#087350]"
                              : "rounded-full bg-[#145ACB]/10 px-2.5 py-0.5 text-xs font-semibold text-[#145ACB]"
                          }
                        >
                          {cupon.tucusPorCanje === null
                            ? "Regalo"
                            : `${formatearNumero(cupon.tucusPorCanje)} Tucus`}
                        </span>
                      </div>

                      <h2 className="mt-2 text-lg leading-snug font-bold break-words text-[#102641]">
                        {/* El enlace es el título y su `::after` cubre la
                            tarjeta: se puede tocar en cualquier lado y un lector
                            de pantalla anuncia sólo el título. */}
                        <Link
                          href={`/negocios/panel/cupones/${cupon.id}`}
                          className="outline-none after:absolute after:inset-0 after:rounded-[22px]"
                        >
                          {cupon.titulo}
                        </Link>
                      </h2>

                      <p className={visibilidad.aLaVista ? "mt-1 text-sm font-medium text-[#087350]" : "mt-1 text-sm text-slate-600"}>
                        {visibilidad.corto}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {ahora.getTime() < cupon.vigenteDesde.getTime() ? `${textoDesde(cupon.vigenteDesde, ahora)}. ` : null}
                        {textoHasta(cupon.vigenteHasta, ahora, { conHora: true })} ·{" "}
                        <span className="tabular-nums">
                          {cupon.canjesRealizados}{" "}
                          {cupon.cupoTotal === null
                            ? cupon.canjesRealizados === 1
                              ? "canje"
                              : "canjes"
                            : `de ${cupon.cupoTotal} canjes`}
                        </span>
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
