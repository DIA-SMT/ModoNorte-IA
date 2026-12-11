import type { Metadata } from "next";
import Link from "next/link";

import {
  Cifra,
  ENLACE,
  EncabezadoDePagina,
  GrillaDeCifras,
} from "@/components/admin/piezas";
import { Alerta } from "@/components/ui/alerta";
import { BotonLink } from "@/components/ui/boton";
import { adminActual, resumenMunicipal } from "@/lib/admin-datos";

export const metadata: Metadata = { title: "Resumen" };

/**
 * La portada del panel municipal.
 *
 * Primero lo que pide una decisión —las altas que esperan— y después los
 * números del programa. Los números de acá cuentan **todo** lo que hay en la
 * base, también los comercios de ejemplo: es la herramienta de trabajo y tiene
 * que coincidir con los listados. Si lo único que hay son ejemplos, lo dice.
 */
export default async function ResumenDeAdmin() {
  await adminActual();
  const resumen = await resumenMunicipal(new Date());

  const soloEjemplos =
    resumen.aprobados > 0 && resumen.aprobadosDeEjemplo === resumen.aprobados;
  const reales = resumen.aprobados - resumen.aprobadosDeEjemplo;

  return (
    <div className="space-y-8">
      <EncabezadoDePagina
        titulo="Resumen"
        bajada="Lo que espera una decisión y cómo viene el programa."
      />

      {resumen.pendientes > 0 ? (
        <section
          aria-labelledby="titulo-pendientes"
          className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-acento-500 bg-acento-50 p-6 sm:p-8"
        >
          <div className="min-w-0">
            <p className="volanta text-slate-600">Para revisar</p>
            <h2
              id="titulo-pendientes"
              className="titulo mt-3 text-2xl text-tinta-900 sm:text-3xl"
            >
              {resumen.pendientes === 1
                ? "1 alta espera revisión"
                : `${resumen.pendientes} altas esperan revisión`}
            </h2>
            <p className="mt-2 max-w-xl leading-relaxed text-slate-700">
              Hasta que alguien las apruebe, esos locales no aparecen en el
              directorio ni pueden publicar cupones.
            </p>
          </div>
          <BotonLink href="/admin/comercios?estado=PENDIENTE" tamanio="lg">
            Revisar altas
          </BotonLink>
        </section>
      ) : (
        <section className="rounded-3xl border border-tinta-900/10 bg-white p-6 sm:p-8">
          <p className="volanta text-slate-500">Para revisar</p>
          <h2 className="titulo mt-3 text-2xl text-tinta-900">
            No hay altas pendientes
          </h2>
          <p className="mt-2 text-slate-600">
            Cuando un comercio pida sumarse, va a aparecer acá.
          </p>
        </section>
      )}

      {soloEjemplos && (
        <Alerta tipo="advertencia" titulo="Todo lo que hay son datos de ejemplo">
          Los {resumen.aprobados} comercios aprobados son de demostración, y los
          números de abajo salen de ellos. Todavía no hay ningún comercio real
          adherido.
        </Alerta>
      )}

      <section aria-labelledby="titulo-programa">
        <h2 id="titulo-programa" className="volanta text-slate-500">
          El programa, hoy
        </h2>
        <GrillaDeCifras className="mt-4 sm:grid-cols-2 lg:grid-cols-5">
          <Cifra
            rotulo="Comercios aprobados"
            valor={resumen.aprobados}
            nota={
              resumen.aprobadosDeEjemplo > 0 && !soloEjemplos
                ? `${reales} reales y ${resumen.aprobadosDeEjemplo} de ejemplo.`
                : undefined
            }
          />
          <Cifra
            rotulo="Cupones a la vista"
            valor={resumen.cuponesALaVista}
            nota={
              resumen.pausasMunicipales > 0 ? (
                <Link
                  href="/admin/cupones?estado=PAUSADO"
                  className={ENLACE}
                >
                  {resumen.pausasMunicipales === 1
                    ? "1 con pausa municipal"
                    : `${resumen.pausasMunicipales} con pausa municipal`}
                </Link>
              ) : (
                "Los que un vecino puede pedir ahora."
              )
            }
          />
          <Cifra rotulo="Canjes, últimos 7 días" valor={resumen.canjes7} />
          <Cifra rotulo="Canjes, últimos 30 días" valor={resumen.canjes30} />
          <Cifra
            rotulo="Vecinos que canjearon"
            valor={resumen.vecinosQueCanjearon}
            nota="Al menos una vez."
          />
        </GrillaDeCifras>
        <p className="mt-3 text-sm text-slate-500">
          Los canjes anulados no cuentan. Los mismos indicadores, sin datos de
          personas ni de locales, son públicos en{" "}
          <Link href="/datos" className={ENLACE}>
            Datos
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
