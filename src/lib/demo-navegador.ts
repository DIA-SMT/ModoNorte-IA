import { cookies } from "next/headers";

import { demoActual, huellaDeLlave, type EstadoDeLaDemo } from "@/lib/demo";
import { COOKIE_DEMO } from "@/lib/demo-enlace";
import { tokenDeDemoVale } from "@/lib/demo-token";

/**
 * ¿La demostración está abierta a cualquiera (`DEMO_PUBLICA="si"`)?
 *
 * Es una variable de ejecución, como DEMO_LLAVE: se prende y se apaga en el
 * .env del servidor con un reinicio de pm2, sin desplegar. Sólo cuenta si la
 * demostración existe (DEMO_LLAVE y DEMO_VENCE válidas).
 */
export function demoPublica(): boolean {
  return process.env.DEMO_PUBLICA?.trim().toLowerCase() === "si";
}

/**
 * ¿Este navegador puede usar los accesos de demostración, ahora?
 *
 * ⚠️ **Sólo servidor.** Es la pregunta que hacen la página `/ingresar` (para
 * decidir si dibuja los botones) y la acción `ingresarComoDemo` (para decidir
 * si abre la sesión). Las dos preguntan lo mismo, acá, para que no haya una
 * versión para mostrar y otra para ejecutar.
 *
 * Hacen falta las dos cosas a la vez:
 *
 *  1. Que la demostración exista en este instante (`demoActual`).
 *  2. Que el navegador traiga una cookie firmada, sin vencer y dada por la
 *     llave actual.
 *
 * Devuelve hasta cuándo vale la demostración, o `null`. Con `null` quien
 * llama no tiene que dejar ningún rastro de que esto existe.
 */
export async function demoEnEsteNavegador(
  estado: EstadoDeLaDemo = demoActual(),
): Promise<{ vence: Date; publica: boolean } | null> {
  // Sin demostración ni se mira la cookie: la respuesta no depende de lo que
  // traiga el navegador.
  if (!estado.existe) return null;

  // Demostración pública: los botones los ve cualquiera, sin el enlace. Sigue
  // valiendo todo lo demás —existe sólo hasta DEMO_VENCE y se apaga borrando
  // las variables—, pero cualquier visitante puede entrar como administración
  // de demostración. Se prende a pedido, para mostrarla sin pasar el enlace.
  if (demoPublica()) return { vence: estado.vence, publica: true };

  const almacen = await cookies();
  const token = almacen.get(COOKIE_DEMO)?.value;
  if (!token) return null;

  try {
    const vale = await tokenDeDemoVale(
      token,
      await huellaDeLlave(estado.llave),
    );
    return vale ? { vence: estado.vence, publica: false } : null;
  } catch (error) {
    // Falta `SESION_SECRETO`, por ejemplo. Sólo el nombre del error: nada de
    // lo que se maneja acá tiene que terminar en un log.
    console.error(
      "[demo] no se pudo verificar la activación:",
      error instanceof Error ? error.name : "error desconocido",
    );
    return null;
  }
}
