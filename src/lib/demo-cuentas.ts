/**
 * Las tres cuentas de demostración: una por rol.
 *
 * ⚠️ **Sólo servidor.** No lo importa ningún componente de cliente: si lo
 * hiciera, los correos de estas cuentas bajarían al navegador de cualquiera
 * que abra el sitio, con la demostración prendida o apagada. En FerIA las
 * credenciales de los accesos rápidos terminaron así en el bundle de
 * producción (ver `src/lib/accesos-demo.ts` de aquel repositorio).
 *
 * Es **la única definición**: la leen la aplicación (para reconocer una sesión
 * de demostración y para saber a qué cuenta entra cada botón) y el script
 * `prisma/cuentas-demo.ts` (para crearlas y borrarlas), que lo importa por
 * ruta relativa, igual que el seed importa `ejemplos.ts`. Por eso este archivo
 * **no importa nada**: ni alias `@/…`, que `tsx` no resuelve, ni el cliente de
 * Prisma. Si el script creara una cuenta con un correo y la aplicación buscara
 * otro, el botón no abriría nada; peor sería al revés: que la aplicación
 * dejara de reconocer como «de demostración» una cuenta ADMIN que sigue en la
 * base.
 *
 * Por qué estas cuentas no se pueden abrir por ninguna otra puerta:
 *
 *  · **No tienen contraseña** (`passwordHash` nulo): el formulario de correo y
 *    contraseña no las abre con ninguna clave, porque no hay contra qué
 *    comparar. No hay nada que filtrar, adivinar ni dejar escrito en un
 *    README.
 *  · **Sus correos terminan en `.invalid`**, un dominio reservado que no
 *    existe ni puede existir: nadie puede anotarse en CiDiTuc con ese correo y
 *    quedarse con la cuenta (`seEnganchaPorCorreo`, en
 *    `src/lib/cidituc-vecino.ts`, las deja afuera), y no tienen documento.
 *
 * La única puerta es `ingresarComoDemo` (src/actions/demo.ts), y esa puerta
 * tiene fecha de vencimiento.
 */

export type RolDeDemo = "VECINO" | "COMERCIANTE" | "ADMIN";

export interface CuentaDeDemo {
  rol: RolDeDemo;
  email: string;
  /** Lo que se ve en la barra y en «Actividad». Dice que es de demostración
   *  para que nadie lea una decisión suya como la de una persona real. */
  nombre: string;
  /** Lo que dice su botón en la pantalla de ingreso. */
  etiqueta: string;
  /** Una línea para el botón: a dónde lleva. */
  detalle: string;
}

/** En el orden en que se muestran los botones. */
export const ROLES_DE_DEMO = ["VECINO", "COMERCIANTE", "ADMIN"] as const;

export const CUENTAS_DE_DEMO: Record<RolDeDemo, CuentaDeDemo> = {
  VECINO: {
    rol: "VECINO",
    email: "demo-vecino@demo.invalid",
    nombre: "Vecina de demostración",
    etiqueta: "Vecino",
    detalle: "Pide y canjea cupones",
  },
  COMERCIANTE: {
    rol: "COMERCIANTE",
    email: "demo-comerciante@demo.invalid",
    nombre: "Comerciante de demostración",
    etiqueta: "Comerciante",
    detalle: "Panel del local y mostrador",
  },
  ADMIN: {
    rol: "ADMIN",
    email: "demo-admin@demo.invalid",
    nombre: "Administración de demostración",
    etiqueta: "Administración",
    detalle: "Panel municipal",
  },
};

/** El local del comerciante de demostración. El script lo crea y lo borra. */
export const COMERCIO_DE_DEMO = {
  slug: "demo-local",
  nombre: "Local de demostración",
} as const;

/** ¿Es uno de los tres roles que tienen botón? Para lo que llega en un
 *  formulario, que lo escribe quien quiera. */
export function esRolDeDemo(valor: unknown): valor is RolDeDemo {
  return (
    typeof valor === "string" && ROLES_DE_DEMO.some((rol) => rol === valor)
  );
}

/**
 * ¿Ese correo es el de una cuenta de demostración?
 *
 * Es la pregunta que hace `src/lib/session.ts` en cada lectura de sesión. Se
 * compara contra la lista exacta y no «termina en `@demo.invalid`»: lo que
 * decide que una sesión muera con la demostración tiene que ser una lista
 * cerrada, no un patrón que mañana alguien estire.
 */
export function esCorreoDeDemo(email: string): boolean {
  const normalizado = email.trim().toLowerCase();
  return ROLES_DE_DEMO.some(
    (rol) => CUENTAS_DE_DEMO[rol].email === normalizado,
  );
}
