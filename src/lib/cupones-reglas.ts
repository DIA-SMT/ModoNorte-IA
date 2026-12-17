import type { EstadoComercio, EstadoCupon } from "@prisma/client";

/**
 * Qué puede hacer un comerciante con sus cupones.
 *
 * `cupones.ts` responde qué ve el público; esto, qué puede tocar el dueño. Es
 * lógica pura —sólo se importan tipos de Prisma— y es **la** regla: el panel la
 * usa para decidir qué botones mostrar y las Server Actions
 * (src/actions/cupones.ts) la vuelven a aplicar antes de escribir. La pantalla
 * es una comodidad; lo que cuenta es lo que decide el servidor.
 *
 * Cada regla devuelve un `Veredicto` con el motivo ya redactado para la
 * persona, así el mismo texto sale en el botón deshabilitado y en el error de
 * la acción.
 */

export type Veredicto = { ok: true } | { ok: false; motivo: string };

const SI: Veredicto = { ok: true };

function no(motivo: string): Veredicto {
  return { ok: false, motivo };
}

/** Lo que hace falta saber de un cupón para decidir. */
export interface CuponParaReglas {
  estado: EstadoCupon;
  pausadoPorAdmin: boolean;
  canjesRealizados: number;
}

// --------------------------------------------------------------------------
// Datos
// --------------------------------------------------------------------------

/** La vigencia tiene que terminar después de empezar. */
export function validarVigencia(desde: Date, hasta: Date): Veredicto {
  return hasta.getTime() > desde.getTime()
    ? SI
    : no("La vigencia tiene que terminar después de empezar.");
}

/**
 * El cupo no puede quedar por debajo de lo que ya se canjeó.
 *
 * Bajarlo de 50 a 10 con 30 canjes hechos dejaría un cupón que dice haber
 * entregado más de lo que ofrecía. Para cortar ahí está «finalizar». Sin tope
 * (`null`) siempre vale: es subirlo al infinito.
 */
export function validarCupo(
  cupoTotal: number | null,
  canjesRealizados: number,
): Veredicto {
  if (cupoTotal === null || cupoTotal >= canjesRealizados) return SI;

  return no(
    canjesRealizados === 1
      ? "Ya se canjeó 1: el cupo no puede ser menor. Si querés cortarlo, finalizá el cupón."
      : `Ya se canjearon ${canjesRealizados}: el cupo no puede ser menor. Si querés cortarlo, finalizá el cupón.`,
  );
}

// --------------------------------------------------------------------------
// Edición
// --------------------------------------------------------------------------

const MOTIVO_PAUSA_MUNICIPAL =
  "La Municipalidad pausó este cupón. No se puede modificar ni reanudar; sí podés finalizarlo.";

/**
 * ¿Se le pueden cambiar los datos?
 *
 * No a uno finalizado —terminó, y lo que queda es su registro— ni a uno con
 * la pausa municipal puesta: si se pudiera editar, la forma de esquivar una
 * pausa sería reescribir el cupón.
 */
export function puedeEditarse(
  cupon: Pick<CuponParaReglas, "estado" | "pausadoPorAdmin">,
): Veredicto {
  if (cupon.estado === "FINALIZADO") {
    return no("Este cupón está finalizado y ya no se puede modificar.");
  }
  if (cupon.pausadoPorAdmin) return no(MOTIVO_PAUSA_MUNICIPAL);
  return SI;
}

/**
 * Los campos que dicen **qué** se ofrece.
 *
 * Una vez que alguien canjeó, no cambian: quien obtuvo un «2×1 en pizza» no
 * puede encontrarse con que el mismo cupón ahora dice «10 % en gaseosas», ni
 * el registro de lo que se entregó puede reescribirse después. Lo que sí se
 * puede mover es **cuánto y hasta cuándo**: vigencia, cupo, condiciones.
 */
export const CAMPOS_FIJOS_CON_CANJES = ["titulo", "detalle", "sello", "tucusPorCanje"] as const;

export type CampoFijo = (typeof CAMPOS_FIJOS_CON_CANJES)[number];

/** Lo que hace falta saber de un cupón para decidir qué queda fijo. */
export interface CuponParaBloqueo {
  canjesRealizados: number;
  /**
   * Cuántos códigos de este cupón están pedidos y todavía se pueden usar
   * (EMITIDO y sin vencer). No son canjes —el contador no los cuenta— pero
   * son una promesa en curso.
   */
  codigosVigentes: number;
}

/**
 * Por qué quedaron fijos, o `null` si se puede cambiar todo.
 *
 *  · `canjes`           → alguien ya lo canjeó. Es definitivo.
 *  · `codigos-vigentes` → nadie lo canjeó todavía, pero hay quien lo pidió
 *                          hace minutos y está por mostrarlo en el mostrador
 *                          con «2×1 en pizza» en la pantalla. Cambiarle el
 *                          título en ese rato es cambiarle lo que le
 *                          prometieron. Se destraba solo cuando esos códigos
 *                          se usan o vencen (duran diez minutos).
 */
export type MotivoDeBloqueo = "canjes" | "codigos-vigentes" | null;

export function motivoDeBloqueo(cupon: CuponParaBloqueo): MotivoDeBloqueo {
  if (cupon.canjesRealizados > 0) return "canjes";
  if (cupon.codigosVigentes > 0) return "codigos-vigentes";
  return null;
}

/**
 * Los campos que este cupón no puede cambiar ahora. Vacío si nadie lo canjeó
 * ni tiene un código vigente en la mano.
 */
export function camposBloqueados(cupon: CuponParaBloqueo): readonly CampoFijo[] {
  return motivoDeBloqueo(cupon) === null ? [] : CAMPOS_FIJOS_CON_CANJES;
}

// --------------------------------------------------------------------------
// Estados
// --------------------------------------------------------------------------

/**
 * A qué estados puede llevar un comerciante un cupón, desde cada uno.
 *
 *   BORRADOR   → PUBLICADO · FINALIZADO
 *   PUBLICADO  → PAUSADO   · FINALIZADO
 *   PAUSADO    → PUBLICADO · FINALIZADO
 *   FINALIZADO → nada: es terminal.
 *
 * No se vuelve a BORRADOR: un cupón que estuvo a la vista ya pudo ser visto,
 * guardado o canjeado, y «borrador» diría que nunca existió.
 */
const TRANSICIONES: Record<EstadoCupon, readonly EstadoCupon[]> = {
  BORRADOR: ["PUBLICADO", "FINALIZADO"],
  PUBLICADO: ["PAUSADO", "FINALIZADO"],
  PAUSADO: ["PUBLICADO", "FINALIZADO"],
  FINALIZADO: [],
};

/**
 * ¿Puede el comerciante pasar este cupón a `destino`?
 *
 * Tres reglas encima de la tabla:
 *
 *  · Con la pausa municipal puesta sólo se puede finalizar. Reanudarlo sería
 *    levantar una pausa que no es suya.
 *  · Sólo un comercio APROBADO pone algo a la vista (publicar o reanudar). Con
 *    el alta pendiente o rechazada se trabaja en borradores.
 *  · Finalizar se puede siempre, salvo que ya esté finalizado.
 */
export function transicionDeComerciante(
  cupon: Pick<CuponParaReglas, "estado" | "pausadoPorAdmin">,
  destino: EstadoCupon,
  estadoDelComercio: EstadoComercio,
): Veredicto {
  if (cupon.estado === "FINALIZADO") {
    return no("Este cupón está finalizado: no se puede volver a activar.");
  }

  if (!TRANSICIONES[cupon.estado].includes(destino)) {
    return no("Ese cambio de estado no está permitido para este cupón.");
  }

  if (destino === "FINALIZADO") return SI;

  if (cupon.pausadoPorAdmin) return no(MOTIVO_PAUSA_MUNICIPAL);

  if (destino === "PUBLICADO" && estadoDelComercio !== "APROBADO") {
    return no(
      estadoDelComercio === "PENDIENTE"
        ? "Tu local todavía está en revisión. Vas a poder publicar cupones cuando la Municipalidad lo apruebe; mientras tanto queda guardado."
        : "El alta de tu local no fue aprobada. Corregí los datos y volvé a enviarla para poder publicar cupones.",
    );
  }

  return SI;
}

/**
 * ¿Se puede borrar?
 *
 * Sólo si no dejó rastro: ni canjes hechos ni códigos pedidos por vecinos
 * (`codigosEmitidos` cuenta las filas de `canjes`, en cualquier estado). Un
 * cupón con historia se finaliza; borrarlo sería borrar el registro de un
 * beneficio que se entregó o se prometió.
 */
export function puedeBorrarse(cupon: {
  canjesRealizados: number;
  codigosEmitidos: number;
}): Veredicto {
  if (cupon.canjesRealizados > 0) {
    return no(
      "Este cupón ya tiene canjes y no se puede borrar. Podés finalizarlo.",
    );
  }
  if (cupon.codigosEmitidos > 0) {
    return no(
      "Hay vecinos que ya pidieron este cupón, así que no se puede borrar. Podés finalizarlo.",
    );
  }
  return SI;
}
