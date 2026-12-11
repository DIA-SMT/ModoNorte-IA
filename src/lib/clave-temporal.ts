import { randomBytes } from "node:crypto";

import { ALFABETO_DEL_CODIGO_CORTO } from "@/lib/canjes";

/**
 * La clave temporal que la administración le entrega a un comerciante.
 *
 * La genera el sistema y no la escribe el administrador: una clave inventada
 * por una persona es «Mercado2026», y la misma para todos. Sólo servidor.
 */

/**
 * El mismo alfabeto que el código corto de un canje: 27 caracteres que no se
 * confunden al leerlos de una pantalla ni al dictarlos por teléfono (sin 0/O,
 * sin 1/I/L, y uno solo de cada par parecido). Esta clave se pasa de una
 * persona a otra, así que el criterio es el mismo.
 */
export const ALFABETO_DE_CLAVE_TEMPORAL = ALFABETO_DEL_CODIGO_CORTO;

/**
 * Doce caracteres: 27¹² ≈ 1,5 × 10¹⁷ combinaciones (unos 57 bits). Con el tope
 * de intentos del ingreso —8 cada diez minutos por correo— no se recorre; y
 * dura poco, porque hay que cambiarla en el primer ingreso.
 */
export const LARGO_DE_CLAVE_TEMPORAL = 12;

/**
 * Una clave temporal nueva.
 *
 * `randomBytes` con descarte, no `byte % 27`: 256 no es múltiplo de 27, y el
 * resto a secas haría que los primeros caracteres del alfabeto salieran más
 * seguido. Se descartan los bytes que caen en el tramo incompleto.
 */
export function generarClaveTemporal(): string {
  const alfabeto = ALFABETO_DE_CLAVE_TEMPORAL;
  const techo = 256 - (256 % alfabeto.length);

  let clave = "";
  while (clave.length < LARGO_DE_CLAVE_TEMPORAL) {
    for (const byte of randomBytes(LARGO_DE_CLAVE_TEMPORAL * 2)) {
      if (byte >= techo) continue;
      clave += alfabeto.charAt(byte % alfabeto.length);
      if (clave.length === LARGO_DE_CLAVE_TEMPORAL) break;
    }
  }
  return clave;
}
