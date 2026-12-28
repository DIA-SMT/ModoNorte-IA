import Link from "next/link";
import type { ReactNode } from "react";

import { NumeroVivo } from "@/components/admin/numero-vivo";
import { ENLACE } from "@/components/admin/piezas";
import { cn } from "@/lib/cn";
import { RUBROS } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import {
  DIAS_DE_LA_SEMANA,
  nivelDeCalor,
  PERIODOS,
  tucusEntregados,
  variacion,
  type DiasDelPeriodo,
  type MapaDeHorarios,
  type OrigenDelTablero,
} from "@/lib/tablero";
import type { Tablero } from "@/lib/tablero-datos";
import { conSigno, formatearTucus, textoDelMovimiento } from "@/lib/tucus";

/**
 * Las tarjetas del tablero, que comparten el Resumen y Datos. Son de servidor;
 * los gráficos que responden al puntero están en `graficos.tsx`.
 */

const numero = (valor: number) => valor.toLocaleString("es-AR");
const porciento = (parte: number, todo: number) =>
  todo > 0 ? Math.round((parte / todo) * 100) : 0;

/** La pastilla que avisa que los números no son de comercios reales. */
export function PastillaDeEjemplo() {
  return (
    <p className="rounded-full border border-acento-500 bg-acento-100 px-4 py-2 text-sm text-tinta-900">
      <strong className="font-semibold">Datos de ejemplo.</strong> No son
      comercios reales.
    </p>
  );
}

/** Un grupo de opciones excluyentes. Son enlaces: el estado es la URL. */
function Opciones({
  rotulo,
  opciones,
}: {
  rotulo: string;
  opciones: Array<{ href: string; texto: string; actual: boolean }>;
}) {
  return (
    <nav aria-label={rotulo}>
      <ul className="flex rounded-full border border-tinta-900/10 bg-white p-1">
        {opciones.map(({ href, texto, actual }) => (
          <li key={href}>
            <Link
              href={href}
              scroll={false}
              aria-current={actual ? "true" : undefined}
              className={cn(
                "block rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-300",
                actual
                  ? "bg-tinta-900 text-white"
                  : "text-slate-600 hover:text-tinta-900",
              )}
            >
              {texto}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** El período, de qué locales y a qué hora: lo que vale para todo un tablero. */
export function Filtros({
  ruta,
  dias,
  tablero: { origen, puedeElegirOrigen },
  ahora,
}: {
  ruta: string;
  dias: DiasDelPeriodo;
  tablero: { origen: OrigenDelTablero; puedeElegirOrigen: boolean };
  ahora: Date;
}) {
  const hacia = (otros: DiasDelPeriodo, cual: OrigenDelTablero) =>
    `${ruta}?dias=${otros}${cual === "ejemplo" ? "&datos=ejemplo" : ""}`;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Opciones
        rotulo="Período"
        opciones={PERIODOS.map((periodo) => ({
          href: hacia(periodo.dias, origen),
          texto: periodo.etiqueta,
          actual: periodo.dias === dias,
        }))}
      />
      {puedeElegirOrigen && (
        <Opciones
          rotulo="De qué locales"
          opciones={(["reales", "ejemplo"] as const).map((cual) => ({
            href: hacia(dias, cual),
            texto: cual === "reales" ? "Locales reales" : "De ejemplo",
            actual: cual === origen,
          }))}
        />
      )}
      {origen === "ejemplo" && <PastillaDeEjemplo />}
      <p className="text-sm text-slate-500 lg:ml-auto">
        Actualizado el {fechaYHora(ahora, ahora)}
      </p>
    </div>
  );
}

/** Un indicador con su comparación contra el período anterior. */
export function Indicador({
  rotulo,
  valor,
  antes,
  nota,
  children,
}: {
  rotulo: string;
  valor: number;
  /** El mismo número en el período anterior, si se compara. */
  antes?: number;
  nota: ReactNode;
  children?: ReactNode;
}) {
  const cambio = antes === undefined ? null : variacion(valor, antes);

  return (
    <div className="flex flex-col rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-6">
      <dt className="text-sm text-slate-600">{rotulo}</dt>
      <dd className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="titulo text-4xl text-tinta-900 sm:text-5xl">
          <NumeroVivo valor={valor} />
        </span>
        {cambio && (
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
              cambio.sentido === "sube" && "bg-emerald-50 text-emerald-800",
              cambio.sentido === "baja" && "bg-red-50 text-red-800",
              cambio.sentido === "igual" && "bg-slate-100 text-slate-700",
            )}
          >
            {cambio.sentido !== "igual" && (
              <span aria-hidden="true">
                {cambio.sentido === "sube" ? "▲ " : "▼ "}
              </span>
            )}
            {cambio.texto}
            <span className="sr-only"> respecto del período anterior</span>
          </span>
        )}
      </dd>
      {children}
      <dd className="mt-auto pt-3 text-sm text-slate-500">{nota}</dd>
    </div>
  );
}

/** Una barra de avance: cuánto de un total. El número va escrito al lado. */
export function Avance({ parte, todo }: { parte: number; todo: number }) {
  return (
    <dd
      aria-hidden="true"
      className="mt-4 h-2 overflow-hidden rounded-full bg-municipal-100"
    >
      <span
        className="block h-full rounded-full bg-municipal-500"
        style={{ width: `${Math.min(100, porciento(parte, todo))}%` }}
      />
    </dd>
  );
}

const CALOR = [
  "bg-slate-50 text-slate-400",
  "bg-municipal-100 text-tinta-900",
  "bg-municipal-300 text-tinta-900",
  "bg-municipal-500 text-white",
  "bg-municipal-700 text-white",
] as const;

/**
 * Qué días y a qué hora se mueve el Mercado. Es una tabla de verdad, con el
 * número escrito en cada celda: el color ayuda a encontrar, no hace falta
 * para leer.
 */
export function Horarios({ mapa }: { mapa: MapaDeHorarios }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full table-fixed border-separate border-spacing-0.5 text-center text-xs tabular-nums">
        <thead>
          <tr className="text-slate-500">
            <th scope="col" className="w-10 text-left font-normal sm:w-20">
              <span className="sr-only">Día</span>
            </th>
            {mapa.franjas.map((franja) => (
              <th key={franja} scope="col" className="pb-1.5 font-normal whitespace-nowrap">
                {/* En el celular va sólo la hora en que empieza. */}
                <span aria-hidden="true" className="sm:hidden">{franja} h</span>
                <span className="sr-only sm:not-sr-only">
                  {franja} a {franja + 2}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {mapa.filas.map((fila, dia) => (
            <tr key={DIAS_DE_LA_SEMANA[dia]}>
              <th scope="row" className="pr-1 text-left text-sm sm:pr-2 font-normal text-slate-600">
                <span aria-hidden="true" className="sm:hidden">
                  {DIAS_DE_LA_SEMANA[dia]?.slice(0, 3)}
                </span>
                <span className="sr-only sm:not-sr-only">
                  {DIAS_DE_LA_SEMANA[dia]}
                </span>
              </th>
              {fila.map((valor, i) => (
                <td
                  key={mapa.franjas[i]}
                  className={cn(
                    "h-9 rounded-md font-medium",
                    CALOR[nivelDeCalor(valor, mapa.maximo)],
                  )}
                >
                  {valor === 0 ? "·" : numero(valor)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** En qué terminaron los códigos que se pidieron. */
export function Codigos({ codigos }: { codigos: Tablero["codigos"] }) {
  const partes = [
    { nombre: "Canjeados", valor: codigos.canjeados, fondo: "bg-municipal-500" },
    { nombre: "Todavía se pueden usar", valor: codigos.vigentes, fondo: "bg-municipal-300" },
    { nombre: "Vencieron sin usarse", valor: codigos.vencidos, fondo: "bg-slate-400" },
    { nombre: "Anulados", valor: codigos.anulados, fondo: "bg-slate-200" },
  ];

  return (
    <>
      <p className="titulo text-5xl text-tinta-900">
        {porciento(codigos.canjeados, codigos.pedidos)} %
      </p>
      <p className="mt-2 text-sm text-slate-600">
        de los {numero(codigos.pedidos)} códigos pedidos se usó en el mostrador.
      </p>
      <div aria-hidden="true" className="mt-6 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {partes
          .filter(({ valor }) => valor > 0)
          .map(({ nombre, valor, fondo }) => (
            <span key={nombre} className={cn("basis-0", fondo)} style={{ flexGrow: valor }} />
          ))}
      </div>
      <dl className="mt-5 space-y-3 text-sm">
        {partes.map(({ nombre, valor, fondo }) => (
          <div key={nombre} className="flex items-center gap-2.5">
            <span aria-hidden="true" className={cn("size-2.5 rounded-[3px]", fondo)} />
            <dt className="text-slate-600">{nombre}</dt>
            <dd className="ml-auto font-medium text-tinta-900 tabular-nums">
              {numero(valor)}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** Los que más movieron, con su barra. Cada uno lleva a su ficha. */
export function Locales({ locales }: { locales: Tablero["locales"] }) {
  const maximo = Math.max(1, ...locales.map(({ total }) => total));

  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th scope="col" className="pb-3 font-medium">Local</th>
            <th scope="col" className="hidden pb-3 text-right font-medium sm:table-cell">Compras</th>
            <th scope="col" className="hidden pb-3 text-right font-medium sm:table-cell">Canjes</th>
            <th scope="col" className="hidden pb-3 text-right font-medium sm:table-cell">Visitas</th>
            <th scope="col" className="w-2/5 pb-3 pl-6 font-medium">Atenciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta-900/10 border-t border-tinta-900/10">
          {locales.map((local) => (
            <tr key={local.id}>
              <th scope="row" className="py-3 font-normal">
                <Link href={`/admin/comercios/${local.id}`} className={ENLACE}>
                  {local.nombre}
                </Link>
                <span className="block text-xs text-slate-500">{RUBROS[local.rubro]}</span>
              </th>
              {(["compra", "canje", "visita"] as const).map((tipo) => (
                <td key={tipo} className="hidden py-3 text-right text-slate-600 tabular-nums sm:table-cell">
                  {numero(local.cuenta[tipo])}
                </td>
              ))}
              <td className="py-3 pl-6">
                <span className="flex items-center gap-3">
                  <span className="h-3 min-w-0 flex-1">
                    <span
                      aria-hidden="true"
                      className="block h-full rounded-r-[4px] bg-municipal-500"
                      style={{ width: `${(local.total / maximo) * 100}%` }}
                    />
                  </span>
                  <span className="w-10 text-right font-semibold text-tinta-900 tabular-nums">
                    {numero(local.total)}
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Lo que dice una tarjeta cuando todavía no hay qué mostrar. */
export function SinDatos({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed text-slate-500">{children}</p>;
}

/**
 * Un anillo que muestra cuánto de un total. El número va escrito adentro y
 * explicado al lado.
 */
export function Anillo({ parte, todo }: { parte: number; todo: number }) {
  const largo = 2 * Math.PI * 42;
  const lleno = todo > 0 ? Math.min(1, parte / todo) : 0;

  return (
    <span aria-hidden="true" className="relative block size-28 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="9" className="stroke-municipal-100" />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          strokeWidth="9"
          strokeDasharray={`${lleno * largo} ${largo}`}
          className={lleno === 1 ? "stroke-[#0e9f6e]" : "stroke-red-600"}
        />
      </svg>
      <span className="titulo absolute inset-0 grid place-items-center text-xl text-tinta-900">
        {/* Hacia abajo: con una cuenta alterada no puede decir 100 %. */}
        {Math.floor(lleno * 100)} %
      </span>
    </span>
  );
}

/** Los Tucus del período en números, y los que están dando vueltas hoy. */
export function CifrasDeTucus({ tucus }: { tucus: Tablero["tucus"] }) {
  const { actual } = tucus;
  const filas: Array<[string, number]> = [
    ["Entregados por compras", actual.compras],
    ["Entregados por visitas", actual.visitas],
    ["Usados en beneficios", actual.usados],
  ];

  return (
    <>
      <p className="titulo text-5xl text-tinta-900">
        {numero(tucus.enCirculacion)}
      </p>
      <p className="mt-2 text-sm text-slate-600">
        Tucus en circulación hoy, en{" "}
        {tucus.cuentasConSaldo === 1
          ? "1 cuenta"
          : `${numero(tucus.cuentasConSaldo)} cuentas`}
        .
      </p>
      <p className="mt-6 text-xs font-medium text-slate-500">En el período</p>
      <dl className="mt-3 space-y-3 text-sm">
        {filas.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex justify-between gap-4">
            <dt className="text-slate-600">{rotulo}</dt>
            <dd className="font-medium text-tinta-900 tabular-nums">
              {numero(valor)}
            </dd>
          </div>
        ))}
      </dl>
      {actual.usados > 0 && tucusEntregados(actual) > 0 && (
        <p className="mt-4 border-t border-tinta-900/10 pt-4 text-sm text-slate-600">
          De cada 100 Tucus que se entregaron, se usaron{" "}
          {porciento(actual.usados, tucusEntregados(actual))}.
        </p>
      )}
      <p className="mt-5 text-sm">
        <Link href="/admin/tucus" className={ENLACE}>
          Ver la auditoría de Tucus
        </Link>
      </p>
    </>
  );
}

/** Los últimos renglones de la libreta: quién, dónde y cuánto. */
export function MovimientosDeTucus({
  movimientos,
  ahora,
}: {
  movimientos: Tablero["tucus"]["movimientos"];
  ahora: Date;
}) {
  return (
    <ul className="divide-y divide-tinta-900/10 text-sm">
      {movimientos.map((movimiento) => (
        <li key={movimiento.id} className="flex items-start gap-4 py-3 first:pt-0 last:pb-0">
          <div className="min-w-0 flex-1">
            <Link
              href={`/admin/tucus/cuentas/${movimiento.usuarioId}`}
              className={ENLACE}
            >
              {movimiento.persona}
            </Link>
            <p className="text-slate-600">
              {/* Sin el local adentro del texto: va al lado, en todos. */}
              {textoDelMovimiento(
                movimiento.motivo,
                null,
                movimiento.importeCentavos,
              )}{" "}
              · {movimiento.local}
            </p>
            <p className="text-xs text-slate-500">
              {fechaYHora(movimiento.creadoEn, ahora)}
            </p>
          </div>
          {/* El signo ya dice si sumó o restó: el color sólo acompaña. */}
          <span
            className={cn(
              "font-semibold whitespace-nowrap tabular-nums",
              movimiento.cantidad > 0 ? "text-emerald-700" : "text-tinta-900",
            )}
          >
            {conSigno(movimiento.cantidad)}
            <span className="sr-only">
              {" "}
              {formatearTucus(Math.abs(movimiento.cantidad)).split(" ")[1]}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
