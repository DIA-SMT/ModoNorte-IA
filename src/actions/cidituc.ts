"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { COOKIE_PENDIENTE, leerPendiente } from "@/lib/cidituc-pendiente";
import { vincularPersona, type ResultadoVinculo } from "@/lib/cidituc-vecino";
import { borradoCookie } from "@/lib/cookies";
import { destinoSegunRol, RUTA_ALTA_COMERCIO } from "@/lib/destinos";

/**
 * El clic de entrar en `/desde-cidituc`: abre la sesión de quien llegó desde el
 * botón del Mercado en CiDiTuc. Desde acá es el mismo camino que la vuelta del
 * ingreso normal: encontrar o crear la cuenta y abrir la sesión con su rol.
 *
 * `destino` sólo elige entre dos pantallas propias; con cualquier otro valor
 * se va a la del rol.
 */
export async function entrarDesdeCidituc(datos: FormData): Promise<void> {
  const almacen = await cookies();
  const persona = await leerPendiente(almacen.get(COOKIE_PENDIENTE)?.value);

  // De un solo uso, pase lo que pase. Con los mismos atributos con que se
  // escribió, o el navegador ignora el borrado.
  almacen.delete(borradoCookie(COOKIE_PENDIENTE));

  if (!persona) redirect("/ingresar?error=cidituc-acceso-vencido");

  let vinculo: ResultadoVinculo;
  try {
    vinculo = await vincularPersona(persona);
  } catch (causa) {
    console.error(
      "[cidituc] falló el vínculo con la cuenta:",
      causa instanceof Error ? causa.name : "error desconocido",
    );
    redirect("/ingresar?error=cidituc-sin-cuenta");
  }
  if (!vinculo.ok) redirect(`/ingresar?error=cidituc-${vinculo.motivo}`);

  // Una cuenta con local pero todavía VECINO también pasa por el alta, que es
  // la que le da el rol (ver `entrarAlPanel`).
  redirect(
    datos.get("destino") === "local" && vinculo.rol === "VECINO"
      ? RUTA_ALTA_COMERCIO
      : datos.get("destino") === "vecino"
        ? destinoSegunRol(vinculo.rol === "ADMIN" ? "ADMIN" : "VECINO")
        : destinoSegunRol(vinculo.rol),
  );
}
