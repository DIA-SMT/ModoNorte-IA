import { redirect } from "next/navigation";
import type { Comercio, Rol } from "@prisma/client";

import { leerCredencial, tokenSigueValiendo } from "@/lib/auth/sesion";
import { esRol } from "@/lib/auth/token";
import { prisma } from "@/lib/db";
import { demoActual, laDemoSostieneLaSesion } from "@/lib/demo";
import { esCorreoDeDemo } from "@/lib/demo-cuentas";
import { demoEnEsteNavegador } from "@/lib/demo-navegador";
import {
  destinoSegunRol,
  RUTA_ALTA_COMERCIO,
  RUTA_CAMBIO_DE_CLAVE,
  RUTA_SESION_VENCIDA,
} from "@/lib/destinos";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import { esUuid } from "@/lib/filtros-publicos";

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
  /**
   * ¿La cuenta entra con correo y contraseña? Las de CiDiTuc no tienen una.
   * Es sólo el sí o el no: el hash no sale de la base (ver `leerSesion`).
   */
  tieneClave: boolean;
  /**
   * La contraseña la puso la administración y todavía no se cambió.
   *
   * De `obtenerSesion` y de todo lo que cuelga de ella sale siempre en
   * `false`: con `true` no devuelven una sesión, redirigen. Sólo
   * `leerSesion` puede devolverla en `true`.
   */
  claveTemporal: boolean;
  /**
   * Es una de las tres cuentas de demostración (src/lib/demo-cuentas.ts).
   *
   * Sirve para dos cosas: que la barra lo diga bien claro («Demostración») y
   * que las acciones que una cuenta así no puede hacer —crear cuentas,
   * restablecer claves— se nieguen. Si llega en `true`, la demostración
   * existe en este instante y este navegador tiene la activación vigente:
   * sin las dos cosas `leerSesion` no devuelve la sesión.
   */
  esDemo: boolean;
}

/** La fila de `usuarios` tal como la devuelve la consulta de `leerSesion`. */
interface FilaDeSesion {
  id: string;
  email: string;
  nombre: string;
  rol: string;
  sesionesValidasDesde: Date;
  claveTemporal: boolean;
  tieneClave: boolean;
}

/**
 * La sesión tal cual está, **sin exigir que la clave ya se haya cambiado**.
 *
 * Es la capa de abajo de `obtenerSesion`, y fuera de este archivo la usan
 * sólo dos lugares: la página `/cuenta/clave` y su acción, que son justamente
 * a donde va quien tiene la clave temporal. Todo lo demás usa `obtenerSesion`
 * o las `requerir…`: si una página nueva llamara a ésta, dejaría entrar a
 * quien todavía no cambió la clave que le dieron.
 *
 * Verifica cuatro cosas, y las cuatro hacen falta:
 *
 *  1. Que el token esté bien firmado y no haya vencido.
 *  2. Que la cuenta siga existiendo. Sin perfil no hay sesión válida, aunque el
 *     token sea impecable: puede ser una cuenta borrada.
 *  3. Que el token sea posterior a la última invalidación de esa cuenta. Es la
 *     revocación, porque un JWT emitido no se puede retirar de circulación.
 *  4. **Si la cuenta es de demostración, que la demostración exista ahora y
 *     que este navegador tenga la activación vigente.** Una sesión abierta
 *     con un acceso de demostración no sobrevive al vencimiento ni a que se
 *     apague: el token dura tres días y se renueva solo, así que sin esta
 *     línea quien entró como ADMIN de demostración el último día seguiría
 *     adentro indefinidamente, con el enlace y los botones ya desaparecidos.
 *     Por qué además se pide la activación está en `laDemoSostieneLaSesion`
 *     (src/lib/demo.ts). Va acá porque es el único lugar por donde pasa toda
 *     lectura de sesión —páginas y acciones—; el middleware no consulta la
 *     base y no sabe de qué cuenta es un token. Lo que ve la persona es lo
 *     mismo que con una sesión revocada: vuelve a `/ingresar` y el middleware
 *     le borra la cookie (`RUTA_SESION_VENCIDA`).
 *
 * Va por SQL crudo por una sola columna: `tieneClave` es `"passwordHash" IS
 * NOT NULL`, calculado en la base. Con un `select` de Prisma habría que traer
 * el hash a cada página sólo para ver si existe, y la regla es que el hash no
 * sale de la base más que para verificar una contraseña.
 */
export async function leerSesion(): Promise<SesionApp | null> {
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

  // El token lo firmamos nosotros, pero la columna es `uuid` y un texto que
  // no lo es no daría «no encontrado»: haría fallar la consulta.
  if (!esUuid(credencial.usuarioId)) return null;

  const filas = await prisma.$queryRaw<FilaDeSesion[]>`
    SELECT id::text AS id,
           email,
           nombre,
           rol::text AS rol,
           "sesionesValidasDesde",
           "claveTemporal",
           ("passwordHash" IS NOT NULL) AS "tieneClave"
    FROM usuarios
    WHERE id = ${credencial.usuarioId}::uuid
    LIMIT 1
  `;

  const perfil = filas[0];
  // El rol llega como texto desde SQL crudo: se valida en vez de creerle.
  if (!perfil || !esRol(perfil.rol)) return null;
  if (!tokenSigueValiendo(credencial, perfil.sesionesValidasDesde)) return null;

  // Se pregunta en cada lectura, y no al abrir la sesión: lo que tiene que
  // cortar es el paso del tiempo, sin que nadie haga nada. La cookie de
  // activación sólo se mira para las cuentas de demostración: a las demás
  // esto no les agrega ni una verificación de firma.
  const esDemo = esCorreoDeDemo(perfil.email);

  if (esDemo) {
    const estado = demoActual();
    const activado = (await demoEnEsteNavegador(estado)) !== null;
    if (!laDemoSostieneLaSesion(perfil.email, estado, activado)) return null;
  }

  return {
    id: perfil.id,
    email: perfil.email,
    nombre: perfil.nombre,
    rol: perfil.rol,
    tieneClave: perfil.tieneClave,
    claveTemporal: perfil.claveTemporal,
    esDemo,
  };
}

/**
 * Sesión completa, o `null` si no hay nadie autenticado.
 *
 * **Con clave temporal no devuelve la sesión: redirige a cambiarla.** Es el
 * único lugar donde está esa regla, y por eso alcanza a todo: las páginas con
 * sesión, las públicas que la leen para la barra, y las Server Actions —en
 * una acción, la redirección es la negativa: no llega a leer el formulario—.
 * Quien entró con una clave que conoce otra persona no puede hacer nada más
 * que cambiarla o salir («Salir» no lee la sesión: sólo borra la cookie).
 *
 * No hay bucle porque `/cuenta/clave` no pasa por acá: usa `leerSesion`.
 *
 * El middleware no participa: no consulta la base, y esto no viaja en el
 * token. Una clave se cambia una vez; no vale una consulta por petición en el
 * middleware ni un dato más para mantener sincronizado en el token.
 */
export async function obtenerSesion(): Promise<SesionApp | null> {
  const sesion = await leerSesion();
  if (sesion?.claveTemporal) redirect(RUTA_CAMBIO_DE_CLAVE);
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
