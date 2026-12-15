import type { Metadata } from "next";
import Link from "next/link";

import {
  Cifra,
  ENLACE,
  EncabezadoDePagina,
  GrillaDeCifras,
  MarcaDeEjemplo,
  MarcoDeTabla,
  Seccion,
} from "@/components/admin/piezas";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import { Entrada } from "@/components/ui/campo";
import {
  Tabla,
  TablaCabecera,
  TablaCuerpo,
  TablaFila,
  Td,
  Th,
} from "@/components/ui/tabla";
import { adminActual } from "@/lib/admin-datos";
import { fechaYHora } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { formatearTucus, MADURACION_DE_VISITA } from "@/lib/tucus";
import {
  buscarCuentasDeTucus,
  cifrasDeTucus,
  DIAS_DE_AUDITORIA,
  integridadDelRegistro,
  senalesDeTucus,
} from "@/lib/tucus-auditoria";
import { textoDeVerificacion } from "@/lib/tucus-huella";
import {
  MINIMO_DE_RAFAGA,
  MINIMO_DE_VISITAS_CRUZADAS,
  MINIMO_DE_VISITAS_FRECUENTES,
  VENTANA_DE_RAFAGA,
  VISITAS_PARA_REPETIDOR,
} from "@/lib/tucus-senales";

export const metadata: Metadata = { title: "Tucus" };

const RUTA = "/admin/tucus";

type Parametros = Record<string, string | string[] | undefined>;

/**
 * La auditoría de los Tucus: cuántos hay, si el registro está entero, qué
 * conviene revisar y cómo suma cada local.
 *
 * Desde acá se entra a la ficha de una cuenta (de dónde salió cada Tucu) y a
 * la de un local (cada visita que sumó). Las decisiones —congelar, revertir,
 * bloquear— están en esas fichas.
 */
export default async function TucusDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  const ahora = new Date();
  const q = (primero(parametros.q) ?? "").trim();

  const [cifras, integridad, senales, encontradas] = await Promise.all([
    cifrasDeTucus(ahora),
    integridadDelRegistro(admin),
    senalesDeTucus(ahora, admin),
    q ? buscarCuentasDeTucus(q, admin) : Promise.resolve(null),
  ]);

  const haySenales =
    senales.frecuentes.length + senales.cruzadas.length + senales.rafagas.length > 0;
  const horasDeMaduracion = MADURACION_DE_VISITA / (60 * 60 * 1000);

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Tucus"
        bajada="De dónde salió cada Tucu y si se ganó de verdad. Cada movimiento queda en una libreta encadenada que no se puede modificar sin que se note."
      />

      <GrillaDeCifras className="sm:grid-cols-2 lg:grid-cols-3">
        <Cifra
          rotulo="Tucus en circulación"
          valor={cifras.enCirculacion}
          nota={`${cifras.cuentasConTucus.toLocaleString("es-AR")} cuentas con saldo`}
        />
        <Cifra
          rotulo="Madurando"
          valor={cifras.madurando}
          nota={`Visitas de las últimas ${horasDeMaduracion} horas: todavía no se pueden gastar.`}
        />
        <Cifra
          rotulo={`Visitas en ${DIAS_DE_AUDITORIA} días`}
          valor={cifras.visitasDelPeriodo}
          nota={`${cifras.cuentasCongeladas} cuentas congeladas · ${cifras.localesBloqueados} locales bloqueados`}
        />
      </GrillaDeCifras>

      <Seccion
        titulo={
          integridad.problemas.length === 0
            ? "El registro está íntegro"
            : `${integridad.problemas.length} ${integridad.problemas.length === 1 ? "cuenta tiene" : "cuentas tienen"} el registro alterado`
        }
        nota={`Se verificaron ${integridad.renglones.toLocaleString("es-AR")} movimientos de ${integridad.cuentas.toLocaleString("es-AR")} cuentas: que cada uno coincida con su huella, que no falte ni sobre ninguno y que cada saldo sea la suma de su libreta.${integridad.parcial ? " Hay más movimientos de los que se verifican de una vez: el resto se verifica en la ficha de cada cuenta." : ""}`}
      >
        {integridad.problemas.length === 0 ? (
          <p className="text-sm leading-relaxed text-slate-600">
            Ningún movimiento fue cambiado, borrado ni agregado por fuera de la
            aplicación. Los Tucus de cada cuenta salieron de donde dice su
            libreta.
          </p>
        ) : (
          <>
            <Alerta tipo="error" titulo="Alguien modificó la base por fuera de la aplicación">
              Estas cuentas tienen movimientos o saldos que la aplicación no
              escribió. Congelalas y revisá los respaldos de la base.
            </Alerta>
            <ul className="mt-4 divide-y divide-tinta-900/10">
              {integridad.problemas.map((problema) => (
                <li key={problema.usuarioId} className="py-2.5 text-sm text-slate-700">
                  <Link href={`${RUTA}/cuentas/${problema.usuarioId}`} className={ENLACE}>
                    {problema.nombre}
                  </Link>
                  : {textoDeVerificacion(problema.resultado, problema.saldo)}
                </li>
              ))}
            </ul>
          </>
        )}
      </Seccion>

      <section
        aria-labelledby="titulo-senales"
        className="rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-7"
      >
        <p className="volanta text-slate-500">Para revisar</p>
        <h2 id="titulo-senales" className="titulo mt-3 text-xl text-tinta-900">
          {haySenales ? "Casos que conviene mirar" : "Nada llama la atención"}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Tres reglas fijas sobre las visitas de los últimos {DIAS_DE_AUDITORIA}{" "}
          días: un vecino con {MINIMO_DE_VISITAS_FRECUENTES} o más visitas en un
          mismo local, dueños de locales que se sumaron visitas entre ellos (
          {MINIMO_DE_VISITAS_CRUZADAS} o más en cada sentido) y locales con{" "}
          {MINIMO_DE_RAFAGA} o más visitas en {VENTANA_DE_RAFAGA / 60_000}{" "}
          minutos. Que un caso aparezca no quiere decir que haya algo mal: es por
          dónde empezar a mirar. Los Tucus de una visita tardan{" "}
          {horasDeMaduracion} horas en poder gastarse, para que haya tiempo de
          revertirla.
          {senales.parcial &&
            " Hubo más visitas de las que se analizan de una vez: se miraron las más recientes."}
        </p>

        {haySenales && (
          <div className="mt-5 grid gap-6 lg:grid-cols-3">
            {senales.frecuentes.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-tinta-900">
                  Siempre en el mismo local
                </h3>
                <ul className="mt-2 divide-y divide-tinta-900/10">
                  {senales.frecuentes.map((caso) => (
                    <li
                      key={`${caso.vecino.id}-${caso.local.id}`}
                      className="py-2.5 text-sm text-slate-700"
                    >
                      <Link href={`${RUTA}/cuentas/${caso.vecino.id}`} className={ENLACE}>
                        {caso.vecino.nombre}
                      </Link>{" "}
                      en{" "}
                      <Link href={`${RUTA}/locales/${caso.local.id}`} className={ENLACE}>
                        {caso.local.nombre}
                      </Link>
                      : {caso.cantidad} visitas ({Math.round(caso.proporcion * 100)} %
                      de las suyas).
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {senales.cruzadas.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-tinta-900">
                  Dueños que se suman entre ellos
                </h3>
                <ul className="mt-2 divide-y divide-tinta-900/10">
                  {senales.cruzadas.map((caso) => (
                    <li
                      key={`${caso.uno.local.id}-${caso.otro.local.id}`}
                      className="py-2.5 text-sm text-slate-700"
                    >
                      El dueño de{" "}
                      <Link href={`${RUTA}/locales/${caso.uno.local.id}`} className={ENLACE}>
                        {caso.uno.local.nombre}
                      </Link>{" "}
                      sumó {caso.uno.visitas} en{" "}
                      <Link href={`${RUTA}/locales/${caso.otro.local.id}`} className={ENLACE}>
                        {caso.otro.local.nombre}
                      </Link>
                      , y el de ese local {caso.otro.visitas} en el primero.
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {senales.rafagas.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-tinta-900">
                  Muchas visitas en pocos minutos
                </h3>
                <ul className="mt-2 divide-y divide-tinta-900/10">
                  {senales.rafagas.map((caso) => (
                    <li key={caso.local.id} className="py-2.5 text-sm text-slate-700">
                      <Link href={`${RUTA}/locales/${caso.local.id}`} className={ENLACE}>
                        {caso.local.nombre}
                      </Link>
                      : {caso.cantidad} visitas entre el {fechaYHora(caso.desde, ahora)} y
                      el {fechaYHora(caso.hasta, ahora)}.
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      <Seccion
        titulo="Buscar una cuenta"
        nota="Por nombre, correo o documento. La ficha muestra de dónde salió cada uno de sus Tucus."
      >
        <form method="get" action={RUTA} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="q" className="sr-only">
            Nombre, correo o documento
          </label>
          <Entrada
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Nombre, correo o documento"
            className="sm:max-w-md"
          />
          <button type="submit" className={estilosBoton("primario", "md")}>
            Buscar
          </button>
        </form>

        {encontradas && (
          <div className="mt-4">
            {encontradas.length === 0 ? (
              <p className="text-sm text-slate-500">No encontramos cuentas con «{q}».</p>
            ) : (
              <ul className="divide-y divide-tinta-900/10">
                {encontradas.map((cuenta) => (
                  <li
                    key={cuenta.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <Link href={`${RUTA}/cuentas/${cuenta.id}`} className={ENLACE}>
                      {cuenta.nombre}
                    </Link>
                    <span className="flex items-center gap-2 text-slate-600">
                      {cuenta.congelada && (
                        <Badge tono="rojo" tamanio="sm">
                          Congelada
                        </Badge>
                      )}
                      {formatearTucus(cuenta.saldo)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Seccion>

      <div className="space-y-3">
        <h2 className="titulo text-xl text-tinta-900">
          Visitas por local, últimos {DIAS_DE_AUDITORIA} días
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          Muchas visitas con pocos vecinos distintos es el patrón de «siempre los
          mismos». Repetidores son los vecinos con {VISITAS_PARA_REPETIDOR} o más
          visitas en ese local.
        </p>
        {senales.locales.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay visitas en el período.</p>
        ) : (
          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Local</Th>
                  <Th className="text-right">Visitas</Th>
                  <Th className="text-right">Vecinos distintos</Th>
                  <Th className="text-right">Repetidores</Th>
                  <Th className="text-right">Anuladas</Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {senales.locales.map((fila) => (
                  <TablaFila key={fila.local.id}>
                    <Td>
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`${RUTA}/locales/${fila.local.id}`} className={ENLACE}>
                          {fila.local.nombre}
                        </Link>
                        {fila.local.esEjemplo && <MarcaDeEjemplo />}
                        {fila.local.visitasBloqueadas && (
                          <Badge tono="rojo" tamanio="sm">
                            Bloqueado
                          </Badge>
                        )}
                      </span>
                    </Td>
                    <Td className="text-right tabular-nums">{fila.visitas}</Td>
                    <Td className="text-right tabular-nums">{fila.vecinos}</Td>
                    <Td className="text-right tabular-nums">{fila.repetidores}</Td>
                    <Td className="text-right tabular-nums">{fila.anuladas}</Td>
                  </TablaFila>
                ))}
              </TablaCuerpo>
            </Tabla>
          </MarcoDeTabla>
        )}
      </div>
    </div>
  );
}
