"use client";

import { useEnPantalla } from "@/components/movimiento/revelar";

interface Props {
  /** Sin título cuando la tarjeta que las contiene ya lo dice. */
  titulo?: string;
  unidad: string;
  datos: {
    nombre: string;
    /**
     * `null` para un valor que no se publica exacto («menos de 5»): la barra
     * no se dibuja a escala, porque su largo diría el número que el texto
     * calla.
     */
    valor: number | null;
    /** Cómo se escribe el valor. Por defecto, el número. */
    texto?: string;
  }[];
  /** Una aclaración al pie, después de la unidad: «Datos de ejemplo.» */
  nota?: string;
}

/**
 * Barras horizontales de una sola serie: magnitud, un solo tono. Cada barra
 * lleva su nombre y su valor escritos, así que se lee sin depender del color,
 * y crece desde cero al entrar en pantalla.
 *
 * Un valor tapado se dibuja como un tramo corto de borde punteado, sin
 * relleno y siempre del mismo largo: dice «acá hay algo, y es poco» sin decir
 * cuánto.
 */
export function Barras({ titulo, unidad, datos, nota }: Props) {
  const { ref, visible } = useEnPantalla<HTMLDivElement>();
  // Con todo en cero no hay contra qué medir: el 1 evita dividir por cero y
  // deja todas las barras vacías.
  const maximo = Math.max(1, ...datos.map((d) => d.valor ?? 0));

  return (
    <div ref={ref}>
      {titulo && (
        <h3 className="mb-6 text-sm font-semibold text-tinta-900">{titulo}</h3>
      )}
      <ul className="space-y-4">
        {datos.map((d, i) => {
          const texto = d.texto ?? (d.valor ?? 0).toLocaleString("es-AR");
          return (
            <li
              key={d.nombre}
              title={`${d.nombre}: ${texto} ${unidad}`}
              className="group grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-4 text-sm"
            >
              <span className="truncate text-slate-600">{d.nombre}</span>
              <span className="h-3">
                {d.valor === null ? (
                  <span className="block h-full w-6 rounded-r-[4px] border border-dashed border-municipal-500" />
                ) : (
                  <span
                    className="block h-full origin-left rounded-r-[4px] bg-municipal-500 transition-[transform,background-color] duration-[1.4s] ease-[var(--ease-salida)] group-hover:bg-municipal-700"
                    style={{
                      width: `${(d.valor / maximo) * 100}%`,
                      transform: visible ? "scaleX(1)" : "scaleX(0)",
                      transitionDelay: `${i * 90}ms, 0ms`,
                    }}
                  />
                )}
              </span>
              <span className="min-w-14 text-right font-medium whitespace-nowrap text-tinta-900 tabular-nums">
                {texto}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-slate-400">
        En {unidad}.{nota ? ` ${nota}` : ""}
      </p>
    </div>
  );
}
