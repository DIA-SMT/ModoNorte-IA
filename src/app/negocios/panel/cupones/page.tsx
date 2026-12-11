import type { Metadata } from "next";
import Link from "next/link";

import { visibilidadDelCupon } from "@/components/comerciante/visibilidad";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoEtiqueta, IconoMas } from "@/components/ui/iconos";
import { ESTADOS_CUPON, TONO_ESTADO_CUPON } from "@/lib/etiquetas";
import { textoDesde, textoHasta } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { contextoDelPanel, listarCuponesDelComercio } from "@/lib/panel";

export const metadata: Metadata = { title: "Cupones" };

type Parametros = Record<string, string | string[] | undefined>;

export default async function CuponesDelPanel({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [{ comercio }, parametros] = await Promise.all([
    contextoDelPanel(),
    searchParams,
  ]);
  const cupones = await listarCuponesDelComercio(comercio.id);
  const ahora = new Date();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="titulo text-3xl text-tinta-900 sm:text-4xl">Cupones</h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
            Los beneficios de tu local. Vos decidís qué ofrecer, cuántos, hasta
            cuándo y con qué condiciones.
          </p>
        </div>
        <BotonLink href="/negocios/panel/cupones/nuevo">
          <IconoMas className="size-4" />
          Nuevo cupón
        </BotonLink>
      </div>

      {primero(parametros.aviso) === "borrado" && (
        <Alerta tipo="exito">El cupón se borró.</Alerta>
      )}

      {comercio.estado !== "APROBADO" && (
        <Alerta tipo="advertencia">
          {comercio.estado === "PENDIENTE"
            ? "Tu local está en revisión. Podés guardar cupones en borrador y publicarlos cuando la Municipalidad apruebe el alta."
            : "El alta de tu local no fue aprobada. Podés guardar borradores, pero para publicar hay que corregirla y volver a enviarla."}
        </Alerta>
      )}

      {cupones.length === 0 ? (
        <EstadoVacio
          icono={IconoEtiqueta}
          titulo="Todavía no cargaste ningún cupón"
          descripcion="Armá el primero: se guarda como borrador y lo publicás cuando quieras."
          accion={
            <BotonLink href="/negocios/panel/cupones/nuevo">
              Crear un cupón
            </BotonLink>
          }
        />
      ) : (
        <ul className="space-y-4">
          {cupones.map((cupon) => {
            const visibilidad = visibilidadDelCupon(
              cupon,
              comercio.estado,
              ahora,
            );

            return (
              <li
                key={cupon.id}
                className="relative rounded-3xl border border-tinta-900/10 bg-white p-5 transition-shadow duration-500 hover:shadow-[0_20px_40px_-25px_rgb(5_23_55/0.4)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-municipal-500 sm:p-6"
              >
                <div className="flex items-start gap-4 sm:gap-5">
                  <span
                    aria-hidden="true"
                    className="titulo grid size-14 shrink-0 -rotate-6 place-items-center rounded-full bg-acento-400 px-1 text-center text-sm leading-none break-words text-tinta-950 sm:size-16 sm:text-base"
                  >
                    {cupon.sello}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tono={TONO_ESTADO_CUPON[cupon.estado]} conPunto>
                        {ESTADOS_CUPON[cupon.estado]}
                      </Badge>
                      {cupon.pausadoPorAdmin && (
                        <Badge tono="rojo">Pausado por la Municipalidad</Badge>
                      )}
                    </div>

                    <h2 className="titulo mt-3 text-2xl break-words text-tinta-900">
                      {/* El enlace es el título y su `::after` cubre la
                          tarjeta: se puede tocar en cualquier lado y un lector
                          de pantalla anuncia sólo el título. */}
                      <Link
                        href={`/negocios/panel/cupones/${cupon.id}`}
                        className="outline-none after:absolute after:inset-0 after:rounded-3xl"
                      >
                        {cupon.titulo}
                      </Link>
                    </h2>

                    <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-slate-500">Qué ve hoy el público</dt>
                        <dd
                          className={
                            visibilidad.aLaVista
                              ? "mt-0.5 font-medium text-emerald-800"
                              : "mt-0.5 font-medium text-tinta-900"
                          }
                        >
                          {visibilidad.corto}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Vigencia</dt>
                        <dd className="mt-0.5 font-medium text-tinta-900">
                          {ahora.getTime() < cupon.vigenteDesde.getTime()
                            ? `${textoDesde(cupon.vigenteDesde, ahora)}. `
                            : null}
                          {textoHasta(cupon.vigenteHasta, ahora, {
                            conHora: true,
                          })}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Canjes</dt>
                        <dd className="mt-0.5 font-medium text-tinta-900 tabular-nums">
                          {cupon.canjesRealizados}
                          <span className="font-normal text-slate-500">
                            {cupon.cupoTotal === null
                              ? " · sin tope"
                              : ` de ${cupon.cupoTotal}`}
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
