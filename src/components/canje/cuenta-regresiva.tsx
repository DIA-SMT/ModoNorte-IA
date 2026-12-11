"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { textoDeCuentaRegresiva } from "@/lib/fechas";

interface Props {
  /** Cuánto faltaba cuando el servidor armó la página, en milisegundos. */
  restanteMs: number;
}

/**
 * Cuánto le queda al código que el comercio está por confirmar.
 *
 * Al llegar a cero vuelve a pedirle la página al servidor, que en vez del
 * botón de confirmar muestra que el código venció: así nadie aprieta
 * «Confirmar» sobre un código muerto y se entera recién por el error.
 *
 * Cuenta el tiempo que pasa desde que se montó y no mira el reloj del
 * dispositivo, que puede estar mal. Sin JavaScript queda el número con que
 * llegó la página; la confirmación lo verifica igual en el servidor.
 */
export function CuentaRegresiva({ restanteMs }: Props) {
  const router = useRouter();
  const [restante, setRestante] = useState(restanteMs);

  useEffect(() => {
    const venceEn = performance.now() + restanteMs;

    const reloj = setInterval(() => {
      const falta = venceEn - performance.now();
      setRestante(Math.max(0, falta));
      if (falta <= 0) {
        clearInterval(reloj);
        router.refresh();
      }
    }, 250);

    return () => clearInterval(reloj);
  }, [restanteMs, router]);

  return (
    <span role="timer" className="tabular-nums">
      {textoDeCuentaRegresiva(Math.min(restante, restanteMs))}
    </span>
  );
}
