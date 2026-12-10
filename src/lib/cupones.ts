import type { EstadoComercio, EstadoCupon } from "@prisma/client";

/**
 * Cuándo un cupón está «a la vista».
 *
 * Es lógica pura —entra un cupón y un instante, sale un estado— y es **la**
 * regla: la usan las pantallas para decidir qué mostrar y la va a usar el canje
 * (fase D) para decidir si emite un código.
 *
 * La misma regla está escrita otra vez, como filtro de SQL, en
 * `filtroALaVista` (src/lib/consultas-publicas.ts): un listado no puede traer
 * todos los cupones de la base para descartarlos acá. Son dos lugares y tienen
 * que decir lo mismo; quien cambie uno cambia el otro.
 *
 * Sólo se importan **tipos** de Prisma, así que esto se puede usar desde
 * cualquier lado y probar sin base.
 */

/**
 * Lo que un visitante puede saber de un cupón.
 *
 *  · `vigente`      → a la vista: se puede pedir.
 *  · `todavia-no`   → publicado, pero su vigencia no empezó.
 *  · `vencido`      → publicado, pero su vigencia terminó.
 *  · `agotado`      → tenía un tope de canjes y se alcanzó.
 *  · `pausado`      → lo sacó de la vista el comerciante o la Municipalidad.
 *  · `no-publicado` → borrador, finalizado o de un comercio sin aprobar: para
 *                     el público no existe.
 */
export type EstadoPublicoCupon =
  "vigente" | "todavia-no" | "vencido" | "agotado" | "pausado" | "no-publicado";

/** Los campos que hacen falta para decidir. */
export interface CuponParaEstado {
  estado: EstadoCupon;
  pausadoPorAdmin: boolean;
  vigenteDesde: Date;
  vigenteHasta: Date;
  cupoTotal: number | null;
  canjesRealizados: number;
  /**
   * El estado del comercio del cupón, si se lo trajo. Cuando viene, tiene que
   * ser APROBADO: el cupón de un local rechazado no se muestra por más
   * publicado que esté. Es opcional porque las consultas públicas no lo
   * seleccionan —filtran por comercio aprobado en la base—; el canje, que
   * carga el cupón por su cuenta, lo tiene que pasar.
   */
  estadoDelComercio?: EstadoComercio;
}

/**
 * Cuántos canjes le quedan a un cupón, o `null` si no tiene tope.
 *
 * Nunca es negativo: si el contador se pasó del cupo —no debería, lo impide la
 * transacción del canje— lo que queda es cero, no «menos dos».
 */
export function cuposRestantes(
  cupon: Pick<CuponParaEstado, "cupoTotal" | "canjesRealizados">,
): number | null {
  if (cupon.cupoTotal === null) return null;
  return Math.max(0, cupon.cupoTotal - cupon.canjesRealizados);
}

/**
 * El estado de un cupón para el público, en un instante dado.
 *
 * El orden de las preguntas importa cuando se cumplen dos a la vez, y va de lo
 * que decidió una persona a lo que decidió el calendario: un cupón pausado que
 * además venció se informa como pausado, y uno vencido que además se agotó,
 * como vencido.
 *
 * Los dos bordes de la vigencia están incluidos, igual que en el filtro de SQL
 * (`lte` y `gte`).
 */
export function estadoPublicoDelCupon(
  cupon: CuponParaEstado,
  ahora: Date,
): EstadoPublicoCupon {
  if (cupon.estadoDelComercio && cupon.estadoDelComercio !== "APROBADO") {
    return "no-publicado";
  }

  if (cupon.estado === "PAUSADO") return "pausado";
  if (cupon.estado !== "PUBLICADO") return "no-publicado";

  // Publicado, pero con la pausa municipal puesta: la columna `estado` puede
  // no haberse movido, y la pausa vale igual.
  if (cupon.pausadoPorAdmin) return "pausado";

  const instante = ahora.getTime();
  if (instante > cupon.vigenteHasta.getTime()) return "vencido";
  if (instante < cupon.vigenteDesde.getTime()) return "todavia-no";

  if (cuposRestantes(cupon) === 0) return "agotado";

  return "vigente";
}

/** ¿Se puede pedir ahora? Es lo que pregunta el listado y va a preguntar el canje. */
export function estaALaVista(cupon: CuponParaEstado, ahora: Date): boolean {
  return estadoPublicoDelCupon(cupon, ahora) === "vigente";
}

/**
 * Hasta cuántos cupos restantes se avisa «Quedan N».
 *
 * Con más que esto el número no le cambia nada a quien mira («Quedan 480») y
 * sólo suma ruido a la tarjeta; con pocos, es el dato que decide si va hoy.
 */
export const POCOS_CUPOS = 10;

/** Los cupos que quedan, sólo si son pocos; si no, `null`. */
export function cuposSiSonPocos(
  cupon: Pick<CuponParaEstado, "cupoTotal" | "canjesRealizados">,
): number | null {
  const restantes = cuposRestantes(cupon);
  if (restantes === null || restantes > POCOS_CUPOS) return null;
  return restantes;
}
