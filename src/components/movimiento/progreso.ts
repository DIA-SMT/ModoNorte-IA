"use client";

import { useEffect, useRef } from "react";

/**
 * Escribe en la variable CSS `--p` del elemento cuánto avanzó su paso por la
 * pantalla, de 0 a 1, sin volver a renderizar React en cada scroll.
 *
 * - `"atravesar"`: 0 cuando el borde de arriba asoma por abajo de la pantalla,
 *   1 cuando el de abajo se va por arriba. Para parallax.
 * - `"fijado"`: 0 cuando el borde de arriba toca el de la pantalla, 1 cuando el
 *   de abajo toca el de abajo. Para secciones altas con contenido `sticky`.
 * - `"salida"`: 0 con el elemento arriba de todo, 1 cuando terminó de irse
 *   por arriba. Para el hero.
 *
 * `alCambiar` recibe el mismo número, por si hace falta algo más que CSS.
 * `variable` cambia el nombre de la variable, para medir un elemento que está
 * dentro de otro que ya escribe `--p` sin taparle el suyo a los hijos.
 */
export function useProgreso<T extends HTMLElement>(
  modo: "atravesar" | "fijado" | "salida" = "atravesar",
  alCambiar?: (p: number, el: T) => void,
  variable = "--p",
) {
  const ref = useRef<T>(null);
  const callback = useRef(alCambiar);
  callback.current = alCambiar;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cuadro = 0;
    let ultimo = -1;

    const medir = () => {
      cuadro = 0;
      const caja = el.getBoundingClientRect();
      const alto = window.innerHeight;
      const crudo =
        modo === "fijado"
          ? -caja.top / Math.max(1, caja.height - alto)
          : modo === "salida"
            ? -caja.top / Math.max(1, caja.height)
            : (alto - caja.top) / (alto + caja.height);
      const p = Math.min(1, Math.max(0, crudo));
      if (Math.abs(p - ultimo) < 0.0005) return;
      ultimo = p;
      el.style.setProperty(variable, p.toFixed(4));
      callback.current?.(p, el);
    };

    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };

    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [modo, variable]);

  return ref;
}
