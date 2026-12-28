import type { Planta } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";

import { EncabezadoDePagina, ENLACE } from "@/components/admin/piezas";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoTienda } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import { adminActual } from "@/lib/admin-datos";
import { cn } from "@/lib/cn";
import { RUTA_POSTULACION } from "@/lib/destinos";
import {
  ESTADOS_DE_POSTULACION,
  RUBROS,
  ubicacionDeLocal,
} from "@/lib/etiquetas";
import { fechaLarga } from "@/lib/fechas";
import { leerOpcion } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import { listarPostulaciones } from "@/lib/postulaciones-datos";

export const metadata: Metadata = { title: "Postulaciones" };

const RUTA = "/admin/postulaciones";

const PESTANIAS = [
  { valor: "PENDIENTE", etiqueta: "Para revisar" },
  { valor: "ACEPTADA", etiqueta: "Aceptadas" },
  { valor: "RECHAZADA", etiqueta: "Rechazadas" },
] as const;

const VACIO = {
  PENDIENTE: "No hay postulaciones para revisar",
  ACEPTADA: "Todavía no se aceptó ninguna",
  RECHAZADA: "Todavía no se rechazó ninguna",
};

/** El lugar, con lo que se sepa: en una postulación puede faltar todo. */
function lugarDe({
  planta,
  numeroLocal,
}: {
  planta: Planta | null;
  numeroLocal: string | null;
}): string {
  if (planta) return ubicacionDeLocal(planta, numeroLocal ?? "");
  return numeroLocal ?? "Todavía sin puesto";
}

/** Las personas que quieren sumar su local y todavía no tienen cuenta. */
export default async function PostulacionesDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  const estado =
    leerOpcion(parametros.estado, ESTADOS_DE_POSTULACION) ?? "PENDIENTE";
  const listado = await listarPostulaciones({
    estado,
    pagina: leerPagina(parametros.pagina),
    quienMira: admin,
  });
  const ahora = new Date();

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Postulaciones"
        bajada="Personas que quieren sumar su local y todavía no tienen cuenta. Al aceptar una se crean la cuenta y el local, que aparece en el directorio."
        accion={
          <Link href={RUTA_POSTULACION} className={ENLACE}>
            Cargar una postulación
          </Link>
        }
      />

      <nav aria-label="Filtrar por estado">
        <ul className="flex flex-wrap gap-2">
          {PESTANIAS.map(({ valor, etiqueta }) => {
            const actual = valor === estado;
            return (
              <li key={valor}>
                <Link
                  href={valor === "PENDIENTE" ? RUTA : `${RUTA}?estado=${valor}`}
                  aria-current={actual ? "true" : undefined}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-300",
                    actual
                      ? "border-tinta-900 bg-tinta-900 text-white"
                      : "border-tinta-900/15 bg-white text-slate-700 hover:border-tinta-900/40 hover:text-tinta-900",
                  )}
                >
                  {etiqueta}
                  <span
                    className={cn(
                      "tabular-nums",
                      actual ? "text-white/70" : "text-slate-400",
                    )}
                  >
                    {listado.porEstado[valor]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {listado.postulaciones.length === 0 ? (
        <EstadoVacio
          icono={IconoTienda}
          titulo={VACIO[estado]}
          descripcion="Las que llegan desde «Postular mi local» aparecen acá."
        />
      ) : (
        <ul className="divide-y divide-tinta-900/10 overflow-hidden rounded-3xl border border-tinta-900/10 bg-white">
          {listado.postulaciones.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5 sm:p-6"
            >
              <div className="min-w-0">
                <Link
                  href={`${RUTA}/${p.id}`}
                  className="font-semibold break-words text-tinta-900 underline-offset-4 hover:underline"
                >
                  {p.nombre}
                </Link>
                <p className="mt-1 text-sm text-slate-600">
                  {RUBROS[p.rubro]} · {p.responsable}
                </p>
                <p className="mt-0.5 text-sm text-slate-500">
                  {lugarDe(p.comercio ?? p)} · {fechaLarga(p.creadoEn, ahora)}
                </p>
              </div>
              <Link href={`${RUTA}/${p.id}`} className={`${ENLACE} text-sm`}>
                {estado === "PENDIENTE" ? "Revisar" : "Ver"}
                <span className="sr-only"> {p.nombre}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Paginacion
        pagina={listado.pagina}
        paginas={listado.paginas}
        ruta={RUTA}
        parametros={{ estado: estado === "PENDIENTE" ? undefined : estado }}
      />
    </div>
  );
}
