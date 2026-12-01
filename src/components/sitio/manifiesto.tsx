"use client";

import { useProgreso } from "@/components/movimiento/progreso";

const TEXTO =
  "Hay lugares que no se visitan: se heredan. El olor a pan y a especias, el piso de mosaico, la pizza comida de parado, el reloj de la esquina marcando que ya era hora de volver a casa. El Mercado del Norte es de esos lugares. Y vuelve.";

const RUBROS = [
  "Fiambrerías",
  "Pastas frescas",
  "Empanadas",
  "Verdulerías",
  "Pizza de parado",
  "Humitas y tamales",
  "Especias",
  "Carnicerías",
];

/**
 * Un párrafo grande que se va «encendiendo» palabra por palabra a medida que
 * pasa por la pantalla, y debajo una cinta con los rubros de siempre.
 */
export function Manifiesto() {
  const ref = useProgreso<HTMLDivElement>("atravesar");
  const palabras = TEXTO.split(" ");

  return (
    <section className="relative overflow-hidden bg-tinta-950 pt-28 text-white sm:pt-40">
      <div ref={ref} className="mx-auto max-w-5xl px-5 sm:px-8">
        <p className="titulo text-[clamp(1.6rem,3.7vw,3.1rem)] leading-[1.28] font-medium">
          {palabras.map((palabra, i) => (
            <span
              key={i}
              style={{
                // Cada palabra se enciende cuando el avance pasa por su turno:
                // la primera a 0.22 del recorrido, la última a 0.6.
                opacity: `clamp(0.14, (var(--p, 0) - ${(0.22 + (i / palabras.length) * 0.38).toFixed(3)}) * 22 + 0.14, 1)`,
              }}
              className={
                i >= palabras.length - 2 ? "text-acento-400 italic" : undefined
              }
            >
              {palabra}{" "}
            </span>
          ))}
        </p>
      </div>

      <div
        aria-hidden="true"
        className="mt-24 flex overflow-hidden border-y border-white/10 py-6 sm:mt-32"
      >
        <div className="flex w-max shrink-0 animate-[cinta_40s_linear_infinite] items-center">
          {[...RUBROS, ...RUBROS].map((rubro, i) => (
            <span
              key={i}
              className="titulo flex items-center gap-10 pr-10 text-4xl whitespace-nowrap text-white/30 italic sm:text-5xl"
            >
              {rubro}
              <span className="size-2 rotate-45 bg-acento-400" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
