import { redirect } from "next/navigation";
import type { Comercio, Rol } from "@prisma/client";

import { leerCredencial, tokenSigueValiendo } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import {
  destinoSegunRol,
  RUTA_ALTA_COMERCIO,
  RUTA_SESION_VENCIDA,
} from "@/lib/destinos";
import { esControlDeFlujoDeNext } from "@/lib/errores";

// Se reexporta porque es la pregunta que se hacen las páginas que usan los
// helpers de acá abajo; la definición está en `destinos.ts`, que no toca la
// base y por eso la pueden importar también el middleware y las pruebas.
export { destinoSegunRol };

/**
 * Sesión de la aplicación.
 *
 * Combina la identidad que viaja en el token con el perfil de la tabla
 * `usuarios`, que es la **fuente de verdad del rol**.
 *
 * El rol también viaja en el token para que el middleware pueda filtrar sin
 * consultar la base. Si alguna vez divergen, gana esta consulta: el middleware
 * es la primera barrera, no la última. El caso concreto acá es el alta de un
 * comercio: al pedirla, el vecino pasa a COMERCIANTE en la base, y un token
 * viejo de esa cuenta sigue diciendo VECINO. Por eso el alta reemite la sesión
 * e invalida las anteriores (ver `pedirAltaDeComercio` en
 * src/actions/comercio.ts).
 */
export interface SesionApp {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
}

/**
 * Sesión completa, o `null` si no hay nadie autenticado.
 *
 * Verifica tres cosas, y las tres hacen falta:
 *
 *  1. Que el token esté bien firmado y no haya vencido.
 *  2. Que la cuenta siga existiendo. Sin perfil no hay sesión válida, aunque el
 *     token sea impecable: puede ser una cuenta borrada.
 *  3. Que el token sea posterior a la última invalidación de esa cuenta. Es la
 *     revocación, porque un JWT emitido no se puede retirar de circulación.
 */
export async function obtenerSesion(): Promise<SesionApp | null> {
  let credencial;

  try {
    credencial = await leerCredencial();
  } catch (error) {
    // `cookies()` lanza durante la compilación para marcar la ruta como
    // dinámica: eso no es una falla y tiene que seguir subiendo.
    if (esControlDeFlujoDeNext(error)) throw error;
    console.error("[auth] no se pudo leer la sesión:", error);
    return null;
  }

  if (!credencial) return null;

  const perfil = await prisma.usuario.findUnique({
    where: { id: credencial.usuarioId },
    select: {
      id: true,
      email: true,
      nombre: true,
      rol: true,
      sesionesValidasDesde: true,
    },
  });

  if (!perfil) return null;
  if (!tokenSigueValiendo(credencial, perfil.sesionesValidasDesde)) return null;

  const { sesionesValidasDesde: _invalidadas, ...sesion } = perfil;
  return sesion;
}

/**
 * Exige sesión iniciada. Redirige a `/ingresar` si no la hay.
 *
 * Va con la marca de sesión vencida y no a `/ingresar` a secas: a las rutas
 * protegidas sólo se llega con un token bien firmado —el middleware frena al
 * resto antes—, así que si acá no hay sesión es porque la cuenta se borró o se
 * le revocaron las sesiones. Sin la marca, el middleware devolvería a la
 * persona a su panel y quedaría rebotando. Ver `RUTA_SESION_VENCIDA`.
 */
export async function requerirSesion(): Promise<SesionApp> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect(RUTA_SESION_VENCIDA);
  return sesion;
}

/** Exige rol ADMIN. Quien no lo tiene va a su propia pantalla. */
export async function requerirAdmin(): Promise<SesionApp> {
  const sesion = await requerirSesion();
  if (sesion.rol !== "ADMIN") redirect(destinoSegunRol(sesion.rol));
  return sesion;
}

/**
 * Exige rol COMERCIANTE. Quien no lo tiene va a su propia pantalla.
 *
 * El personal municipal tampoco entra: el panel muestra *el comercio de quien
 * está mirando*, y un ADMIN no tiene uno. Lo que la Municipalidad necesita ver
 * de un local lo ve desde `/admin`.
 */
export async function requerirComerciante(): Promise<SesionApp> {
  const sesion = await requerirSesion();
  if (sesion.rol !== "COMERCIANTE") redirect(destinoSegunRol(sesion.rol));
  return sesion;
}

/**
 * El comercio de quien está autenticado.
 *
 * Pide sesión pero **no** rol, a propósito: el rol lo exige quien la llama
 * (el panel, con `requerirComerciante`). No mira el estado del alta: con una
 * PENDIENTE o RECHAZADA se entra igual al panel, a ver en qué quedó. Devuelve
 * el comercio con su estado porque casi todo lo que se muestra cambia según
 * esté pendiente, aprobado o rechazado.
 *
 * Sin comercio manda al alta: quien entra por CiDiTuc tiene cuenta y no tiene
 * local, y eso no es un error sino alguien que todavía no lo pidió.
 */
export async function obtenerComercioActual(): Promise<{
  sesion: SesionApp;
  comercio: Comercio;
}> {
  const sesion = await requerirSesion();

  const comercio = await prisma.comercio.findUnique({
    where: { usuarioId: sesion.id },
  });

  if (!comercio) redirect(RUTA_ALTA_COMERCIO);

  return { sesion, comercio };
}

/**
 * Igual que `obtenerComercioActual` pero además exige rol COMERCIANTE y
 * comercio APROBADO.
 *
 * Publicar cupones y confirmar canjes no tiene sentido antes de la aprobación
 * municipal. Se miran las dos cosas —rol y estado— y no una sola, porque son
 * dos columnas que cambia el panel municipal y podrían quedar desparejas: si a
 * un comercio aprobado se lo vuelve a rechazar, lo que manda es el estado.
 * Quien todavía no está aprobado va al resumen de su panel, que es donde se
 * le cuenta en qué quedó su pedido. (No usar en esa página: se llamaría a sí
 * misma.)
 */
export async function requerirComercioAprobado(): Promise<{
  sesion: SesionApp;
  comercio: Comercio;
}> {
  const { sesion, comercio } = await obtenerComercioActual();

  if (comercio.estado !== "APROBADO") redirect("/negocios/panel");
  if (sesion.rol !== "COMERCIANTE") redirect(destinoSegunRol(sesion.rol));

  return { sesion, comercio };
}
