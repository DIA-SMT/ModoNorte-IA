import type { Metadata } from "next";
import Link from "next/link";

import { GraficoDeAtenciones, GraficoDeTucus } from "@/components/tablero/graficos";
import { ENLACE, EncabezadoDePagina, Seccion } from "@/components/admin/piezas";
import {
  CifrasDeTucus,
  Indicador,
  Locales,
  MovimientosDeTucus,
  PastillaDeEjemplo,
  SinDatos,
} from "@/components/admin/tablero";
import { IconoFlechaDerecha } from "@/components/ui/iconos";
import { adminActual, pendientesDeComercios } from "@/lib/admin-datos";
import { cn } from "@/lib/cn";
import { fechaYHora } from "@/lib/fechas";
import { contarPostulacionesPendientes } from "@/lib/postulaciones-datos";
import { contarCambiosEsperando } from "@/lib/revision-datos";
import { PERIODO_INICIAL, totalDe, tucusEntregados } from "@/lib/tablero";
import { datosDelTablero } from "@/lib/tablero-datos";
import { formatearPesos } from "@/lib/tucus";

export const metadata: Metadata = { title: "Resumen" };

const LOCALES_A_LA_VISTA = 5;

const numero = (valor: number) => valor.toLocaleString("es-AR");

/** Algo que espera una decisión. En amarillo si hay; apagado si está al día. */
function Pendiente({
  href,
  cuantos,
  uno,
  varios,
  nota,
}: {
  href: string;
  cuantos: number;
  uno: string;
  varios: string;
  nota: string;
}) {
  const hay = cuantos > 0;

  return (
    <li>
      <Link
        href={href}
        className={cn(
          "group flex h-full items-center gap-4 rounded-3xl border p-5 transition-colors duration-300",
          hay
            ? "border-acento-500 bg-acento-50 hover:bg-acento-100"
            : "border-tinta-900/10 bg-white hover:border-tinta-900/25",
        )}
      >
        <span
          className={cn(
            "titulo min-w-8 text-4xl",
            hay ? "text-tinta-900" : "text-slate-400",
          )}
        >
          {numero(cuantos)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-tinta-900">
            {cuantos === 1 ? uno : varios}
          </span>
          <span className="block text-sm text-slate-600">
            {hay ? nota : "Estás al día."}
          </span>
        </span>
        <IconoFlechaDerecha className="size-5 shrink-0 text-slate-400 transition-transform duration-300 group-hover:translate-x-1" />
      </Link>
    </li>
  );
}

/**
 * La portada del panel municipal: un tablero.
 *
 * Primero lo que pide una decisión y después cómo viene el programa en los
 * últimos 30 días. Los números salen de la misma consulta que Datos, así que
 * no pueden decir otra cosa; allá se cambia el período y está el detalle.
 */
export default async function ResumenDeAdmin() {
  const admin = await adminActual();
  const ahora = new Date();
  const [{ altas, pausasMunicipales }, cambios, postulaciones, tablero] =
    await Promise.all([
      pendientesDeComercios(),
      contarCambiosEsperando(admin),
      contarPostulacionesPendientes(admin),
      datosDelTablero({
        ahora,
        dias: PERIODO_INICIAL,
        origenPedido: undefined,
        quienMira: admin,
      }),
    ]);

  const { atenciones, personas, tucus } = tablero;
  const entregados = tucusEntregados(tucus.actual);

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Resumen"
        bajada="Lo que espera una decisión y cómo viene el programa."
      />

      <section aria-labelledby="titulo-pendientes">
        <h2 id="titulo-pendientes" className="volanta text-slate-500">
          Para revisar
        </h2>
        <ul className="mt-4 grid gap-4 lg:grid-cols-3">
          <Pendiente
            href="/admin/postulaciones"
            cuantos={postulaciones}
            uno="Postulación"
            varios="Postulaciones"
            nota="Quieren sumar su local."
          />
          <Pendiente
            href="/admin/comercios?estado=PENDIENTE"
            cuantos={altas}
            uno="Alta de comercio"
            varios="Altas de comercios"
            nota="Todavía no aparecen en el directorio."
          />
          <Pendiente
            href="/admin/revisiones"
            cuantos={cambios}
            uno="Cambio de ficha"
            varios="Cambios de ficha"
            nota="De locales ya aprobados."
          />
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-3 pt-4">
        <h2 className="volanta mr-2 text-slate-500">Últimos 30 días</h2>
        {tablero.origen === "ejemplo" && <PastillaDeEjemplo />}
        <p className="text-sm text-slate-500 lg:ml-auto">
          Actualizado el {fechaYHora(ahora, ahora)} ·{" "}
          <Link href="/admin/datos" className={ENLACE}>
            Cambiar el período
          </Link>
        </p>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          rotulo="Compras con Tucus"
          valor={atenciones.actual.compra}
          antes={atenciones.anterior.compra}
          nota={`${formatearPesos(tablero.importeCentavos)} en compras`}
        />
        <Indicador
          rotulo="Tucus entregados"
          valor={entregados}
          antes={tucusEntregados(tucus.anterior)}
          nota={`${numero(tucus.actual.usados)} usados en beneficios`}
        />
        <Indicador
          rotulo="Beneficios canjeados"
          valor={atenciones.actual.canje}
          antes={atenciones.anterior.canje}
          nota={
            <>
              {numero(tablero.beneficiosALaVista)} a la vista hoy
              {pausasMunicipales > 0 && (
                <>
                  {" · "}
                  <Link href="/admin/cupones?estado=PAUSADO" className={ENLACE}>
                    {numero(pausasMunicipales)} con pausa municipal
                  </Link>
                </>
              )}
            </>
          }
        />
        <Indicador
          rotulo="Personas que participaron"
          valor={personas.actual}
          antes={personas.anterior}
          nota={`En ${numero(tablero.localesConMovimiento)} de ${numero(tablero.localesAdheridos)} locales adheridos`}
        />
      </dl>

      <div className="grid gap-4 xl:grid-cols-3">
        <Seccion
          titulo="Tucus por día"
          nota="Para arriba, los que entregaron los locales. Para abajo, los que se usaron para pagar beneficios."
          className="min-w-0 xl:col-span-2"
        >
          {entregados + tucus.actual.usados > 0 ? (
            <GraficoDeTucus serie={tablero.serie} porSemana={false} />
          ) : (
            <SinDatos>
              Todavía no se movieron Tucus. Cuando los locales carguen compras y
              visitas, acá se va a ver día por día.
            </SinDatos>
          )}
        </Seccion>

        <Seccion titulo="Tucus">
          <CifrasDeTucus tucus={tucus} />
        </Seccion>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Seccion
          titulo="Movimiento por día"
          nota="Cada vez que un local atendió a alguien en el mostrador."
          className="min-w-0 xl:col-span-2"
        >
          {totalDe(atenciones.actual) > 0 ? (
            <GraficoDeAtenciones serie={tablero.serie} porSemana={false} />
          ) : (
            <SinDatos>No hubo movimiento en los últimos 30 días.</SinDatos>
          )}
        </Seccion>

        <Seccion titulo="Últimos movimientos de Tucus" className="min-w-0">
          {tucus.movimientos.length > 0 ? (
            <MovimientosDeTucus movimientos={tucus.movimientos} ahora={ahora} />
          ) : (
            <SinDatos>Todavía no hay movimientos.</SinDatos>
          )}
        </Seccion>
      </div>

      <Seccion titulo="Locales con más movimiento">
        {tablero.locales.length > 0 ? (
          <Locales locales={tablero.locales.slice(0, LOCALES_A_LA_VISTA)} />
        ) : (
          <SinDatos>Ningún local tuvo movimiento en los últimos 30 días.</SinDatos>
        )}
        <p className="mt-5 text-sm">
          <Link href="/admin/datos" className={ENLACE}>
            Ver todos los datos
          </Link>
        </p>
      </Seccion>
    </div>
  );
}
