"use server";

import { redirect } from "next/navigation";

import { hashearPassword, verificarPassword } from "@/lib/auth/password";
import { abrirSesion, instanteDeInvalidacion } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import {
  destinoPropio,
  destinoTrasIngreso,
  RUTA_CAMBIO_DE_CLAVE,
  RUTA_SESION_VENCIDA,
} from "@/lib/destinos";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import {
  camposDeTexto,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { leerSesion } from "@/lib/session";
import {
  CAMPOS_DE_CAMBIO_DE_CLAVE,
  cambioDeClaveSchema,
} from "@/lib/validations/cuenta";

/**
 * Lo que cada quien hace sobre su propia cuenta. Hoy, cambiar la contraseña.
 *
 * Es el único lugar, junto con la página `/cuenta/clave`, que lee la sesión
 * con `leerSesion` y no con `obtenerSesion`: tiene que atender justamente a
 * quien todavía tiene la clave temporal, que es a quien `obtenerSesion`
 * redirige.
 */

/**
 * Tope de intentos de cambio por cuenta: 8 cada diez minutos, el mismo número
 * que el ingreso por correo.
 *
 * Este formulario verifica la contraseña actual, así que sin tope es otra
 * máquina de probar contraseñas: quien encuentra una sesión abierta en una
 * máquina compartida podría adivinar la clave para quedarse con la cuenta. Se
 * cuenta cada intento que llega a comparar la clave actual —no los que
 * rebotan antes por estar mal escritos—; el que acierta termina ahí, así que
 * en los hechos lo que se cuenta son los errados.
 */
const superaTopeDeCambios = crearLimiteDeRitmo({
  ventanaMs: 10 * 60 * 1000,
  maximo: 8,
});

/** La palabra que deja en la URL un cambio hecho por decisión propia. */
const AVISO_DE_CAMBIO = "cambiada";

/**
 * Cambia la contraseña de quien está en sesión.
 *
 *  1. **Exige la actual.** Una sesión abierta no alcanza para cambiar la
 *     clave: si alcanzara, un descuido de un minuto se convertiría en una
 *     cuenta perdida.
 *  2. La nueva tiene que ser distinta, y se compara **contra el hash**: así
 *     también se frena el caso en que las dos difieren recién después del
 *     byte 72, que para bcrypt son la misma.
 *  3. La escritura lleva el hash leído en su `WHERE`: si mientras tanto la
 *     administración restableció la clave, este cambio no la pisa.
 *  4. **Cierra las demás sesiones** (`sesionesValidasDesde`) y reemite la de
 *     este navegador, para no sacar también a quien acaba de cambiarla.
 *
 * Los errores no llevan el texto de ninguna excepción, y ninguna de las tres
 * claves se escribe en un log.
 */
export async function cambiarClave(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  try {
    const sesion = await leerSesion();
    if (!sesion) redirect(RUTA_SESION_VENCIDA);

    if (!sesion.tieneClave) {
      return estadoDeError(
        "Tu cuenta ingresa con CiDiTuc: no tiene una contraseña que cambiar.",
      );
    }

    const validacion = cambioDeClaveSchema.safeParse(
      camposDeTexto(datos, CAMPOS_DE_CAMBIO_DE_CLAVE),
    );
    if (!validacion.success) return estadoDesdeZod(validacion.error);
    const { actual, nueva } = validacion.data;

    if (superaTopeDeCambios(sesion.id)) {
      return estadoDeError(
        "Demasiados intentos. Esperá unos minutos y volvé a probar.",
      );
    }

    const cuenta = await prisma.usuario.findUnique({
      where: { id: sesion.id },
      select: {
        rol: true,
        passwordHash: true,
        claveTemporal: true,
        creadoPorId: true,
      },
    });

    const hashActual = cuenta?.passwordHash;

    if (!cuenta || !(await verificarPassword(actual, hashActual)) || !hashActual) {
      return {
        ok: false,
        mensaje: "No se cambió la contraseña.",
        errores: { actual: ["La contraseña actual no es correcta."] },
      };
    }

    if (await verificarPassword(nueva, hashActual)) {
      return {
        ok: false,
        mensaje: "No se cambió la contraseña.",
        errores: {
          nueva: ["La contraseña nueva tiene que ser distinta de la actual."],
        },
      };
    }

    const { count } = await prisma.usuario.updateMany({
      where: { id: sesion.id, passwordHash: hashActual },
      data: {
        passwordHash: await hashearPassword(nueva),
        claveTemporal: false,
        sesionesValidasDesde: instanteDeInvalidacion(),
      },
    });

    if (count !== 1) {
      return estadoDeError(
        "Tu contraseña cambió mientras completabas esto, así que no se aplicó nada. Volvé a ingresar y probá de nuevo.",
      );
    }

    // El token viejo de este navegador acaba de quedar invalidado junto con
    // los demás: se emite uno nuevo, con el rol que dice la base.
    await abrirSesion(sesion.id, cuenta.rol);

    // Venía obligado por la clave temporal: sigue viaje a donde iba, o al
    // paso que le toca. Si la cambió porque quiso, se queda y se le avisa.
    if (cuenta.claveTemporal) {
      redirect(
        destinoTrasIngreso(
          cuenta.rol,
          datos.get("volverA"),
          destinoPropio({
            rol: cuenta.rol,
            invitada: cuenta.creadoPorId !== null,
          }),
        ),
      );
    }

    redirect(`${RUTA_CAMBIO_DE_CLAVE}?aviso=${AVISO_DE_CAMBIO}`);
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    // Sólo el nombre: el mensaje de un error de la base puede traer los
    // argumentos de la consulta, y acá uno de ellos es un hash.
    console.error(
      "[cuenta] no se pudo cambiar la clave:",
      error instanceof Error ? error.name : "error desconocido",
    );
    return estadoDeError(
      "No pudimos cambiar la contraseña. Probá de nuevo en un momento.",
    );
  }
}
