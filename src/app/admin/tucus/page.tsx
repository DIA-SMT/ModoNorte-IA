import type { Metadata } from "next";
import Link from "next/link";

import { ExploradorDeTucus } from "@/components/admin/explorador-de-tucus";
import { GraficoDeSaldos } from "@/components/tablero/graficos";
import {
  ENLACE,
  EncabezadoDePagina,
  MarcaDeEjemplo,
  MarcoDeTabla,
  Seccion,
} from "@/components/admin/piezas";
import {
  Anillo,
  Filtros,
  Indicador,
  SinDatos,
} from "@/components/admin/tablero";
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
import { leerPeriodo, tucusEntregados } from "@/lib/tablero";
import { tableroDeTucus } from "@/lib/tablero-datos";
import { formatearPesos, formatearTucus } from "@/lib/tucus";
import {
  buscarCuentasDeTucus,
  DIAS_DE_AUDITORIA,
  frenosDeTucus,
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

const numero = (valor: number) => valor.toLocaleString("es-AR");

type Parametros = Record<string, string | string[] | undefined>;

/**
 * El tablero y la auditoría de los Tucus: cuántos hay, cómo se mueven, si el
 * registro está entero, qué conviene revisar y cómo suma cada local.
 *
 * El período que se elige arriba vale para los gráficos. Lo que se revisa mira
 * siempre los últimos 30 días y todos los locales: sus reglas están pensadas
 * para eso, y un caso raro no puede depender de qué filtro esté puesto.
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
  const dias = leerPeriodo(primero(parametros.dias));

  const [tablero, frenos, integridad, senales, encontradas] = await Promise.all([
    tableroDeTucus({
      ahora,
      dias,
      origenPedido: primero(parametros.datos),
      quienMira: admin,
    }),
    frenosDeTucus(),
    integridadDelRegistro(admin),
    senalesDeTucus(ahora, admin),
    q ? buscarCuentasDeTucus(q, admin) : Promise.resolve(null),
  ]);

  const haySenales =
    senales.frecuentes.length + senales.cruzadas.length + senales.rafagas.length > 0;

  const { actual, anterior, compras } = tablero;
  const entregados = tucusEntregados(actual);
  const alteradas = integridad.problemas.length;
  const cargas = senales.locales.filter(
    ({ local }) => local.esEjemplo === (tablero.origen === "ejemplo"),
  );
  const maximoDeCargas = Math.max(1, ...cargas.map(({ visitas }) => visitas));

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Tucus"
        bajada="De dónde salió cada Tucu y si se ganó de verdad. Cada movimiento queda en una libreta encadenada que no se puede modificar sin que se note."
      />

      {alteradas > 0 && (
        <Seccion
          titulo={`${alteradas} ${alteradas === 1 ? "cuenta tiene" : "cuentas tienen"} el registro alterado`}
        >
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
        </Seccion>
      )}

      <Filtros ruta={RUTA} dias={dias} tablero={tablero} ahora={ahora} />

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          rotulo="Tucus en circulación"
          valor={tablero.enCirculacion}
          nota={`Hoy, en ${numero(tablero.cuentasConSaldo)} ${tablero.cuentasConSaldo === 1 ? "cuenta" : "cuentas"} con saldo`}
        />
        <Indicador
          rotulo="Tucus entregados"
          valor={entregados}
          antes={tucusEntregados(anterior)}
          nota={`${numero(actual.compras)} por compras · ${numero(actual.visitas)} por visitas`}
        />
        <Indicador
          rotulo="Tucus usados en beneficios"
          valor={actual.usados}
          antes={anterior.usados}
          nota={
            entregados > 0
              ? `De cada 100 entregados, se usaron ${numero(Math.round((actual.usados / entregados) * 100))}`
              : "No se entregaron Tucus en el período"
          }
        />
        <Indicador
          rotulo="Compras con Tucus"
          valor={compras.actual}
          antes={compras.anterior}
          nota={`${formatearPesos(compras.importeCentavos)} en compras · ${numero(tablero.visitas)} visitas`}
        />
      </dl>

      {tablero.locales.length > 0 ? (
        <ExploradorDeTucus
          serie={tablero.serie}
          total={actual}
          locales={tablero.locales}
          porSemana={dias === 84}
        />
      ) : (
        <Seccion titulo="Movimiento de Tucus">
          <SinDatos>
            No se movieron Tucus en este período. Cuando los locales carguen
            compras y visitas, acá se va a ver día por día y local por local.
          </SinDatos>
        </Seccion>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Seccion
          titulo={`Tucus en circulación, ${dias === 84 ? "semana por semana" : "día por día"}`}
          nota={`Los que las personas tenían para usar al cerrar cada ${dias === 84 ? "semana" : "día"}.`}
          className="min-w-0 xl:col-span-2"
        >
          <GraficoDeSaldos
            // Con otro período es otra curva: se dibuja de nuevo.
            key={`${dias}-${tablero.origen}`}
            nombre="Tucus en circulación"
            serie={tablero.serie}
            saldos={tablero.saldos}
            porSemana={dias === 84}
          />
        </Seccion>

        <Seccion titulo={alteradas === 0 ? "El registro está íntegro" : "El registro tiene cambios"}>
          <div className="flex items-center gap-5">
            <Anillo parte={integridad.cuentas - alteradas} todo={integridad.cuentas} />
            <p className="text-sm leading-relaxed text-slate-600">
              {alteradas === 0
                ? "Ningún movimiento fue cambiado, borrado ni agregado por fuera de la aplicación."
                : `${numero(integridad.cuentas - alteradas)} de ${numero(integridad.cuentas)} cuentas están en orden. Las otras están arriba.`}
            </p>
          </div>
          <dl className="mt-6 space-y-3 text-sm">
            {[
              ["Movimientos verificados", integridad.renglones] as const,
              ["Cuentas verificadas", integridad.cuentas] as const,
              ["Cuentas congeladas", frenos.cuentasCongeladas] as const,
              ["Locales con las cargas en pausa", frenos.localesEnPausa] as const,
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="flex justify-between gap-4">
                <dt className="text-slate-600">{rotulo}</dt>
                <dd className="font-medium text-tinta-900 tabular-nums">{numero(valor)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 border-t border-tinta-900/10 pt-4 text-xs leading-relaxed text-slate-500">
            Se controla que cada movimiento coincida con su huella, que no falte
            ni sobre ninguno y que cada saldo sea la suma de su libreta.
            {integridad.parcial &&
              " Hay más movimientos de los que se verifican de una vez: el resto se verifica en la ficha de cada cuenta."}
          </p>
        </Seccion>
      </div>

      <section
        aria-labelledby="titulo-senales"
        className="rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-7"
      >
        <p className="volanta text-slate-500">Para revisar</p>
        <h2 id="titulo-senales" className="titulo mt-3 text-xl text-tinta-900">
          {haySenales ? "Casos que conviene mirar" : "Nada llama la atención"}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Tres reglas fijas sobre las cargas de los últimos {DIAS_DE_AUDITORIA}{" "}
          días: un vecino con {MINIMO_DE_VISITAS_FRECUENTES} o más cargas en un
          mismo local, dueños de locales que se sumaron cargas entre ellos (
          {MINIMO_DE_VISITAS_CRUZADAS} o más en cada sentido) y locales con{" "}
          {MINIMO_DE_RAFAGA} o más cargas en {VENTANA_DE_RAFAGA / 60_000}{" "}
          minutos. Que un caso aparezca no quiere decir que haya algo mal: es por
          dónde empezar a mirar. Como los Tucus de un local sólo sirven en ese
          local, lo que se carga de más lo paga el propio local; igual conviene
          revisar quién le carga a quién.
          {senales.parcial &&
            " Hubo más cargas de las que se analizan de una vez: se miraron las más recientes."}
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
                      : {caso.cantidad} cargas ({Math.round(caso.proporcion * 100)} %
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
                  Muchas cargas en pocos minutos
                </h3>
                <ul className="mt-2 divide-y divide-tinta-900/10">
                  {senales.rafagas.map((caso) => (
                    <li key={caso.local.id} className="py-2.5 text-sm text-slate-700">
                      <Link href={`${RUTA}/locales/${caso.local.id}`} className={ENLACE}>
                        {caso.local.nombre}
                      </Link>
                      : {caso.cantidad} cargas entre el {fechaYHora(caso.desde, ahora)} y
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
          Cargas por local, últimos {DIAS_DE_AUDITORIA} días
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          Muchas cargas con pocos vecinos distintos es el patrón de «siempre los
          mismos». Repetidores son los vecinos con {VISITAS_PARA_REPETIDOR} o más
          cargas en ese local.
        </p>
        {cargas.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay cargas en el período.</p>
        ) : (
          <MarcoDeTabla>
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Local</Th>
                  <Th className="text-right">Cargas</Th>
                  <Th className="text-right">Vecinos distintos</Th>
                  <Th className="text-right">Repetidores</Th>
                  <Th className="text-right">Anuladas</Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {cargas.map((fila) => (
                  <TablaFila key={fila.local.id}>
                    <Td>
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`${RUTA}/locales/${fila.local.id}`} className={ENLACE}>
                          {fila.local.nombre}
                        </Link>
                        {fila.local.esEjemplo && <MarcaDeEjemplo />}
                        {fila.local.visitasBloqueadas && (
                          <Badge tono="rojo" tamanio="sm">
                            En pausa
                          </Badge>
                        )}
                      </span>
                    </Td>
                    <Td className="tabular-nums">
                      <span className="flex min-w-40 items-center gap-3">
                        <span aria-hidden="true" className="h-2 flex-1">
                          <span
                            className="block h-full rounded-r-[4px] bg-municipal-500"
                            style={{ width: `${(fila.visitas / maximoDeCargas) * 100}%` }}
                          />
                        </span>
                        <span className="w-10 text-right font-medium text-tinta-900">
                          {numero(fila.visitas)}
                        </span>
                      </span>
                    </Td>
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
