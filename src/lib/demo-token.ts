import { SignJWT, jwtVerify } from "jose";

import { secretoDeFirma } from "@/lib/auth/token";
import { mismaHuella } from "@/lib/demo";

/**
 * El token que lleva la cookie de demostración.
 *
 * Dice una sola cosa: «este navegador abrió el enlace secreto, y hasta tal
 * hora puede ver los botones». **No es una sesión y no identifica a nadie**:
 * no lleva cuenta ni rol. Lo único que habilita es que `/ingresar` dibuje los
 * botones y que `ingresarComoDemo` acepte el pedido; y los dos vuelven a mirar
 * que la demostración exista.
 *
 * Va firmado —y no es una marca cualquiera tipo `demo=1`— porque una cookie la
 * escribe quien quiera desde su navegador: sin firma, el «enlace secreto»
 * sería decorativo.
 *
 * Se firma con el mismo secreto que las sesiones (`SESION_SECRETO`), y lo que
 * impide que un token sirva para lo otro es el **propósito** (`aud`):
 *
 *  · Acá se exige `aud = mercado-demo`. Un token de sesión no lo tiene, así
 *    que robarle la cookie de sesión a alguien no activa la demostración.
 *  · `leerToken` (src/lib/auth/token.ts) rechaza cualquier token con `aud`, y
 *    además éste no lleva `sub` ni `rol`: una cookie de demostración copiada a
 *    la de sesión no abre nada.
 *
 * Lleva además la huella de la llave con la que se activó (ver
 * `huellaDeLlave`): cambiar `DEMO_LLAVE` invalida todas las activaciones.
 *
 * Con `jose` porque se emite desde el middleware (runtime Edge).
 */

const PROPOSITO = "mercado-demo";

/** Firma la activación de un navegador, válida hasta `vence`. */
export async function emitirTokenDeDemo({
  huella,
  vence,
  ahora = new Date(),
}: {
  /** La huella de la llave que se acaba de verificar. */
  huella: string;
  vence: Date;
  ahora?: Date;
}): Promise<string> {
  return new SignJWT({ llave: huella })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(PROPOSITO)
    .setIssuedAt(ahora)
    .setExpirationTime(vence)
    .sign(secretoDeFirma());
}

/**
 * ¿Ese token es una activación vigente, dada por la llave actual?
 *
 * `false` para todo lo que no sirva —ausente, vencido, mal firmado, de otro
 * propósito, de otra llave—, sin distinguir: a quien lo intenta no hay por qué
 * contarle cuánto le faltó.
 */
export async function tokenDeDemoVale(
  token: string | undefined | null,
  huella: string,
  ahora: Date = new Date(),
): Promise<boolean> {
  if (!token) return false;

  try {
    const { payload } = await jwtVerify(token, secretoDeFirma(), {
      // Fijado, como en las sesiones: sin esto un `alg: none` podría pasar.
      algorithms: ["HS256"],
      audience: PROPOSITO,
      requiredClaims: ["exp", "aud"],
      currentDate: ahora,
    });

    // Una activación no es de nadie. Si trae cuenta o rol, no la emitimos
    // nosotros para esto.
    if (payload.sub !== undefined || payload["rol"] !== undefined) return false;

    const llave = payload["llave"];
    return typeof llave === "string" && mismaHuella(llave, huella);
  } catch {
    return false;
  }
}
