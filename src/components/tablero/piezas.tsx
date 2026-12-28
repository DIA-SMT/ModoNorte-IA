import { cn } from "@/lib/cn";
import {
  DIAS_DE_LA_SEMANA,
  nivelDeCalor,
  variacion,
  type MapaDeHorarios,
} from "@/lib/tablero";

/**
 * Lo que comparten los tableros de la administración y el del comerciante,
 * además de los gráficos. Son de servidor y no saben de quién son los números.
 */

const numero = (valor: number) => valor.toLocaleString("es-AR");

/** La pastilla que compara un número con el del período anterior. */
export function Comparacion({
  actual,
  anterior,
}: {
  actual: number;
  anterior: number;
}) {
  const cambio = variacion(actual, anterior);
  if (!cambio) return null;

  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        cambio.sentido === "sube" && "bg-emerald-50 text-emerald-800",
        cambio.sentido === "baja" && "bg-red-50 text-red-800",
        cambio.sentido === "igual" && "bg-slate-100 text-slate-700",
      )}
    >
      {cambio.sentido !== "igual" && (
        <span aria-hidden="true">{cambio.sentido === "sube" ? "▲ " : "▼ "}</span>
      )}
      {cambio.texto}
      <span className="sr-only"> respecto del período anterior</span>
    </span>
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
 * Qué días y a qué hora hay movimiento. Es una tabla de verdad, con el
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
