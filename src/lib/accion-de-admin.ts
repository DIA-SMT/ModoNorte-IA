import { z } from "zod";

import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/admin-reglas";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import { estadoDeError, type EstadoFormulario } from "@/lib/form";
import { texto } from "@/lib/validations/comunes";

/**
 * Lo que comparten las acciones del panel municipal (`src/actions/admin.ts` y
 * `src/actions/revisiones.ts`). Está acá y no en una de ellas porque todo lo
 * que exporta un archivo `"use server"` se puede llamar desde afuera.
 */

const MENSAJE_ERROR =
  "No pudimos completar la operación. Probá de nuevo en un momento.";

export const MENSAJE_CAMBIO =
  "Alguien más cambió esto mientras lo tenías abierto, así que no se aplicó nada. Recargá la página para ver cómo quedó.";

/**
 * Envuelve el cuerpo de una acción de administración.
 *
 * No usa `ejecutarAccion` (src/lib/form.ts) a propósito: aquélla devuelve el
 * `message` de los errores que no son de la base, y acá no se devuelve el
 * texto de ninguna excepción. Queda en el log; a la pantalla va un mensaje
 * fijo. Los `redirect()` suben, que es como funcionan.
 */
export async function accionDeAdmin<Estado extends EstadoFormulario>(
  cuerpo: () => Promise<Estado>,
): Promise<Estado | EstadoFormulario> {
  try {
    return await cuerpo();
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    console.error("[admin]", error);
    return estadoDeError(MENSAJE_ERROR);
  }
}

/** La versión que la persona tenía a la vista cuando decidió, en un campo oculto. */
export const versionSchema = z
  .string()
  .datetime()
  .transform((iso) => new Date(iso));

export const motivoSchema = z.object({
  motivo: texto(MOTIVO_MINIMO, MOTIVO_MAXIMO, "El motivo"),
});
