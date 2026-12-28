"use server";

import type { Rubro } from "@prisma/client";
import { z } from "zod";

import { RUBROS } from "@/lib/etiquetas";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { pedirAlModelo } from "@/lib/migue/openrouter";
import { conexionModelo, topeDeTarea } from "@/lib/migue/servidor";
import { contarConsulta } from "@/lib/migue/tope";
import {
  alcanzaParaPulir,
  emparejar,
  limpiarSugerencia,
  MAXIMO_RESPUESTA,
  promptDeRedaccion,
  type EstadoDeRedaccion,
} from "@/lib/redaccion";
import { obtenerSesion } from "@/lib/session";
import { LARGOS_COMERCIO } from "@/lib/validations/comercio";

/**
 * Pide una redacción para la descripción del local.
 *
 * **Sólo propone.** No guarda nada ni toca la ficha: devuelve un texto que la
 * persona acepta o descarta, y que después pasa por el mismo formulario y la
 * misma revisión que si lo hubiera escrito a mano.
 *
 * Pide sesión y no un comercio porque se usa también en el alta, donde todavía
 * no hay uno. Usa la clave de OpenRouter de Migue, con un tope propio por
 * cuenta.
 */

const REDACCIONES_POR_HORA = 15;

/** Dobles clics y pestañas repetidas, antes de llegar a la base. */
const superaRitmo = crearLimiteDeRitmo({ ventanaMs: 60_000, maximo: 6 });

const pedidoSchema = z.object({
  nombre: z.string().trim().min(2).max(LARGOS_COMERCIO.nombre),
  rubro: z.enum(Object.keys(RUBROS) as [Rubro]),
  descripcion: z.string().trim().max(LARGOS_COMERCIO.descripcion * 2),
  respuestas: z.array(z.string().max(MAXIMO_RESPUESTA)).max(5),
});

const SIGUE_A_MANO = "Podés escribirla vos y seguir igual.";

export async function redactarDescripcion(
  entrada: unknown,
): Promise<EstadoDeRedaccion> {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol === "ADMIN") {
    return { ok: false, mensaje: "Tu sesión se cerró. Volvé a ingresar." };
  }

  const pedido = pedidoSchema.safeParse(entrada);
  if (!pedido.success) {
    return {
      ok: false,
      mensaje: "Completá primero el nombre y el rubro del local.",
    };
  }
  const datos = pedido.data;
  if (
    !alcanzaParaPulir(datos.descripcion) &&
    emparejar(datos.rubro, datos.respuestas).length === 0
  ) {
    return {
      ok: false,
      mensaje: "Contestá al menos una pregunta, así hay de qué escribir.",
    };
  }

  const tope = topeDeTarea(REDACCIONES_POR_HORA);
  if (!tope) {
    return { ok: false, mensaje: `Ahora no podemos ayudarte. ${SIGUE_A_MANO}` };
  }
  if (
    superaRitmo(sesion.id) ||
    !(
      await contarConsulta(tope, {
        tipo: "usuario",
        id: `descripcion:${sesion.id}`,
      })
    ).permitido
  ) {
    return {
      ok: false,
      mensaje: `Pediste varias seguidas. Probá más tarde. ${SIGUE_A_MANO}`,
    };
  }

  const respuesta = await pedirAlModelo(conexionModelo(), {
    mensajes: [
      {
        role: "user",
        content: promptDeRedaccion({
          ...datos,
          rubroEnPantalla: RUBROS[datos.rubro],
        }),
      },
    ],
    maxTokens: 300,
    temperatura: 0.6,
  });
  const sugerencia = limpiarSugerencia(respuesta?.contenido ?? null);

  return sugerencia
    ? { ok: true, sugerencia }
    : {
        ok: false,
        mensaje: `No pudimos armar el texto. Probá de nuevo. ${SIGUE_A_MANO}`,
      };
}
