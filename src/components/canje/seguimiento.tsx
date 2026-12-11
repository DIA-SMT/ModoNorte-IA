"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/cn";
import { textoDeCuentaRegresiva } from "@/lib/fechas";

interface Props {
  canjeId: string;
  /**
   * Cuánto le faltaba al código para vencer cuando el servidor armó la
   * página, en milisegundos.
   */
  restanteMs: number;
}

/** Cada cuánto se pregunta si el comercio ya confirmó. */
const CADA_CUANTO_MS = 3000;

/** Con menos de esto, la cuenta regresiva se pone en rojo y lo dice. */
const POCO_TIEMPO_MS = 60 * 1000;

/**
 * La cuenta regresiva del código y el aviso de que ya se canjeó.
 *
 * Mientras el código está sin usar, cada tres segundos le pregunta al
 * servidor en qué quedó (`/mis-cupones/<id>/estado`). Cuando deja de estar
 * EMITIDO —el comercio lo confirmó, o venció—, le pide a Next que vuelva a
 * dibujar la página (`router.refresh()`), que entonces muestra el estado
 * nuevo. El vecino ve aparecer «¡Canjeado!» sin tocar nada y sin que la
 * página se recargue.
 *
 * Deja de preguntar en tres casos:
 *
 *  · **La pestaña no está a la vista.** Un celular bloqueado en el bolsillo
 *    no tiene por qué consultar nada; al volver, pregunta en el acto.
 *  · **El código venció.** No hay más nada que esperar.
 *  · **El componente se desmonta**, y con él se corta la consulta en vuelo.
 *
 * La cuenta regresiva no usa la hora del teléfono, que puede estar mal:
 * arranca de lo que faltaba según el servidor y cuenta el tiempo que pasa
 * desde que se montó. Como entre que el servidor lo calculó y el teléfono lo
 * recibió pasó un rato, el contador va unos instantes atrasado: cuando llega
 * a cero, para el servidor ya venció seguro.
 *
 * Sin JavaScript nada de esto corre y la página sirve igual: muestra hasta
 * qué hora vale y se actualiza recargando.
 */
export function SeguimientoDelCanje({ canjeId, restanteMs }: Props) {
  const router = useRouter();
  const [restante, setRestante] = useState(restanteMs);

  useEffect(() => {
    const venceEn = performance.now() + restanteMs;
    const corte = new AbortController();
    let consulta: ReturnType<typeof setInterval> | undefined;
    let terminado = false;

    function terminar(): void {
      if (terminado) return;
      terminado = true;
      clearInterval(reloj);
      clearInterval(consulta);
      // El servidor dibuja lo que corresponda: canjeado, vencido o anulado.
      router.refresh();
    }

    async function consultar(): Promise<void> {
      if (terminado) return;
      try {
        const respuesta = await fetch(`/mis-cupones/${canjeId}/estado`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: corte.signal,
        });
        // Sin sesión el middleware redirige al ingreso; un canje borrado da
        // 404. En los dos casos no hay nada más que preguntar.
        if (respuesta.redirected || respuesta.status === 404) {
          terminar();
          return;
        }
        if (!respuesta.ok) return;

        const datos: unknown = await respuesta.json();
        if (
          typeof datos === "object" &&
          datos !== null &&
          "estado" in datos &&
          datos.estado !== "EMITIDO"
        ) {
          terminar();
        }
      } catch {
        // Sin señal, o cortada al desmontar: se prueba en la próxima vuelta.
      }
    }

    function alCambiarVisibilidad(): void {
      clearInterval(consulta);
      consulta = undefined;
      if (terminado || document.visibilityState !== "visible") return;
      void consultar();
      consulta = setInterval(() => void consultar(), CADA_CUANTO_MS);
    }

    const reloj = setInterval(() => {
      const falta = venceEn - performance.now();
      setRestante(Math.max(0, falta));
      if (falta <= 0) terminar();
    }, 250);

    alCambiarVisibilidad();
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      terminado = true;
      clearInterval(reloj);
      clearInterval(consulta);
      corte.abort();
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [canjeId, restanteMs, router]);

  const queda = Math.min(restante, restanteMs);
  const poco = queda <= POCO_TIEMPO_MS;

  return (
    <p
      className={cn(
        "text-sm font-medium",
        poco ? "text-red-700" : "text-slate-600",
      )}
    >
      {poco ? "Está por vencer: " : "Vence en "}
      {/* `timer` para que un lector de pantalla no lo anuncie cada segundo. */}
      <span role="timer" className="text-base font-semibold tabular-nums">
        {textoDeCuentaRegresiva(queda)}
      </span>
    </p>
  );
}
