/**
 * Cómo se publica un número en `/datos`.
 *
 * `/datos` es público y sólo muestra **agregados**: el documento municipal
 * dice que «la información individual de clientes y negocios se mantiene bajo
 * acceso restringido». Un agregado de muy pocos casos deja de ser un agregado:
 * «2 canjes en Servicios», con un solo local de servicios y poca gente
 * registrada, es casi decir quién fue. Por eso los conteos de actividad chicos
 * no se publican exactos.
 *
 * Es lógica pura: la consulta está en `src/lib/indicadores-datos.ts`.
 */

/** Por debajo de esto, un conteo de actividad se publica como «menos de 5». */
export const UMBRAL_DE_PUBLICACION = 5;

export const TEXTO_BAJO_EL_UMBRAL = `menos de ${UMBRAL_DE_PUBLICACION}`;

export interface CifraPublica {
  /**
   * El número, si se puede publicar exacto; `null` si quedó bajo el umbral.
   * Quien dibuja no recibe el valor real de un conteo chico: no hay forma de
   * que se le escape en un `title` o en el ancho de una barra.
   */
  valor: number | null;
  /** Cómo se escribe: «1.240», «0» o «menos de 5». */
  texto: string;
}

/**
 * Un conteo de actividad (canjes), listo para publicar.
 *
 * El cero se publica: «todavía no hubo canjes» no habla de nadie. Lo que se
 * tapa es de 1 a 4.
 */
export function cifraPublica(cantidad: number): CifraPublica {
  const entero = Math.max(0, Math.floor(cantidad));

  if (entero > 0 && entero < UMBRAL_DE_PUBLICACION) {
    return { valor: null, texto: TEXTO_BAJO_EL_UMBRAL };
  }
  return { valor: entero, texto: entero.toLocaleString("es-AR") };
}

/**
 * De dónde salen los números, según qué comercios haya aprobados.
 *
 *  · `vacio`    → no hay ninguno: no hay programa que medir todavía.
 *  · `ejemplos` → todos son de ejemplo (`Comercio.esEjemplo`): los números se
 *                 muestran, con el cartel que lo dice.
 *  · `reales`   → hay al menos uno de verdad: los de ejemplo quedan **afuera**
 *                 de todas las cuentas. Un indicador municipal no puede sumar
 *                 comercios inventados a los que existen.
 */
export type OrigenDeLosDatos = "vacio" | "ejemplos" | "reales";

export function origenDeLosDatos(aprobados: {
  reales: number;
  deEjemplo: number;
}): OrigenDeLosDatos {
  if (aprobados.reales > 0) return "reales";
  return aprobados.deEjemplo > 0 ? "ejemplos" : "vacio";
}
