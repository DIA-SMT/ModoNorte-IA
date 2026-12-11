import type {
  AccionDeAdmin,
  EstadoComercio,
  EstadoCupon,
} from "@prisma/client";

import type { Veredicto } from "@/lib/cupones-reglas";

/**
 * Qué puede decidir la Municipalidad sobre un comercio y sobre un cupón.
 *
 * Es lógica pura —sólo se importan tipos de Prisma— y es **la** regla: el
 * panel municipal la usa para decidir qué botones mostrar y las Server Actions
 * (src/actions/admin.ts) la vuelven a aplicar antes de escribir. Lo que impide
 * que dos personas decidan a la vez sobre lo mismo no está acá sino en el
 * `updateMany` condicional de `src/lib/admin-datos.ts`; esto es lo que
 * explica, con palabras, por qué algo no se puede.
 */

// --------------------------------------------------------------------------
// Motivo
// --------------------------------------------------------------------------

/**
 * Entre cuántos caracteres tiene que tener un motivo.
 *
 * El mínimo no es burocracia: el motivo lo lee el comerciante en su panel, y
 * «no» o «revisar» no le dicen qué tiene que corregir. El máximo es para que
 * sea un motivo y no un expediente.
 */
export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 400;

// --------------------------------------------------------------------------
// Comercios
// --------------------------------------------------------------------------

/** Las cuatro decisiones que se toman sobre el alta de un comercio. */
export type DecisionDeComercio =
  "aprobar" | "rechazar" | "suspender" | "reabrir";

export interface TransicionDeComercio {
  /** El único estado desde el que se puede tomar esta decisión. */
  desde: EstadoComercio;
  hasta: EstadoComercio;
  /** Cómo queda anotada en el `RegistroDeAdmin`. */
  accion: AccionDeAdmin;
  /** Si hay que explicarle algo al comerciante. */
  pideMotivo: boolean;
}

/**
 * Las transiciones válidas, todas:
 *
 *   PENDIENTE → APROBADO    aprobar
 *   PENDIENTE → RECHAZADO   rechazar   (con motivo)
 *   APROBADO  → RECHAZADO   suspender  (con motivo)
 *   RECHAZADO → PENDIENTE   reabrir
 *
 * Lo que **no** está es tan importante como lo que está:
 *
 *  · De RECHAZADO no se pasa directo a APROBADO: se reabre y se revisa de
 *    nuevo. Así una aprobación siempre sale de una revisión, y el registro lo
 *    muestra en dos renglones.
 *  · Rechazar y suspender llegan al mismo estado pero no son lo mismo —una es
 *    «no entrás», la otra «salís»—, y por eso cada una parte de un solo
 *    estado: no se «rechaza» un local que ya está publicado sin que quede
 *    dicho que fue una suspensión.
 *
 * Ninguna cambia el rol de la cuenta: quien pidió el alta sigue siendo
 * COMERCIANTE y sigue entrando a su panel, que le dice en qué quedó.
 */
export const DECISIONES_DE_COMERCIO: Record<
  DecisionDeComercio,
  TransicionDeComercio
> = {
  aprobar: {
    desde: "PENDIENTE",
    hasta: "APROBADO",
    accion: "APROBAR_COMERCIO",
    pideMotivo: false,
  },
  rechazar: {
    desde: "PENDIENTE",
    hasta: "RECHAZADO",
    accion: "RECHAZAR_COMERCIO",
    pideMotivo: true,
  },
  suspender: {
    desde: "APROBADO",
    hasta: "RECHAZADO",
    accion: "SUSPENDER_COMERCIO",
    pideMotivo: true,
  },
  reabrir: {
    desde: "RECHAZADO",
    hasta: "PENDIENTE",
    accion: "REABRIR_COMERCIO",
    pideMotivo: false,
  },
};

const POR_QUE_NO: Record<DecisionDeComercio, string> = {
  aprobar: "Sólo se aprueba un alta que está pendiente de revisión.",
  rechazar:
    "Sólo se rechaza un alta que está pendiente de revisión. A un local ya aprobado se lo suspende.",
  suspender: "Sólo se suspende un local que está aprobado.",
  reabrir: "Sólo se reabre un alta que fue rechazada o un local suspendido.",
};

export type VeredictoDeDecision =
  | ({ ok: true } & TransicionDeComercio)
  | { ok: false; motivo: string };

/** ¿Se puede tomar esa decisión sobre un comercio que está en ese estado? */
export function transicionDeComercio(
  estado: EstadoComercio,
  decision: DecisionDeComercio,
): VeredictoDeDecision {
  const transicion = DECISIONES_DE_COMERCIO[decision];

  return transicion.desde === estado
    ? { ok: true, ...transicion }
    : { ok: false, motivo: POR_QUE_NO[decision] };
}

/** Las decisiones que el panel ofrece para un comercio en ese estado. */
export function decisionesPosibles(
  estado: EstadoComercio,
): DecisionDeComercio[] {
  return (Object.keys(DECISIONES_DE_COMERCIO) as DecisionDeComercio[]).filter(
    (decision) => DECISIONES_DE_COMERCIO[decision].desde === estado,
  );
}

// --------------------------------------------------------------------------
// Cupones
// --------------------------------------------------------------------------

/** Lo que hace falta saber de un cupón para decidir. */
export interface CuponParaPausa {
  estado: EstadoCupon;
  pausadoPorAdmin: boolean;
}

/**
 * ¿Puede la Municipalidad pausar este cupón?
 *
 * Se pausa lo que está o puede volver a estar a la vista: un PUBLICADO, y
 * también uno que el comerciante tiene en pausa —si no, la forma de esquivar
 * una pausa municipal sería pausarlo uno mismo y reanudarlo después—. Un
 * BORRADOR no lo ve nadie y un FINALIZADO no vuelve: no hay nada que pausar.
 */
export function puedePausarseDesdeAdmin(cupon: CuponParaPausa): Veredicto {
  if (cupon.pausadoPorAdmin) {
    return { ok: false, motivo: "Este cupón ya tiene una pausa municipal." };
  }
  if (cupon.estado === "BORRADOR") {
    return {
      ok: false,
      motivo: "Es un borrador: todavía no lo ve nadie, no hay nada que pausar.",
    };
  }
  if (cupon.estado === "FINALIZADO") {
    return {
      ok: false,
      motivo: "Está finalizado: ya no se puede pedir ni vuelve a publicarse.",
    };
  }
  return { ok: true };
}

/**
 * ¿Puede la Municipalidad levantar la pausa de este cupón?
 *
 * Sólo la que puso ella. La pausa del comerciante es del comerciante: si la
 * Municipalidad la levantara, publicaría algo que su dueño sacó de la vista.
 * Un cupón que el comerciante finalizó mientras estaba pausado conserva la
 * marca, pero ya no hay pausa que levantar.
 */
export function puedeLevantarsePausa(cupon: CuponParaPausa): Veredicto {
  if (!cupon.pausadoPorAdmin) {
    return {
      ok: false,
      motivo:
        cupon.estado === "PAUSADO"
          ? "Esta pausa la puso el comerciante: sólo él puede reanudar el cupón."
          : "Este cupón no tiene una pausa municipal.",
    };
  }
  if (cupon.estado === "FINALIZADO") {
    return {
      ok: false,
      motivo: "El comerciante finalizó este cupón: ya no se puede reanudar.",
    };
  }
  return { ok: true };
}
