import Link from "next/link";
import type { Planta, Rubro } from "@prisma/client";

import { IconoBuscar } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { opcionesDe, PLANTAS, RUBROS } from "@/lib/etiquetas";
import {
  hrefDeListado,
  LARGO_MAXIMO_BUSQUEDA,
  type FiltrosDeListado,
} from "@/lib/filtros-publicos";

/** El `id` de la sección de resultados: a donde bajan los enlaces de filtro. */
export const ANCLA_DE_RESULTADOS = "resultados";

const FICHA =
  "inline-block rounded-full border px-5 py-2.5 text-sm font-medium transition-all duration-300";
const FICHA_ACTIVA = "border-tinta-900 bg-tinta-900 text-white";
const FICHA_NORMAL =
  "border-tinta-900/15 text-slate-600 hover:border-tinta-900/40 hover:text-tinta-900";

function Ficha({
  href,
  activa,
  children,
}: {
  href: string;
  activa: boolean;
  children: string;
}) {
  return (
    <li>
      <Link
        href={href}
        // «true» y no «page»: marca la opción elegida de un grupo, no la
        // página en la que se está.
        aria-current={activa ? "true" : undefined}
        className={cn(FICHA, activa ? FICHA_ACTIVA : FICHA_NORMAL)}
      >
        {children}
      </Link>
    </li>
  );
}

interface Props {
  /** La ruta del listado, sin parámetros: `/beneficios`. */
  ruta: string;
  /** Los filtros que están puestos ahora, ya validados. */
  filtros: Pick<FiltrosDeListado, "rubro" | "planta" | "q">;
  /** `true` en el directorio, que además filtra por planta. */
  conPlanta?: boolean;
  /** Qué se busca, para el rótulo del campo: «Buscar un beneficio». */
  rotuloDeBusqueda: string;
  ejemploDeBusqueda: string;
}

/**
 * Los filtros de un listado público: búsqueda por texto, rubro y planta.
 *
 * **El estado es la URL.** No hay `useState` ni un solo manejador de eventos:
 * las fichas son enlaces y la búsqueda es un formulario `GET`. Por eso anda sin
 * JavaScript, cada combinación de filtros tiene una dirección que se puede
 * compartir, y el botón de atrás deshace el último filtro.
 *
 * Cada control conserva lo que eligieron los otros: una ficha de rubro arma su
 * enlace con la planta y el texto que ya están, y el formulario los lleva en
 * campos ocultos. Cambiar cualquiera vuelve a la primera página.
 */
export function Filtros({
  ruta,
  filtros,
  conPlanta = false,
  rotuloDeBusqueda,
  ejemploDeBusqueda,
}: Props) {
  const { rubro, planta, q = "" } = filtros;

  const hacia = (cambios: Pick<FiltrosDeListado, "rubro" | "planta">) =>
    hrefDeListado(ruta, { rubro, planta, q, ...cambios }, ANCLA_DE_RESULTADOS);

  return (
    <div className="space-y-5">
      <form
        method="get"
        action={`${ruta}#${ANCLA_DE_RESULTADOS}`}
        role="search"
        className="flex max-w-xl gap-2"
      >
        {rubro && <input type="hidden" name="rubro" value={rubro} />}
        {planta && <input type="hidden" name="planta" value={planta} />}

        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{rotuloDeBusqueda}</span>
          <IconoBuscar className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" />
          <input
            // Al cambiar la búsqueda desde un enlace («Limpiar filtros») el
            // campo es otro, y así no se queda mostrando el texto viejo.
            key={q}
            type="search"
            name="q"
            defaultValue={q}
            maxLength={LARGO_MAXIMO_BUSQUEDA}
            placeholder={ejemploDeBusqueda}
            enterKeyHint="search"
            autoComplete="off"
            className="w-full rounded-full border border-tinta-900/15 bg-white py-3 pr-4 pl-12 text-base text-tinta-900 transition-colors duration-300 placeholder:text-slate-400 focus:border-municipal-500"
          />
        </label>
        <button
          type="submit"
          className="shrink-0 cursor-pointer rounded-full bg-municipal-500 px-6 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:bg-municipal-600"
        >
          Buscar
        </button>
      </form>

      <nav aria-label="Filtrar por rubro">
        <ul className="flex flex-wrap gap-2">
          <Ficha href={hacia({ rubro: undefined })} activa={!rubro}>
            Todos
          </Ficha>
          {opcionesDe<Rubro>(RUBROS).map((opcion) => (
            <Ficha
              key={opcion.valor}
              href={hacia({ rubro: opcion.valor })}
              activa={rubro === opcion.valor}
            >
              {opcion.etiqueta}
            </Ficha>
          ))}
        </ul>
      </nav>

      {conPlanta && (
        <nav aria-label="Filtrar por planta">
          <ul className="flex flex-wrap gap-2">
            <Ficha href={hacia({ planta: undefined })} activa={!planta}>
              Las dos plantas
            </Ficha>
            {opcionesDe<Planta>(PLANTAS).map((opcion) => (
              <Ficha
                key={opcion.valor}
                href={hacia({ planta: opcion.valor })}
                activa={planta === opcion.valor}
              >
                {opcion.etiqueta}
              </Ficha>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

/**
 * Lo que se muestra cuando un filtro no trae nada: qué pasó y cómo salir.
 * `hayFiltros` distingue «no hay nada con ese filtro» de «todavía no hay nada
 * cargado», que no se arregla limpiando.
 */
export function SinResultados({
  ruta,
  hayFiltros,
  conFiltros,
  sinFiltros,
}: {
  ruta: string;
  hayFiltros: boolean;
  /** El mensaje cuando hay filtros puestos. */
  conFiltros: string;
  /** El mensaje cuando el listado está vacío de por sí. */
  sinFiltros: string;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-tinta-900/20 px-6 py-16 text-center">
      <p className="titulo text-2xl text-tinta-900">
        {hayFiltros ? "No encontramos nada con esos filtros" : "Todavía no hay nada acá"}
      </p>
      <p className="mx-auto mt-3 max-w-md leading-relaxed text-slate-600">
        {hayFiltros ? conFiltros : sinFiltros}
      </p>
      {hayFiltros && (
        <Link
          href={`${ruta}#${ANCLA_DE_RESULTADOS}`}
          className="mt-7 inline-block rounded-full bg-tinta-900 px-7 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:bg-municipal-500"
        >
          Limpiar filtros
        </Link>
      )}
    </div>
  );
}
