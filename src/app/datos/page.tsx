import type { Metadata } from "next";

import { Revelar } from "@/components/movimiento/revelar";
import { Barras } from "@/components/plataforma/barras";
import { MarcoPlataforma } from "@/components/plataforma/marco";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoGrafico } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { RUBROS } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import {
  TEXTO_BAJO_EL_UMBRAL,
  UMBRAL_DE_PUBLICACION,
  type CifraPublica,
} from "@/lib/indicadores";
import { indicadoresPublicos } from "@/lib/indicadores-datos";
import { leerSesion } from "@/lib/session";

export const metadata: Metadata = {
  title: "MODO NORTE+ Datos",
  description:
    "Indicadores agregados de MODO NORTE+: comercios adheridos, beneficios y canjes en el Mercado del Norte.",
};

/*
  Lee la base en cada visita. Podría guardarse unos minutos en caché
  (`revalidate`), pero entonces Next la arma al compilar, y el build tiene que
  pasar sin base de datos. Son seis cuentas chicas; las acciones del panel
  municipal ya llaman a `revalidatePath("/datos")` para el día que convenga.
*/
export const dynamic = "force-dynamic";

/**
 * Lo que el documento municipal promete medir y todavía no tiene de dónde
 * salir. Va dicho, sin número: un indicador inventado en un sitio de la
 * Municipalidad es peor que uno que falta.
 */
const PROXIMAMENTE = [
  {
    rotulo: "Satisfacción ciudadana",
    texto:
      "Va a salir de una encuesta breve a los vecinos después de cada canje. Todavía no está en marcha.",
  },
  {
    rotulo: "Necesidades de capacitación",
    texto:
      "Va a salir de un relevamiento a los comercios adheridos. Todavía no está en marcha.",
  },
] as const;

function Indicador({
  rotulo,
  cifra,
  nota,
}: {
  rotulo: string;
  cifra: CifraPublica;
  nota: string;
}) {
  return (
    <>
      <dt className="text-sm text-slate-500">{rotulo}</dt>
      <dd
        className={cn(
          "titulo mt-4 text-tinta-900 tabular-nums",
          // «menos de 5» es una frase, no una cifra: con el cuerpo de los
          // números no entra en la celda.
          cifra.valor === null ? "text-4xl" : "text-6xl",
        )}
      >
        {cifra.texto}
      </dd>
      {/* Un segundo `dd`: adentro de un `dl` no va un párrafo suelto. */}
      <dd className="mt-3 text-sm text-slate-500">{nota}</dd>
    </>
  );
}

/** Un número que es público uno por uno (comercios, cupones): va exacto. */
function exacta(valor: number): CifraPublica {
  return { valor, texto: valor.toLocaleString("es-AR") };
}

export default async function Datos() {
  const ahora = new Date();
  const [indicadores, sesion] = await Promise.all([
    indicadoresPublicos(ahora),
    leerSesion(),
  ]);
  const hayPrograma = indicadores.origen !== "vacio";
  const deEjemplo = indicadores.origen === "ejemplos";

  return (
    <MarcoPlataforma
      seccion="datos"
      volanta="MODO NORTE+ Datos · Indicadores públicos"
      titulo="El pulso del Mercado, en números"
      enfasis={["pulso"]}
      bajada="Indicadores agregados sobre el uso de beneficios y la actividad de los comercios adheridos. La información individual de clientes y negocios se mantiene bajo acceso restringido: acá sólo hay cuentas."
      aviso={deEjemplo ? "numeros-de-ejemplo" : "ninguno"}
    >
      {/* La administración llega acá desde el menú buscando su tablero. */}
      {sesion?.rol === "ADMIN" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-municipal-200 bg-municipal-50 px-6 py-5">
          <p className="text-tinta-900">
            Ésta es la versión pública. En la administración tenés el tablero
            completo, día por día y local por local.
          </p>
          <BotonLink href="/admin/datos">Abrir el tablero</BotonLink>
        </div>
      )}
      {hayPrograma ? (
        <>
          <dl className="grid gap-px overflow-hidden rounded-3xl bg-tinta-900/10 sm:grid-cols-2 lg:grid-cols-4">
            <Revelar className="bg-white p-8">
              <Indicador
                rotulo="Comercios adheridos"
                cifra={exacta(indicadores.comerciosAdheridos)}
                nota="Con el alta aprobada por la Municipalidad."
              />
            </Revelar>
            <Revelar demora={90} className="bg-white p-8">
              <Indicador
                rotulo="Beneficios a la vista"
                cifra={exacta(indicadores.beneficiosALaVista)}
                nota="Los que se pueden pedir hoy."
              />
            </Revelar>
            <Revelar demora={180} className="bg-white p-8">
              <Indicador
                rotulo="Beneficios canjeados"
                cifra={indicadores.canjesTotales}
                nota="Desde que empezó el programa."
              />
            </Revelar>
            <Revelar demora={270} className="bg-white p-8">
              <Indicador
                rotulo="Canjeados en 30 días"
                cifra={indicadores.canjesUltimos30}
                nota="Los últimos 30 días, contando hoy."
              />
            </Revelar>
          </dl>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <Revelar className="rounded-3xl border border-tinta-900/10 bg-white p-8">
              {indicadores.canjesPorRubro.length > 0 ? (
                <Barras
                  titulo="Beneficios canjeados por rubro"
                  unidad="canjes"
                  nota={deEjemplo ? "Datos de ejemplo." : undefined}
                  datos={indicadores.canjesPorRubro.map(({ rubro, canjes }) => ({
                    nombre: RUBROS[rubro],
                    valor: canjes.valor,
                    texto: canjes.texto,
                  }))}
                />
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-tinta-900">
                    Beneficios canjeados por rubro
                  </h3>
                  <p className="mt-6 max-w-md leading-relaxed text-slate-600">
                    Todavía no se canjeó ningún beneficio. Cuando los vecinos
                    empiecen a usarlos, acá se va a ver qué rubros mueven más.
                  </p>
                </>
              )}
            </Revelar>

            <Revelar
              demora={150}
              className="trama-deco flex flex-col rounded-3xl bg-tinta-950 p-8 text-white"
            >
              <p className="volanta text-acento-400">Cómo se leen</p>
              <ul className="mt-8 space-y-4 leading-relaxed text-white/80">
                <li>
                  Un canje cuenta cuando el comercio lo confirma en el
                  mostrador. Los que se anularon no cuentan.
                </li>
                <li>
                  Son sumas: no se publica qué canjeó cada persona ni cuánto
                  mueve cada local.
                </li>
                <li>
                  Cuando una cuenta de canjes tiene de 1 a{" "}
                  {UMBRAL_DE_PUBLICACION - 1} casos se muestra como «
                  {TEXTO_BAJO_EL_UMBRAL}», para que no se pueda deducir de
                  quién son.
                </li>
              </ul>
              <p className="mt-8 text-sm text-white/50">
                Actualizado el {fechaYHora(ahora, ahora)}.
              </p>
            </Revelar>
          </div>
        </>
      ) : (
        <EstadoVacio
          icono={IconoGrafico}
          titulo="Todavía no hay números para mostrar"
          descripcion="MODO NORTE+ está empezando: cuando haya comercios adheridos y los vecinos canjeen beneficios, acá se va a ver cómo viene el programa."
          accion={
            <BotonLink href="/negocios" variante="contorno">
              Sumar un comercio
            </BotonLink>
          }
          className="py-16"
        />
      )}

      <section aria-labelledby="titulo-proximamente" className="mt-6">
        <h2 id="titulo-proximamente" className="volanta text-slate-500">
          Próximamente
        </h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {PROXIMAMENTE.map((indicador) => (
            <div
              key={indicador.rotulo}
              className="rounded-3xl border border-dashed border-tinta-900/20 p-8"
            >
              <p className="text-sm text-slate-500">{indicador.rotulo}</p>
              <p className="titulo mt-4 text-2xl text-slate-400">
                Sin datos todavía
              </p>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
                {indicador.texto}
              </p>
            </div>
          ))}
        </div>
      </section>
    </MarcoPlataforma>
  );
}
