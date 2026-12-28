"use client";

import { useEffect, useRef, useState } from "react";

const DURACION = 600;

/**
 * Un número que, cuando cambia, corre del valor viejo al nuevo: al pasar de 30
 * días a 12 semanas se ve para dónde fue.
 *
 * Al abrir la página no corre. El servidor ya lo mandó escrito, y volver a
 * cero para contar de nuevo sería borrar un dato que se estaba leyendo.
 */
export function NumeroVivo({ valor }: { valor: number }) {
  const [visto, setVisto] = useState(valor);
  const ultimo = useRef(valor);

  useEffect(() => {
    const desde = ultimo.current;
    if (desde === valor) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ultimo.current = valor;
      setVisto(valor);
      return;
    }

    let cuadro = 0;
    const inicio = performance.now();
    const avanzar = (ahora: number) => {
      const parte = Math.min(1, Math.max(0, (ahora - inicio) / DURACION));
      const suave = 1 - (1 - parte) ** 3;
      ultimo.current = Math.round(desde + (valor - desde) * suave);
      setVisto(ultimo.current);
      if (parte < 1) cuadro = requestAnimationFrame(avanzar);
    };
    cuadro = requestAnimationFrame(avanzar);
    return () => cancelAnimationFrame(cuadro);
  }, [valor]);

  return (
    <>
      <span aria-hidden="true">{visto.toLocaleString("es-AR")}</span>
      {/* El lector de pantalla recibe sólo el final, no la cuenta. */}
      <span className="sr-only">{valor.toLocaleString("es-AR")}</span>
    </>
  );
}
