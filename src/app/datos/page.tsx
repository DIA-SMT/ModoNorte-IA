import type { Metadata } from "next";

import { Revelar } from "@/components/movimiento/revelar";
import { Barras } from "@/components/plataforma/barras";
import { MarcoPlataforma } from "@/components/plataforma/marco";
import { INDICADORES, MOVIMIENTO_POR_RUBRO } from "@/lib/ejemplos";

export const metadata: Metadata = { title: "MODO NORTE+ Datos" };

export default function Datos() {
  return (
    <MarcoPlataforma
      seccion="datos"
      volanta="MODO NORTE+ Datos · Para la gestión municipal"
      titulo="El pulso del Mercado, en números"
      enfasis={["pulso"]}
      bajada="Un tablero de indicadores agregados para evaluar el uso de beneficios, la actividad de los comercios, la satisfacción ciudadana y las necesidades de capacitación. La información individual de clientes y negocios se mantiene bajo acceso restringido."
    >
      <dl className="grid gap-px overflow-hidden rounded-3xl bg-tinta-900/10 sm:grid-cols-2 lg:grid-cols-4">
        {INDICADORES.map((ind, i) => (
          <Revelar key={ind.rotulo} demora={i * 90} className="bg-white p-8">
            <dt className="text-sm text-slate-500">{ind.rotulo}</dt>
            <dd className="titulo mt-4 text-6xl text-tinta-900 tabular-nums">
              {ind.valor.toLocaleString("es-AR")}
              <span className="text-2xl text-slate-400">{ind.sufijo}</span>
            </dd>
          </Revelar>
        ))}
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Revelar className="rounded-3xl border border-tinta-900/10 bg-white p-8">
          <Barras
            titulo="Beneficios canjeados por rubro"
            unidad="canjes"
            datos={MOVIMIENTO_POR_RUBRO.map((d) => ({
              nombre: d.rubro,
              valor: d.canjes,
            }))}
          />
        </Revelar>
        <Revelar
          demora={150}
          className="trama-deco flex flex-col justify-between rounded-3xl bg-tinta-950 p-8 text-white"
        >
          <p className="volanta text-acento-400">Lectura de la IA</p>
          <p className="titulo mt-10 text-3xl leading-tight">
            La gastronomía concentra casi la mitad del movimiento. Los rubros
            de servicios y hogar son los que más margen tienen para{" "}
            <span className="italic">crecer</span>.
          </p>
          <p className="mt-8 text-sm text-white/50">
            Resumen generado a partir de los datos de ejemplo.
          </p>
        </Revelar>
      </div>
    </MarcoPlataforma>
  );
}
