"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { abrirSesion } from "@/lib/auth/sesion";
import { borradoCookie } from "@/lib/cookies";
import { prisma } from "@/lib/db";
import { demoActual } from "@/lib/demo";
import { CUENTAS_DE_DEMO, esRolDeDemo } from "@/lib/demo-cuentas";
import { COOKIE_DEMO } from "@/lib/demo-enlace";
import { demoEnEsteNavegador } from "@/lib/demo-navegador";
import { destinoTrasIngreso, RUTA_INGRESO } from "@/lib/destinos";
import { crearLimiteDeRitmo, origenDeRed } from "@/lib/limite-de-ritmo";

/**
 * Los accesos de demostración: entrar con un clic a una de las tres cuentas
 * de prueba.
 *
 * Una Server Action no es un botón: es un `POST` que cualquiera puede armar a
 * mano con la cabecera `Next-Action`, haya visto o no la pantalla. Que los
 * botones sólo se dibujen para algunos navegadores no protege nada por sí
 * solo. Por eso `ingresarComoDemo` **vuelve a verificar todo** y no confía en
 * nada de lo que decidió la página.
 *
 * Cuando se niega, se niega en silencio: redirige a `/ingresar` a secas, que
 * es lo mismo que le pasa a cualquier formulario que no corresponde. No hay un
 * «la demostración venció» para quien no debería saber que hubo una.
 */

/**
 * Tope de ingresos de demostración: 60 cada diez minutos por dirección de red.
 *
 * Es generoso porque probar es justamente entrar y salir muchas veces, de a
 * varios y desde la misma oficina. Lo que frena es un script: cada ingreso
 * emite una sesión y consulta la base.
 */
const superaTopeDeIngresos = crearLimiteDeRitmo({
  ventanaMs: 10 * 60 * 1000,
  maximo: 60,
});

/** Lo que el bloque de `/ingresar` sabe explicar. Ver `AccesosDemo`. */
const AVISO_ESPERA = `${RUTA_INGRESO}?demo=espera`;
const AVISO_SIN_CUENTAS = `${RUTA_INGRESO}?demo=sin-cuentas`;
const AVISO_ERROR = `${RUTA_INGRESO}?demo=error`;

/**
 * Abre sesión en la cuenta de demostración del rol pedido.
 *
 * En orden, y cada paso corta:
 *
 *  1. **La demostración existe ahora.** Las dos variables, la llave bien
 *     formada, la fecha sin pasar y a no más de 31 días (`demoActual`).
 *  2. **El tope de ritmo**, antes de verificar firmas y de tocar la base.
 *  3. **Este navegador abrió el enlace secreto**: trae la cookie firmada, sin
 *     vencer y de la llave actual (`demoEnEsteNavegador`).
 *  4. **El rol es uno de los tres de la lista fija.** Llega en un campo
 *     oculto, o sea que lo escribe quien quiera.
 *  5. **La cuenta existe, tiene ese rol y no tiene contraseña.** Se busca por
 *     su correo fijo; las tres condiciones van en el `where`. Si alguien le
 *     puso una contraseña o le cambió el rol, ya no es la cuenta que creó
 *     `npm run db:demo` y no se entra: se pide volver a correr el script.
 *
 * Acá no hay ninguna contraseña que verificar, guardar ni filtrar: la
 * credencial es haber abierto el enlace, y vence sola.
 *
 * El rol con el que se abre la sesión es el de la lista, que el `where`
 * acaba de confirmar contra la base.
 */
export async function ingresarComoDemo(datos: FormData): Promise<void> {
  const estado = demoActual();
  if (!estado.existe) redirect(RUTA_INGRESO);

  if (superaTopeDeIngresos(origenDeRed(await headers()))) {
    // El aviso sólo lo muestra la página a quien tiene la activación; para
    // el resto ese parámetro no significa nada.
    redirect(AVISO_ESPERA);
  }

  if (!(await demoEnEsteNavegador(estado))) redirect(RUTA_INGRESO);

  const rol = datos.get("rol");
  if (!esRolDeDemo(rol)) redirect(RUTA_INGRESO);

  let cuenta: { id: string } | null;

  try {
    cuenta = await prisma.usuario.findFirst({
      where: {
        email: CUENTAS_DE_DEMO[rol].email,
        rol,
        passwordHash: null,
      },
      select: { id: true },
    });
  } catch (error) {
    // La base no respondió. Sólo el nombre del error: el mensaje de Prisma
    // trae el servidor y la consulta. A la pantalla, un aviso y no un 500.
    console.error(
      "[demo] no se pudo buscar la cuenta de demostración:",
      error instanceof Error ? error.name : "error desconocido",
    );
    redirect(AVISO_ERROR);
  }

  if (!cuenta) redirect(AVISO_SIN_CUENTAS);

  await abrirSesion(cuenta.id, rol);
  // Como el ingreso con contraseña: vuelve a donde iba (por ejemplo, al QR de
  // una caja que escaneó sin sesión) si es una ruta interna para ese rol.
  redirect(destinoTrasIngreso(rol, datos.get("volverA")));
}

/**
 * «Quitar de este navegador»: borra la cookie de activación.
 *
 * Es para la máquina prestada: después de esto, ese navegador vuelve a ver
 * `/ingresar` como cualquiera, hasta que abra el enlace otra vez. No cierra
 * Si había una sesión de demostración abierta, deja de valer con esto (ver
 * `laDemoSostieneLaSesion`). No verifica nada: lo único que puede hacer
 * quien la llame es borrarse su propia cookie.
 */
export async function quitarDemoDeEsteNavegador(): Promise<void> {
  const almacen = await cookies();
  almacen.set({ ...borradoCookie(COOKIE_DEMO), value: "", maxAge: 0 });
  redirect(RUTA_INGRESO);
}
