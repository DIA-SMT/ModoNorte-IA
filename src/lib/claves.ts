import type { EstadoFormulario } from "@/lib/form";

/**
 * Las reglas de una contraseña elegida por la persona, y cómo se muestra una
 * clave temporal.
 *
 * Es lógica pura y no importa nada de Node: lo usan el servidor (para validar)
 * y los formularios (para decir las reglas antes de que alguien se equivoque).
 * La generación de la clave temporal, que sí necesita `node:crypto`, está en
 * `clave-temporal.ts`.
 */

/**
 * Diez como mínimo: la clave temporal que entrega la Municipalidad tiene doce
 * caracteres al azar, y la que la reemplaza no puede ser mucho más débil.
 *
 * Doscientos como máximo: es un tope contra envíos desmedidos, no una regla
 * de seguridad. bcrypt sólo mira los primeros 72 bytes; lo que pase de ahí no
 * suma ni resta.
 */
export const CLAVE_MINIMA = 10;
export const CLAVE_MAXIMA = 200;

/** Las reglas, escritas una sola vez para el formulario y para los errores. */
export const REGLAS_DE_CLAVE: readonly string[] = [
  `Tiene que tener al menos ${CLAVE_MINIMA} caracteres (y no más de ${CLAVE_MAXIMA}).`,
  "Tiene que ser distinta de la que usás ahora.",
  "Puede llevar letras, números, espacios y símbolos: una frase larga sirve.",
];

/**
 * «ACDEFGHJKMNP» → «ACDE FGHJ KMNP», para leerla o dictarla.
 *
 * Es sólo para mostrar: la clave no lleva espacios, y lo que se copia al
 * portapapeles es el texto sin agrupar.
 */
export function agruparClave(clave: string): string[] {
  return clave.match(/.{1,4}/g) ?? [];
}

/**
 * El estado que devuelven las dos acciones que generan una clave temporal
 * (crear una cuenta, restablecer una clave).
 *
 * `clave` viaja **una sola vez**, en la respuesta de la acción, y vive en la
 * memoria de la página hasta que se la recarga o se la cierra. No se guarda
 * en ningún lado: ni en la URL, ni en la base (sólo su hash), ni en el
 * registro.
 */
export interface EstadoDeClaveGenerada extends EstadoFormulario {
  generada?: {
    clave: string;
    /** De quién es, para que no se le pase la clave a otra persona. */
    nombre: string;
    email: string;
  };
}

export const ESTADO_INICIAL_DE_CLAVE: EstadoDeClaveGenerada = {};
