import type { Metadata } from "next";

import { Revelar } from "@/components/movimiento/revelar";
import {
  ANCLA_DE_RESULTADOS,
  Filtros,
  SinResultados,
} from "@/components/plataforma/filtros";
import { Funciones } from "@/components/plataforma/funciones";
import { GrillaBeneficios } from "@/components/plataforma/grilla-beneficios";
import { MarcoPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Paginacion } from "@/components/ui/paginacion";
import {
  hayDatosDeEjemplo,
  listarCuponesALaVista,
} from "@/lib/consultas-publicas";
import {
  hrefDeListado,
  leerBusqueda,
  leerRubro,
  parametrosDeFiltros,
} from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import { obtenerSesion } from "@/lib/session";

export const metadata: Metadata = {
  title: "MODO NORTE+ Beneficios",
  description:
    "Descuentos y promociones de los locales del Mercado del Norte, para usar desde el celular.",
};

// Lee la base y la sesión en cada visita. Además, así la compilación no
// necesita una base: esta página no se arma al construir el sitio.
export const dynamic = "force-dynamic";

const RUTA = "/beneficios";

const FUNCIONES = [
  {
    nombre: "Descuentos y promociones",
    texto:
      "Cupones por comercio, ofertas especiales y beneficios en horarios de menor demanda.",
  },
  {
    nombre: "Fidelización",
    texto:
      "Puntos o sellos por compras en cada local y un pasaporte digital para descubrir el mercado.",
  },
  {
    nombre: "Explorar el mercado",
    texto:
      "Directorio de locales, productos, horarios, agenda de eventos y actividades.",
  },
  {
    nombre: "Participación ciudadana",
    texto:
      "Opiniones, consultas y sugerencias; intercambio directo con los comercios.",
  },
];

type Parametros = Record<string, string | string[] | undefined>;

export default async function Beneficios({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const parametros = await searchParams;

  // Todo lo que viene de la URL pasa por estos lectores: un rubro que no
  // existe se ignora, y el texto llega saneado y acotado.
  const rubro = leerRubro(parametros.rubro);
  const q = leerBusqueda(parametros.q);
  const ahora = new Date();

  const [sesion, listado] = await Promise.all([
    obtenerSesion(),
    listarCuponesALaVista({
      rubro,
      q,
      pagina: leerPagina(parametros.pagina),
      ahora,
    }),
  ]);

  const { cupones, total, pagina, paginas } = listado;
  const filtros = { rubro, q };
  const hayFiltros = Boolean(rubro || q);

  return (
    <MarcoPlataforma
      seccion="beneficios"
      sesion={
        <SesionEnBarra
          sesion={sesion}
          volverA={hrefDeListado(RUTA, { ...filtros, pagina })}
        />
      }
      aviso={
        hayDatosDeEjemplo(cupones.map((cupon) => cupon.comercio))
          ? "ejemplos"
          : "ninguno"
      }
      volanta="MODO NORTE+ Beneficios · Para ciudadanos"
      titulo="Motivos para volver al Mercado"
      enfasis={["volver"]}
      bajada="Una aplicación gratuita para descubrir el Mercado, aprovechar sus promociones y sumar recompensas. Se abre desde el celular con un código QR, sin descarga obligatoria."
    >
      <Funciones funciones={FUNCIONES} />

      <section
        id={ANCLA_DE_RESULTADOS}
        aria-labelledby="titulo-promociones"
        className="mt-20"
      >
        <Revelar>
          <h2 id="titulo-promociones" className="titulo text-4xl text-tinta-900">
            Promociones de hoy
          </h2>
        </Revelar>

        {/* Los filtros y la grilla van sin `Revelar`: tienen que verse y
            andar aunque el JavaScript no haya cargado. */}
        <div className="mt-8">
          <Filtros
            ruta={RUTA}
            filtros={filtros}
            rotuloDeBusqueda="Buscar un beneficio"
            ejemploDeBusqueda="Pizza, café, indumentaria…"
          />
        </div>

        <p className="mt-6 text-sm text-slate-500">
          {total} {total === 1 ? "beneficio" : "beneficios"}
          {q && (
            <>
              {" "}
              para «<span className="font-medium text-tinta-900">{q}</span>»
            </>
          )}
        </p>

        <div className="mt-6">
          {cupones.length > 0 ? (
            <GrillaBeneficios
              cupones={cupones}
              ahora={ahora}
              clave={hrefDeListado(RUTA, { ...filtros, pagina })}
            />
          ) : (
            <SinResultados
              ruta={RUTA}
              hayFiltros={hayFiltros}
              conFiltros="Probá con otro rubro o con otra palabra. También puede ser que ese beneficio ya haya vencido."
              sinFiltros="Cuando los locales del Mercado publiquen sus beneficios, van a aparecer en esta página."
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
