import { randomUUID } from "node:crypto";

import type { Rol } from "@prisma/client";

import { abrirSesion } from "@/lib/auth/sesion";
import { esRol } from "@/lib/auth/token";
import { claveDeDocumento, type PersonaCidituc } from "@/lib/cidituc";
import { prisma } from "@/lib/db";

/**
 * De una identidad de CiDiTuc a una sesión del Mercado.
 *
 * Es la parte que el documento de la Dirección no puede cubrir, porque depende
 * de cómo autentica cada app. Lo que hay que evitar es terminar con dos
 * sistemas de sesión conviviendo: CiDiTuc no reemplaza al nuestro, sino que
 * prueba quién es la persona, y con eso se abre una sesión como cualquier otra.
 *
 * **La identidad es el documento, no el correo.** El correo es apenas la clave
 * con la que se indexa la cuenta, y la persona lo puede cambiar en CiDiTuc
 * cuando quiera. Por eso primero se busca por documento: quien vuelve con otro
 * correo entra a la cuenta que ya tenía —con sus cupones y su comercio— y no
 * estrena una vacía.
 *
 * Quien entra por primera vez queda como VECINO. A COMERCIANTE lo pasa la
 * aprobación municipal de su alta, nunca el ingreso; y el ingreso tampoco le
 * baja el rol a nadie: un comerciante que entra por CiDiTuc sigue siéndolo.
 */

export type MotivoVinculo = "sin-cuenta" | "cuenta-administracion";

export type ResultadoVinculo =
  { ok: true; rol: Rol } | { ok: false; motivo: MotivoVinculo };

interface CuentaMinima {
  id: string;
  rol: Rol;
}

/**
 * Busca la cuenta por documento.
 *
 * Se compara por `claveDeDocumento` de los dos lados: el DNI sin ceros
 * adelante, sacado del CUIL cuando el documento lo es. El SQL repite la regla
 * de `claveDeDocumento`; si cambia una, cambia la otra.
 *
 * Va por SQL crudo porque esa normalización no se puede escribir como un
 * `where` de Prisma. No usa el índice de `documento` —compara una expresión—,
 * y con los usuarios de un mercado no hace falta; si algún día pesa, la salida
 * es un índice sobre la expresión, no sacar la normalización.
 *
 * Si hubiera dos cuentas con el mismo documento —no debería: la columna no es
 * única sólo porque FerIA tampoco la tiene así— gana la más antigua, que es la
 * que tiene la historia.
 */
// Exportada para poder probarla contra la base sin pasar por el ingreso.
export async function cuentaPorDocumento(
  documento: string,
): Promise<CuentaMinima | null> {
  const clave = claveDeDocumento(documento);
  if (!clave) return null;

  const filas = await prisma.$queryRaw<Array<{ id: string; rol: string }>>`
    SELECT id, rol
    FROM (
      SELECT id::text AS id, rol::text AS rol, "creadoEn",
             regexp_replace(documento, '[^0-9]', '', 'g') AS digitos
      FROM usuarios
      WHERE documento IS NOT NULL
    ) AS cuentas
    WHERE ltrim(
      CASE WHEN length(digitos) = 11 THEN substr(digitos, 3, 8) ELSE digitos END,
      '0'
    ) = ${clave}
    ORDER BY "creadoEn" ASC
    LIMIT 1
  `;

  const fila = filas[0];
  // El rol llega como texto desde SQL crudo: se valida en vez de creerle.
  if (!fila || !esRol(fila.rol)) return null;

  return { id: fila.id, rol: fila.rol };
}

/**
 * Correo con el que se indexa la cuenta cuando no se puede usar el de CiDiTuc:
 * porque no trae uno, o porque ese correo ya es de la cuenta de otra persona.
 *
 * No recibe mensajes y no se usa para recuperar nada: quien entra por CiDiTuc,
 * entra por CiDiTuc. `.invalid` es un dominio reservado que no existe ni puede
 * existir, así que nadie puede registrarlo para recibir lo que se mande ahí.
 */
function correoDeRespaldo(documento: string): string {
  return `cidituc-${claveDeDocumento(documento)}@cidituc.invalid`;
}

/**
 * ¿Se puede entrar a esta cuenta por haber coincidido en el correo?
 *
 * Sólo si es una cuenta «en blanco», que todavía no es de nadie en particular:
 *
 *  · **Sin documento.** Si ya tiene uno —distinto, porque con el mismo se
 *    habría encontrado antes— ese correo es de otra persona, o lo fue, y
 *    pisarle el documento sería regalarle la cuenta a quien llegó después.
 *  · **Sin contraseña.** Una cuenta con contraseña ya tiene un dueño que entra
 *    por la otra puerta; abrirle una segunda por un correo sin verificar es
 *    dársela a un tercero.
 *  · **Que no sea de ejemplo.** Las cuentas del seed usan el dominio reservado
 *    `.invalid`, y son dueñas de comercios aprobados que se ven en el sitio. No
 *    son de ninguna persona: nadie tiene que poder quedárselas anotándose en
 *    CiDiTuc con ese correo.
 */
function seEnganchaPorCorreo(cuenta: {
  email: string;
  documento: string | null;
  passwordHash: string | null;
}): boolean {
  return (
    !cuenta.documento &&
    !cuenta.passwordHash &&
    !cuenta.email.toLowerCase().endsWith(".invalid")
  );
}

/**
 * Quién es la persona de esta cuenta según CiDiTuc, o `null` si la cuenta no
 * viene de ahí (las que creó la Dirección a mano no tienen documento).
 *
 * `dni` es para mostrárselo a ella misma: sale del CUIL cuando CiDiTuc manda
 * uno.
 */
export async function identidadDeCidituc(
  usuarioId: string,
): Promise<{ nombre: string; dni: string } | null> {
  const cuenta = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { nombre: true, documento: true },
  });
  if (!cuenta?.documento) return null;
  return { nombre: cuenta.nombre, dni: claveDeDocumento(cuenta.documento) };
}

/** ¿Es el error de Prisma por una restricción única (P2002)? */
function esChoqueDeUnicidad(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Encuentra o crea la cuenta de esta persona y le deja la sesión abierta.
 *
 * Tres caminos, en este orden:
 *
 *  1. **Ya hay una cuenta con ese documento.** Se entra a esa, con el rol que
 *     tenga.
 *  2. **No, pero hay una con el correo que trae CiDiTuc** y se puede enganchar
 *     (ver `seEnganchaPorCorreo`): se le anota el documento y se entra a esa.
 *     Es la cuenta de un comerciante que el municipio cargó a mano antes de
 *     que entrara nunca.
 *  3. **No hay ninguna:** se crea como VECINO, sin contraseña.
 *
 * El paso 2 es el delicado. El correo que manda CiDiTuc lo escribió la persona
 * al registrarse allá, y **no nos consta que alguien lo haya verificado**: si
 * alcanzara con coincidir en el correo, cualquiera que se anote en CiDiTuc con
 * el correo de otro entraría a la cuenta de ese otro. Por eso:
 *
 *  · **Una cuenta ADMIN no se engancha por correo, nunca**, y el ingreso se
 *    corta con un mensaje propio. Un ADMIN puede entrar por CiDiTuc si su
 *    cuenta tiene cargado el documento (`npm run db:admin -- … --documento`),
 *    porque el documento sí lo valida CiDiTuc; si no, entra con contraseña.
 *  · Las demás cuentas que no se pueden enganchar no cortan el ingreso: la
 *    persona entra igual, a una cuenta nueva con un correo de respaldo.
 */
export async function vincularPersona(
  persona: PersonaCidituc,
): Promise<ResultadoVinculo> {
  const conocida = await cuentaPorDocumento(persona.documento);

  if (conocida) {
    await abrirSesion(conocida.id, conocida.rol);
    return { ok: true, rol: conocida.rol };
  }

  let email = persona.email ?? correoDeRespaldo(persona.documento);

  if (persona.email) {
    const porCorreo = await prisma.usuario.findUnique({
      where: { email: persona.email },
      select: {
        id: true,
        rol: true,
        email: true,
        documento: true,
        passwordHash: true,
      },
    });

    if (porCorreo) {
      if (porCorreo.rol === "ADMIN") {
        // No se registra el correo: alcanza con saber que pasó.
        console.warn(
          "[cidituc] se rechazó enganchar por correo una cuenta de administración",
        );
        return { ok: false, motivo: "cuenta-administracion" };
      }

      if (seEnganchaPorCorreo(porCorreo)) {
        await prisma.usuario.update({
          where: { id: porCorreo.id },
          data: { documento: persona.documento },
        });
        await abrirSesion(porCorreo.id, porCorreo.rol);
        return { ok: true, rol: porCorreo.rol };
      }

      // Ese correo ya es de otra cuenta que no se puede tocar: la persona
      // entra igual, a una cuenta propia.
      email = correoDeRespaldo(persona.documento);
    }
  }

  /*
    Cuenta sin contraseña: a ésta se entra por CiDiTuc y nada más.
    `passwordHash` queda nulo y el formulario de ingreso no la abre nunca.

    El documento se guarda tal como lo mandó CiDiTuc, que ya viene en dígitos.
    Es la clave con la que `cuentaPorDocumento` reconoce a quien vuelve.
  */
  const id = randomUUID();
  try {
    const creada = await prisma.usuario.create({
      select: { id: true, rol: true },
      data: {
        id,
        email,
        nombre: persona.nombre ?? "Vecino",
        rol: "VECINO",
        documento: persona.documento,
      },
    });

    await abrirSesion(creada.id, creada.rol);
    return { ok: true, rol: creada.rol };
  } catch (error) {
    // Dos pestañas volviendo de CiDiTuc a la vez: la otra creó la cuenta entre
    // nuestra búsqueda y nuestro alta. No es un error, es la misma persona.
    if (!esChoqueDeUnicidad(error)) throw error;

    const reciente = await cuentaPorDocumento(persona.documento);
    if (!reciente) return { ok: false, motivo: "sin-cuenta" };

    await abrirSesion(reciente.id, reciente.rol);
    return { ok: true, rol: reciente.rol };
  }
}
