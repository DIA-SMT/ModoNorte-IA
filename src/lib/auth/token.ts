import { SignJWT, jwtVerify } from "jose";
import type { Rol } from "@prisma/client";

/**
 * El token de sesión.
 *
 * Es un JWT firmado con HS256 que viaja en una cookie. Lleva lo justo para que
 * el middleware decida sin consultar la base: quién es y qué rol tiene. Todo lo
 * demás se resuelve en `src/lib/session.ts`, que sí consulta.
 *
 * Esa división es deliberada (viene de FerIA, donde ya pasó por producción): el
 * middleware es la primera barrera y puede equivocarse hacia el lado permisivo
 * sin que eso sea una brecha, porque cada página y cada Server Action vuelven a
 * verificar contra la tabla `usuarios`.
 *
 * Se firma con `jose` y no con `jsonwebtoken` porque el middleware de Next corre
 * en el runtime Edge, donde no están los módulos de Node. `jose` anda en los dos.
 */

/**
 * Tres días.
 *
 * Con la renovación deslizante de abajo, para quien entra seguido se comporta
 * como una sesión que no se cae nunca. Lo que acorta es la ventana de una sesión
 * olvidada: el panel municipal aprueba comercios y pausa cupones, y se abre
 * desde máquinas de oficina compartidas.
 */
export const DURACION_SEGUNDOS = 3 * 24 * 60 * 60;

/** Datos que viajan adentro del token. */
export interface Credencial {
  usuarioId: string;
  rol: Rol;
  /** Cuándo se emitió este token. Decide cuándo conviene renovarlo. */
  emitidoEn: Date;
  /**
   * Cuándo ingresó la persona: el momento del token original, que se conserva
   * en cada renovación. Se compara contra `usuarios.sesionesValidasDesde`.
   *
   * No sirve `emitidoEn` para eso. La renovación emite un token nuevo con
   * fecha de ahora, que por lo tanto es posterior a cualquier revocación:
   * comparando la emisión, quien tuviera una sesión revocada la recuperaba con
   * sólo pedir una página pasada la mitad de su vida, y podía renovarla sin fin.
   */
  iniciadaEn: Date;
}

/**
 * Los roles válidos, para no confiar en lo que diga el token.
 *
 * Está escrita a mano y no sacada del enum de Prisma a propósito: este archivo
 * lo importa el middleware, que corre en el runtime Edge, y ahí el cliente de
 * Prisma no se puede cargar (el `import type` de arriba no cuenta: se borra al
 * compilar). El `satisfies` hace que el compilador avise si acá se escribe un
 * rol que el enum no tiene.
 */
export const ROLES = [
  "VECINO",
  "COMERCIANTE",
  "ADMIN",
] as const satisfies readonly Rol[];

/** ¿Es uno de los roles que existen? Para lo que llega de afuera. */
export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && ROLES.some((rol) => rol === valor);
}

/**
 * El secreto de firma.
 *
 * No tiene valor por defecto y no lo va a tener: un secreto por defecto es un
 * sistema sin autenticación, porque cualquiera que lea el repositorio podría
 * firmarse un token de ADMIN.
 *
 * Se lee recién al firmar o verificar, nunca al cargar el módulo: así
 * `next build` no necesita la variable para compilar.
 *
 * Se exige una longitud mínima porque HS256 no se queja de una clave corta:
 * firma igual, sólo que se puede romper a fuerza bruta.
 *
 * Se exporta para dos usos más, que se firman con este secreto y se distinguen
 * del de sesión por su propósito (`aud`): la cookie de demostración
 * (src/lib/demo-token.ts) y la de quien llega desde el botón de CiDiTuc
 * (src/lib/cidituc-pendiente.ts).
 */
export function secretoDeFirma(): Uint8Array {
  const valor = process.env.SESION_SECRETO;

  if (!valor || valor.length < 32) {
    throw new Error(
      "Falta SESION_SECRETO, o es más corta que 32 caracteres. Generá una con: openssl rand -hex 32",
    );
  }

  return new TextEncoder().encode(valor);
}

/**
 * Firma un token nuevo para esta cuenta.
 *
 * `iniciadaEn` es para la renovación, que pasa la del token que reemplaza: así
 * el token nuevo sigue diciendo cuándo ingresó la persona. Sin ella, la sesión
 * empieza ahora (un ingreso, un cambio de contraseña, un cambio de rol).
 *
 * Va en el claim propio `ini`, en segundos enteros como `iat`.
 */
export async function emitirToken(
  usuarioId: string,
  rol: Rol,
  iniciadaEn?: Date,
): Promise<string> {
  const ahora = Math.floor(Date.now() / 1000);
  const inicio = iniciadaEn
    ? Math.min(ahora, Math.floor(iniciadaEn.getTime() / 1000))
    : ahora;

  return new SignJWT({ rol, ini: inicio })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(usuarioId)
    .setIssuedAt(ahora)
    .setExpirationTime(ahora + DURACION_SEGUNDOS)
    .sign(secretoDeFirma());
}

/**
 * Verifica un token y devuelve lo que trae, o `null` si no sirve.
 *
 * Devuelve `null` y no lanza para todos los casos malos —firma inválida,
 * vencido, manipulado, ausente— porque para quien llama son todos lo mismo: no
 * hay sesión. Distinguirlos sólo serviría para contarle a quien lo intenta
 * cuánto le faltó.
 *
 * El algoritmo va fijado a propósito. Sin eso, un token que declare `alg: none`
 * o un algoritmo distinto podría pasar la verificación sin firma válida.
 */
export async function leerToken(
  token: string | undefined | null,
): Promise<Credencial | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secretoDeFirma(), {
      algorithms: ["HS256"],
    });

    // Un token con propósito (`aud`) se firmó para otra cosa —hoy, la cookie
    // de demostración, que usa este mismo secreto—: no es una sesión, traiga
    // lo que traiga adentro.
    if (payload.aud !== undefined) return null;

    const rol = payload["rol"];
    const ini = payload["ini"];
    const iat = payload.iat ?? 0;

    // El token está firmado por nosotros, pero igual se valida la forma: un rol
    // desconocido tiene que ser "sin sesión" y no un valor raro circulando por
    // las comparaciones de más arriba.
    if (!payload.sub || !esRol(rol)) {
      return null;
    }

    // Un ingreso posterior a la emisión no existe. Un token sin `ini` es uno
    // emitido antes de que el claim existiera: para ese, el ingreso es su
    // emisión, que es como se lo comparaba hasta entonces.
    if (ini !== undefined && !(Number.isInteger(ini) && (ini as number) <= iat)) {
      return null;
    }

    return {
      usuarioId: payload.sub,
      rol,
      emitidoEn: new Date(iat * 1000),
      iniciadaEn: new Date(((ini as number | undefined) ?? iat) * 1000),
    };
  } catch {
    return null;
  }
}

/**
 * ¿Conviene emitir un token nuevo?
 *
 * Renovación deslizante: pasada la mitad de la vida del token, el middleware
 * emite otro. Quien usa la plataforma no se desloguea nunca y quien la abandona
 * caduca a los tres días, sin necesidad de un refresh token aparte.
 */
export function convieneRenovar(credencial: Credencial, ahora = new Date()): boolean {
  const vividos = (ahora.getTime() - credencial.emitidoEn.getTime()) / 1000;
  return vividos > DURACION_SEGUNDOS / 2;
}
