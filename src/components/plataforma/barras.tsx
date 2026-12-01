"use client";

import { useEnPantalla } from "@/components/movimiento/revelar";

interface Props {
  titulo: string;
  unidad: string;
  datos: { nombre: string; valor: number }[];
}

/**
 * Barras horizontales de una sola serie: magnitud, un solo tono. Cada barra
 * lleva su nombre y su valor escritos, así que se lee sin depender del color,
 * y crece desde cero al entrar en pantalla.
 */
export function Barras({ titulo, unidad, datos }: Props) {
  const { ref, visible } = useEnPantalla<HTMLDivElement>();
  const maximo = Math.max(...datos.map((d) => d.valor));

  return (
    <div ref={ref}>
      <h3 className="text-sm font-semibold text-tinta-900">{titulo}</h3>
      <ul className="mt-6 space-y-4">
        {datos.map((d, i) => (
          <li
            key={d.nombre}
            title={`${d.nombre}: ${d.valor.toLocaleString("es-AR")} ${unidad}`}
            className="group grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-4 text-sm"
          >
            <span className="truncate text-slate-600">{d.nombre}</span>
            <span className="h-3">
              <span
                className="block h-full origin-left rounded-r-[4px] bg-municipal-500 transition-[transform,background-color] duration-[1.4s] ease-[var(--ease-salida)] group-hover:bg-municipal-700"
                style={{
                  width: `${(d.valor / maximo) * 100}%`,
                  transform: visible ? "scaleX(1)" : "scaleX(0)",
                  transitionDelay: `${i * 90}ms, 0ms`,
                }}
              />
            </span>
            <span className="w-14 text-right font-medium text-tinta-900 tabular-nums">
              {d.valor.toLocaleString("es-AR")}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-slate-400">En {unidad}. Datos de ejemplo.</p>
    </div>
  );
}
