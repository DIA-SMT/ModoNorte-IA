"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { verificarPassword } from "@/lib/auth/password";
import { abrirSesion, cerrarSesionCookie } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import {
  destinoParaCambiarClave,
  destinoPropio,
  destinoTrasIngreso,
} from "@/lib/destinos";
import {
  ejecutarAccion,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { credencialesSchema } from "@/lib/validations/auth";

/**
 * Ingreso con correo y contraseña.
 *
 * Es la puerta de la administración y la de los comerciantes a los que la
 * Municipalidad les creó una cuenta (`/admin/cuentas`) —y la de las cuentas
 * de prueba, en desarrollo—. Los vecinos entran por CiDiTuc y no tienen
 * contraseña: por eso acá no hay registro, ni lo va a haber.
 */

const DIEZ_MINUTOS = 10 * 60 * 1000;

/**
 * Tope de intentos de ingreso.
 *
 * Sin esto, el formulario es una máquina de probar contraseñas contra la cuenta
 * que aprueba comercios. bcrypt hace lento cada intento, pero «lento» son unos
 * cincuenta milisegundos: sin techo son más de un millón de intentos por día.
 *
 * Son dos topes porque frenan cosas distintas:
 *
 *  · Por correo, 8 cada diez minutos: probar muchas contraseñas contra una
 *    cuenta, venga de donde venga.
 *  · Por dirección de red, 40 cada diez minutos: probar pocas contraseñas
 *    contra muchas cuentas, que al tope por correo se le escapa.
 *
 * Cuentan **todos** los intentos, también los que salen bien. Contar sólo los
 * fallidos obligaría a decidir después de verificar, y un tope que se consulta
 * después de haber hecho el trabajo caro no frena nada.
 *
 * Lo que se cede: alguien que conoce el correo de un administrador puede
 * dejarlo sin poder entrar mientras insista. Es el costo de cualquier tope por
 * cuenta; la alternativa —no tener tope— es peor, y la sesión que ese
 * administrador ya tenga abierta sigue andando.
 */
const superaTopePorCorreo = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 8,
});

const superaTopePorOrigen = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 40,
});

const MENSAJE_TOPE =
  "Demasiados intentos de ingreso. Esperá unos minutos y volvé a probar.";

/**
 * De dónde viene la petición, para el tope por origen.
 *
 * Se lee `X-Real-IP`, que nginx **pisa** con la dirección real de quien se
 * conecta (ver scripts/vps-nginx.sh). No se usa `X-Forwarded-For`: nginx le
 * agrega la dirección al final de lo que mande el cliente, así que el primer
 * valor lo escribe quien quiera y serviría para esquivar el tope cambiándolo en
 * cada intento.
 *
 * Sin proxy adelante —en desarrollo— la cabecera no existe y todos comparten
 * una sola cuenta, que es lo correcto para una sola máquina.
 */
async function origenDeLaPeticion(): Promise<string> {
  const cabeceras = await headers();
  return cabeceras.get("x-real-ip")?.trim() || "sin-proxy";
}

export async function iniciarSesion(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const validacion = credencialesSchema.safeParse({
      email: datos.get("email"),
      password: datos.get("password"),
    });

    if (!validacion.success) return estadoDesdeZod(validacion.error);

    // Antes de tocar la base y de correr bcrypt: el tope existe para no hacer
    // ese trabajo. Se evalúan los dos siempre —sin cortocircuito— para que un
    // intento frenado por un tope igual cuente en el otro.
    const topeCorreo = superaTopePorCorreo(validacion.data.email);
    const topeOrigen = superaTopePorOrigen(await origenDeLaPeticion());

    if (topeCorreo || topeOrigen) return estadoDeError(MENSAJE_TOPE);

    const usuario = await prisma.usuario.findUnique({
      where: { email: validacion.data.email },
      select: {
        id: true,
        rol: true,
        passwordHash: true,
        claveTemporal: true,
        creadoPorId: true,
      },
    });

    // `verificarPassword` se llama **siempre**, exista o no la cuenta: con
    // `null` corre igual un bcrypt contra un hash de descarte. Si se saliera
    // antes, el tiempo de respuesta diría qué correos están registrados.
    const correcta = await verificarPassword(
      validacion.data.password,
      usuario?.passwordHash,
    );

    if (!usuario || !correcta) {
      // El mensaje no distingue «no existe» de «contraseña incorrecta» ni de
      // «esa cuenta entra por CiDiTuc», y está bien que así sea: no filtra qué
      // correos están registrados.
      return estadoDeError(
        "El correo electrónico o la contraseña no son correctos.",
      );
    }

    await abrirSesion(usuario.id, usuario.rol);

    // `volverA` llega de un campo oculto, o sea que lo escribe quien quiera:
    // los dos destinos de abajo sólo lo aceptan si es una ruta interna segura.
    const volverA = datos.get("volverA");

    // Entró con una clave que le dio la administración: antes que nada, a
    // cambiarla. Si no se lo mandara acá igual terminaría ahí —`obtenerSesion`
    // redirige desde cualquier página—, pero después de un rebote y habiendo
    // perdido a dónde iba.
    if (usuario.claveTemporal) redirect(destinoParaCambiarClave(volverA));

    redirect(
      destinoTrasIngreso(
        usuario.rol,
        volverA,
        destinoPropio({
          rol: usuario.rol,
          invitada: usuario.creadoPorId !== null,
        }),
      ),
    );
  });
}

export async function cerrarSesion(): Promise<void> {
  await cerrarSesionCookie();
  redirect("/");
}
