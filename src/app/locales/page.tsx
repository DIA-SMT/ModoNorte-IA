import type { Metadata } from "next";

import {
  ANCLA_DE_RESULTADOS,
  Filtros,
  SinResultados,
} from "@/components/plataforma/filtros";
import { estiloDeEntrada } from "@/components/plataforma/grilla-beneficios";
import { InvitacionAPostularse } from "@/components/plataforma/invitacion-a-postularse";
import { MarcoPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { TarjetaLocal } from "@/components/plataforma/tarjeta-local";
import { Paginacion } from "@/components/ui/paginacion";
import {
  hayDatosDeEjemplo,
  listarComerciosAprobados,
} from "@/lib/consultas-publicas";
import {
  hrefDeListado,
  leerBusqueda,
  leerPlanta,
  leerRubro,
  parametrosDeFiltros,
} from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import { obtenerSesion } from "@/lib/session";

export const metadata: Metadata = {
  title: "Locales del Mercado",
  description:
    "Directorio de los locales del Mercado del Norte: rubro, ubicación dentro del edificio, horarios y beneficios vigentes.",
};

// Lee la base y la sesión en cada visita, y no se arma al compilar.
export const dynamic = "force-dynamic";

const RUTA = "/locales";

type Parametros = Record<string, string | string[] | undefined>;

export default async function Locales({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const parametros = await searchParams;

  const rubro = leerRubro(parametros.rubro);
  const planta = leerPlanta(parametros.planta);
  const q = leerBusqueda(parametros.q);

  const [sesion, listado] = await Promise.all([
    obtenerSesion(),
    listarComerciosAprobados({
      rubro,
      planta,
      q,
      pagina: leerPagina(parametros.pagina),
    }),
  ]);

  const { comercios, total, pagina, paginas } = listado;
  const filtros = { rubro, planta, q };
  const hayFiltros = Boolean(rubro || planta || q);

  return (
    <MarcoPlataforma
      seccion="locales"
      sesion={
        <SesionEnBarra
          sesion={sesion}
          volverA={hrefDeListado(RUTA, { ...filtros, pagina })}
        />
      }
      aviso={hayDatosDeEjemplo(comercios) ? "ejemplos" : "ninguno"}
      volanta="MODO NORTE+ · Directorio"
      titulo="Todos los locales, en un solo lugar"
      enfasis={["locales"]}
      bajada="Quién está en cada puesto del Mercado del Norte, en qué planta, a qué hora abre y qué beneficios tiene hoy."
    >
      {/* Quien ya tiene su local no necesita que lo inviten. */}
      {sesion?.rol !== "COMERCIANTE" && (
        <InvitacionAPostularse className="mb-12" />
      )}

      <section id={ANCLA_DE_RESULTADOS} aria-label="Locales">
        <Filtros
          ruta={RUTA}
          filtros={filtros}
          conPlanta
          rotuloDeBusqueda="Buscar un local"
          ejemploDeBusqueda="Fiambrería, peluquería, café…"
        />

        <p className="mt-6 text-sm text-slate-500">
          {total} {total === 1 ? "local" : "locales"}
          {q && (
            <>
              {" "}
              para «<span className="font-medium text-tinta-900">{q}</span>»
            </>
          )}
        </p>

        <div className="mt-6">
          {comercios.length > 0 ? (
            <ul
              key={hrefDeListado(RUTA, { ...filtros, pagina })}
              className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            >
              {comercios.map((comercio, i) => (
                <li key={comercio.slug} style={estiloDeEntrada(i)}>
                  <TarjetaLocal comercio={comercio} />
                </li>
              ))}
            </ul>
          ) : (
            <SinResultados
              ruta={RUTA}
              hayFiltros={hayFiltros}
              conFiltros="Probá con otro rubro, con la otra planta o con otra palabra."
              sinFiltros="Cuando la Municipalidad apruebe el alta de los primeros locales, van a aparecer en esta página."
            />
          )}
        </div>

        <Paginacion
          pagina={pagina}
          paginas={paginas}
          ruta={RUTA}
          parametros={parametrosDeFiltros(filtros)}
          className="mt-12"
        />
      </section>
    </MarcoPlataforma>
  );
}
