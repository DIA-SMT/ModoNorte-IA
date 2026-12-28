"use client";

import {
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";
import {
  marcasConSigno,
  TIPOS_DE_ATENCION,
  type TramoDeLaSerie,
} from "@/lib/tablero";

/**
 * Los tres colores están elegidos con un validador de daltonismo, no a ojo: el
 * azul y el amarillo son los municipales —el amarillo, oscurecido para que se
 * vea sobre blanco—. Cada cosa conserva el suyo en todo el tablero: las compras
 * son azules cuando se cuentan y también cuando se cuentan los Tucus que
 * dieron.
 */
export const AZUL = "bg-[#0567f2]";
export const AMARILLO = "bg-[#d9a406]";
export const VERDE = "bg-[#0e9f6e]";

const numero = (valor: number) => valor.toLocaleString("es-AR");

interface Serie {
  nombre: string;
  fondo: string;
  /** Se dibuja del cero para abajo: es algo que sale, no que entra. */
  haciaAbajo?: boolean;
}

interface Columna {
  nombre: string;
  corto: string;
  /** Un valor por serie, en el mismo orden. */
  valores: number[];
}

/**
 * Lo que comparten todos los gráficos: el eje, el globo, las flechas del
 * teclado y la tabla con los mismos números en HTML común. Qué se dibuja
 * adentro lo decide cada uno.
 */
function Marco({
  rotulo,
  series,
  columnas,
  marcas,
  porSemana,
  resumen,
  negativos = false,
  children,
}: {
  /** Qué se ve, para lector de pantalla: «Atenciones». */
  rotulo: string;
  /** Las que están a la vista, con el lugar que ocupan en `valores`. */
  series: ReadonlyArray<Serie & { lugar: number }>;
  columnas: Columna[];
  marcas: number[];
  porSemana: boolean;
  /** Lo que dice el globo en grande, si dice algo. */
  resumen?: (columna: Columna) => string | null;
  /** Lo de abajo del cero es una deuda de verdad, y lleva el signo. */
  negativos?: boolean;
  children: (
    altura: (valor: number) => number,
    elegida: number | null,
  ) => ReactNode;
}) {
  const [marcada, setElegida] = useState<number | null>(null);

  const ultima = columnas.length - 1;
  // Al cambiar de período puede quedar marcada una columna que ya no existe.
  const elegida = marcada !== null && marcada <= ultima ? marcada : null;

  const piso = marcas[0] ?? 0;
  const recorrido = (marcas.at(-1) ?? 1) - piso;
  const altura = (valor: number) => ((valor - piso) / recorrido) * 100;

  const cadaCuantas = Math.ceil(columnas.length / 7);
  const activa = elegida === null ? null : (columnas[elegida] ?? null);
  const centro =
    elegida === null ? 0 : ((elegida + 0.5) / columnas.length) * 100;
  const enGrande = activa && resumen ? resumen(activa) : null;

  // El lugar se busca por la posición del puntero y no por la columna que
  // toca: así responde también en el aire de arriba de una columna baja.
  const seguir = (evento: PointerEvent<HTMLDivElement>) => {
    const caja = evento.currentTarget.getBoundingClientRect();
    const parte = (evento.clientX - caja.left) / caja.width;
    setElegida(
      Math.min(ultima, Math.max(0, Math.floor(parte * columnas.length))),
    );
  };

  const conTeclado = (evento: KeyboardEvent<HTMLDivElement>) => {
    const desde = elegida ?? ultima;
    const destino = {
      ArrowLeft: Math.max(0, desde - 1),
      ArrowRight: Math.min(ultima, desde + 1),
      Home: 0,
      End: ultima,
    }[evento.key];
    if (evento.key === "Escape") setElegida(null);
    if (destino === undefined) return;
    evento.preventDefault();
    setElegida(destino);
  };

  return (
    <div>
      <div className="flex gap-3">
        <div
          aria-hidden="true"
          className="relative h-56 w-10 shrink-0 text-right text-xs text-slate-500 tabular-nums sm:h-64"
        >
          {marcas.map((marca) => (
            <span
              key={marca}
              className="absolute right-0 translate-y-1/2 leading-none"
              style={{ bottom: `${altura(marca)}%` }}
            >
              {/* Sin signo cuando abajo del cero va lo que se usó. */}
              {numero(negativos ? marca : Math.abs(marca))}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div
            role="group"
            tabIndex={0}
            aria-label={`${rotulo} por ${porSemana ? "semana" : "día"}. Recorré con las flechas izquierda y derecha.`}
            onPointerMove={seguir}
            onPointerDown={seguir}
            onPointerLeave={() => setElegida(null)}
            onFocus={(evento) => {
              if (evento.currentTarget.matches(":focus-visible")) {
                setElegida((antes) => antes ?? ultima);
              }
            }}
            onBlur={() => setElegida(null)}
            onKeyDown={conTeclado}
            className="relative h-56 touch-pan-y rounded-sm sm:h-64"
          >
            {marcas.map((marca) => (
              <span
                key={marca}
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 h-px",
                  marca === 0 ? "bg-slate-300" : "bg-slate-200/70",
                )}
                style={{ bottom: `${altura(marca)}%` }}
              />
            ))}

            {children(altura, elegida)}

            {activa && (
              <div
                className="pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-2xl bg-tinta-950 px-4 py-3 text-sm text-white shadow-xl"
                // Al costado de la columna, del lado donde hay lugar: encima
                // taparía justo lo que se está mirando.
                style={
                  centro > 50
                    ? { right: `calc(${100 - centro}% + 1.25rem)` }
                    : { left: `calc(${centro}% + 1.25rem)` }
                }
              >
                <p className="text-xs text-white/70 first-letter:uppercase">
                  {activa.nombre}
                </p>
                {enGrande && <p className="mt-1 font-semibold">{enGrande}</p>}
                <ul className="mt-2 space-y-1">
                  {series.map(({ nombre, fondo, lugar }) => (
                    <li key={nombre} className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn("h-0.5 w-3 rounded-full", fondo)}
                      />
                      <span className="font-semibold tabular-nums">
                        {numero(activa.valores[lugar] ?? 0)}
                      </span>
                      <span className="text-white/70">{nombre}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div aria-hidden="true" className="mt-2 flex h-4 text-xs text-slate-500">
            {columnas.map(({ corto }, i) => (
              <span key={`${corto}-${i}`} className="relative flex-1">
                {/* Se cuenta desde el final para que hoy siempre tenga fecha. */}
                {(ultima - i) % cadaCuantas === 0 && (
                  <span
                    className={cn(
                      "absolute whitespace-nowrap",
                      // En el celular entran la mitad de las fechas.
                      ((ultima - i) / cadaCuantas) % 2 === 1 && "hidden sm:inline",
                      i === ultima && columnas.length > 12
                        ? "right-0"
                        : "left-1/2 -translate-x-1/2",
                    )}
                  >
                    {corto}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Para lector de pantalla: lo que dice el globo al moverse. */}
      <p aria-live="polite" className="sr-only">
        {activa &&
          `${activa.nombre}: ${series.map(({ nombre, lugar }) => `${nombre}, ${activa.valores[lugar] ?? 0}`).join("; ")}`}
      </p>

      <details className="mt-5 text-sm">
        <summary className="cursor-pointer font-medium text-municipal-600 hover:text-municipal-700">
          Ver los números en una tabla
        </summary>
        <div className="mt-3 max-h-72 overflow-auto rounded-2xl border border-tinta-900/10">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-papel-100 text-xs text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {porSemana ? "Semana" : "Día"}
                </th>
                {series.map(({ nombre }) => (
                  <th key={nombre} scope="col" className="px-4 py-2.5 text-right font-semibold">
                    {nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-tinta-900/10">
              {columnas.map(({ nombre, valores }) => (
                <tr key={nombre}>
                  <th scope="row" className="px-4 py-2 font-normal first-letter:uppercase">
                    {nombre}
                  </th>
                  {series.map((serie) => (
                    <td key={serie.nombre} className="px-4 py-2 text-right">
                      {numero(valores[serie.lugar] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Una pila de partes, desde el cero hacia arriba o hacia abajo. */
function Pila({
  partes,
  alto,
  cero,
  haciaAbajo = false,
}: {
  partes: Array<{ valor: number; fondo: string }>;
  /** En porcentaje del alto del gráfico. */
  alto: number;
  /** Dónde está el cero, en porcentaje desde abajo. */
  cero: number;
  haciaAbajo?: boolean;
}) {
  return (
    <span
      // El hueco de 2 px entre partes es lo que las separa.
      className={cn(
        "absolute inset-x-px mx-auto flex max-w-6 gap-0.5 overflow-hidden transition-[height,top,bottom] duration-500 ease-suave sm:inset-x-0.5",
        haciaAbajo ? "flex-col rounded-b-[4px]" : "flex-col-reverse rounded-t-[4px]",
      )}
      style={{
        height: `${alto}%`,
        ...(haciaAbajo ? { top: `${100 - cero}%` } : { bottom: `${cero}%` }),
      }}
    >
      {partes.map(
        ({ valor, fondo }) =>
          valor > 0 && (
            <span
              key={fondo}
              className={cn(
                "block min-h-0 basis-0 transition-[flex-grow] duration-500 ease-suave",
                fondo,
              )}
              style={{ flexGrow: valor }}
            />
          ),
      )}
    </span>
  );
}

/**
 * Columnas apiladas, una por día o por semana. La referencia de colores es
 * también un filtro: tocar una serie la saca o la vuelve a poner, y el eje se
 * acomoda a lo que queda.
 */
function Columnas({
  rotulo,
  series,
  columnas,
  porSemana,
  resumen,
}: {
  rotulo: string;
  series: readonly Serie[];
  columnas: Columna[];
  porSemana: boolean;
  resumen: (columna: Columna) => string;
}) {
  const [ocultas, setOcultas] = useState<readonly string[]>([]);

  const aLaVista = series
    .map((serie, lugar) => ({ ...serie, lugar }))
    .filter(({ nombre }) => !ocultas.includes(nombre));

  const partesDe = ({ valores }: Columna, haciaAbajo: boolean) =>
    aLaVista.flatMap((serie) =>
      Boolean(serie.haciaAbajo) === haciaAbajo
        ? [{ valor: valores[serie.lugar] ?? 0, fondo: serie.fondo }]
        : [],
    );
  const alto = (columna: Columna, haciaAbajo: boolean) =>
    partesDe(columna, haciaAbajo).reduce((suma, { valor }) => suma + valor, 0);

  const marcas = marcasConSigno(
    Math.max(0, ...columnas.map((columna) => alto(columna, false))),
    Math.max(0, ...columnas.map((columna) => alto(columna, true))),
  );
  const recorrido = (marcas.at(-1) ?? 1) - (marcas[0] ?? 0);

  const alternar = (nombre: string) =>
    setOcultas((antes) =>
      antes.includes(nombre)
        ? antes.filter((otra) => otra !== nombre)
        : [...antes, nombre],
    );

  return (
    <div>
      <ul className="-mx-2 mb-5 flex flex-wrap gap-1">
        {series.map(({ nombre, fondo }) => {
          const visible = !ocultas.includes(nombre);
          return (
            <li key={nombre}>
              <button
                type="button"
                aria-pressed={visible}
                title={visible ? `Ocultar «${nombre}»` : `Mostrar «${nombre}»`}
                // La última que queda no se puede sacar: un gráfico vacío
                // parece un error.
                disabled={visible && aLaVista.length === 1}
                onClick={() => alternar(nombre)}
                className={cn(
                  "flex min-h-9 items-center gap-2 rounded-full px-2.5 text-sm transition-colors duration-300 enabled:hover:bg-municipal-50",
                  visible ? "text-slate-700" : "text-slate-500 line-through",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2.5 rounded-[3px] transition-colors duration-300",
                    visible ? fondo : "bg-slate-300",
                  )}
                />
                {nombre}
              </button>
            </li>
          );
        })}
      </ul>

      <Marco
        rotulo={rotulo}
        series={aLaVista}
        columnas={columnas}
        marcas={marcas}
        porSemana={porSemana}
        // Con una serie apagada el total no coincidiría con lo que se ve.
        resumen={ocultas.length === 0 ? resumen : undefined}
      >
        {(altura, elegida) => (
          <div aria-hidden="true" className="absolute inset-0 flex">
            {columnas.map((columna, i) => (
              <div
                key={i}
                className={cn(
                  "relative h-full flex-1 rounded-t-md transition-colors duration-150",
                  elegida === i && "bg-municipal-50",
                )}
              >
                {/* Al aparecer, cada columna crece desde el cero. */}
                <div
                  className="absolute inset-0 animate-[llenar_0.6s_cubic-bezier(0.22,1,0.36,1)_both]"
                  style={{
                    transformOrigin: `50% ${100 - altura(0)}%`,
                    animationDelay: `${i * 12}ms`,
                  }}
                >
                  <Pila
                    partes={partesDe(columna, false)}
                    alto={(alto(columna, false) / recorrido) * 100}
                    cero={altura(0)}
                  />
                  <Pila
                    partes={partesDe(columna, true)}
                    alto={(alto(columna, true) / recorrido) * 100}
                    cero={altura(0)}
                    haciaAbajo
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Marco>
    </div>
  );
}

interface Props {
  serie: TramoDeLaSerie[];
  porSemana: boolean;
}

const SERIE_DE_ATENCION = {
  compra: { nombre: "Compras", fondo: AZUL },
  canje: { nombre: "Canjes", fondo: AMARILLO },
  visita: { nombre: "Visitas sin compra", fondo: VERDE },
} as const;

/** Las atenciones de cada día, por tipo. */
export function GraficoDeAtenciones({ serie, porSemana }: Props) {
  return (
    <Columnas
      rotulo="Atenciones"
      porSemana={porSemana}
      series={TIPOS_DE_ATENCION.map((tipo) => SERIE_DE_ATENCION[tipo])}
      columnas={serie.map(({ nombre, corto, cuenta }) => ({
        nombre,
        corto,
        valores: TIPOS_DE_ATENCION.map((tipo) => cuenta[tipo]),
      }))}
      resumen={({ valores }) => {
        const total = valores.reduce((suma, valor) => suma + valor, 0);
        return `${numero(total)} ${total === 1 ? "atención" : "atenciones"}`;
      }}
    />
  );
}

const SERIES_DE_TUCUS: readonly Serie[] = [
  { nombre: "Por compras", fondo: AZUL },
  { nombre: "Por visitas", fondo: VERDE },
  { nombre: "Usados en beneficios", fondo: AMARILLO, haciaAbajo: true },
];

/** Los Tucus de cada día: para arriba los entregados, para abajo los usados. */
export function GraficoDeTucus({ serie, porSemana }: Props) {
  return (
    <Columnas
      rotulo="Tucus entregados y usados"
      porSemana={porSemana}
      series={SERIES_DE_TUCUS}
      columnas={serie.map(({ nombre, corto, tucus }) => ({
        nombre,
        corto,
        valores: [tucus.compras, tucus.visitas, tucus.usados],
      }))}
      resumen={({ valores: [compras = 0, visitas = 0] }) =>
        `${numero(compras + visitas)} entregados`
      }
    />
  );
}

/**
 * Cuántos Tucus había al cerrar cada día. Es una curva y no columnas porque no
 * se suma: es lo mismo, visto en distintos momentos.
 */
export function GraficoDeSaldos({
  serie,
  saldos,
  porSemana,
  nombre,
}: Props & {
  /** Uno por tramo de la serie. */
  saldos: number[];
  /** Qué son: «Tucus en circulación». */
  nombre: string;
}) {
  const columnas = serie.map((tramo, i) => ({
    nombre: tramo.nombre,
    corto: tramo.corto,
    valores: [saldos[i] ?? 0],
  }));
  const marcas = marcasConSigno(
    Math.max(0, ...saldos),
    Math.max(0, ...saldos.map((saldo) => -saldo)),
  );
  const x = (i: number) => ((i + 0.5) / Math.max(1, saldos.length)) * 100;

  return (
    <Marco
      rotulo={nombre}
      series={[{ nombre, fondo: AZUL, lugar: 0 }]}
      columnas={columnas}
      marcas={marcas}
      porSemana={porSemana}
      negativos
    >
      {(altura, elegida) => {
        const linea = saldos
          .map((saldo, i) => `${i ? "L" : "M"}${x(i)} ${100 - altura(saldo)}`)
          .join("");
        const cero = 100 - altura(0);
        // Sin tocar nada se marca el último punto, que es lo que hay hoy.
        const punto = elegida ?? saldos.length - 1;

        return (
          <div aria-hidden="true">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full animate-[descubrir_0.9s_cubic-bezier(0.22,1,0.36,1)_both] overflow-visible"
            >
              <path
                d={`${linea}L${x(saldos.length - 1)} ${cero}L${x(0)} ${cero}Z`}
                className="fill-[#0567f2]/10"
              />
              <path
                d={linea}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-[#0567f2]"
              />
            </svg>
            {elegida !== null && (
              <span
                className="absolute inset-y-0 w-px bg-slate-400"
                style={{ left: `${x(elegida)}%` }}
              />
            )}
            <span
              className={cn(
                "absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white",
                AZUL,
              )}
              style={{
                left: `${x(punto)}%`,
                bottom: `${altura(saldos[punto] ?? 0)}%`,
              }}
            />
          </div>
        );
      }}
    </Marco>
  );
}
