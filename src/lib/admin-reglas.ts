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
// Cuentas
// --------------------------------------------------------------------------

/**
 * ¿Este administrador puede crear cuentas de comerciante y restablecer claves?
 *
 * Todos menos el de demostración (src/lib/demo-cuentas.ts). Aprobar, rechazar,
 * suspender y pausar sí puede, sobre locales de ejemplo (`puedeDecidirSobre`)
 * —es lo que hay que poder probar, y todo eso se deshace y queda en
 * «Actividad» con su nombre—. Estas dos cosas no, sobre nadie, porque
 * son las únicas del panel que **sobreviven a la demostración** o dañan a un
 * tercero:
 *
 *  · **Crear una cuenta** deja una cuenta real, con contraseña, que sigue
 *    existiendo cuando la demostración vence. Quien tuviera el enlace se
 *    fabricaría una puerta propia que ya no depende del enlace.
 *  · **Restablecer una clave** le cierra las sesiones a un comerciante de
 *    verdad y le muestra su clave nueva a quien apretó el botón: es quedarse
 *    con la cuenta de otro.
 *
 * La pantalla `/admin/cuentas` se puede ver igual; lo que se niega son las
 * dos acciones (src/actions/admin.ts).
 */
export const MOTIVO_NO_EN_DEMO =
  "No disponible en la demostración: una cuenta de demostración no crea cuentas ni restablece claves.";

export function puedeGestionarCuentas(admin: { esDemo: boolean }): Veredicto {
  return admin.esDemo ? { ok: false, motivo: MOTIVO_NO_EN_DEMO } : { ok: true };
}

// --------------------------------------------------------------------------
// Qué alcanza el administrador de demostración
// --------------------------------------------------------------------------

/** Lo único que estas reglas necesitan saber de quien está mirando. */
export interface QuienMira {
  esDemo: boolean;
}

/**
 * ¿Este administrador puede decidir sobre este comercio (o sobre un cupón
 * suyo)?
 *
 * Un administrador de verdad, siempre. El de demostración, sólo sobre locales
 * de ejemplo (`Comercio.esEjemplo`): los del seed, el «Local de demostración»
 * y los que nacen de una cuenta de demostración, que nacen marcados (ver
 * `pedirAltaDeComercio`). Con eso el circuito entero se puede probar —pedir
 * un alta, aprobarla, suspenderla, pausar un cupón— sin que quien tenga el
 * enlace de la demostración pueda sacar del directorio a un comercio real ni
 * aprobar un alta real que nadie revisó.
 *
 * Para un cupón, `esEjemplo` es el de **su comercio**.
 *
 * La pantalla puede usarla para explicar, pero lo que vale es que la
 * escritura la aplica contra la base (`decidirSobreComercio` y
 * `cambiarPausaMunicipal`, en src/lib/admin-datos.ts): el formulario sólo
 * manda un id.
 */
export const MOTIVO_SOLO_EJEMPLOS =
  "No disponible en la demostración: solo se puede decidir sobre locales de ejemplo.";

export function puedeDecidirSobre(
  admin: QuienMira,
  comercio: { esEjemplo: boolean },
): Veredicto {
  return admin.esDemo && !comercio.esEjemplo
    ? { ok: false, motivo: MOTIVO_SOLO_EJEMPLOS }
    : { ok: true };
}

/** Lo que el administrador de demostración lee en lugar de un dato personal. */
export const OCULTO_EN_DEMO = "Oculto en la demostración";

/**
 * ¿La cuenta es ficticia —de ejemplo, de prueba o de demostración—?
 *
 * Todas las que cargan el seed y `npm run db:demo` usan el dominio reservado
 * `.invalid`, que no existe ni puede existir: detrás de un correo así no hay
 * una persona. Es la misma marca que usa el ingreso por CiDiTuc para no
 * enganchar esas cuentas (`seEnganchaPorCorreo`).
 */
export function esCuentaFicticia(email: string): boolean {
  return email.trim().toLowerCase().endsWith(".invalid");
}

/**
 * ¿Quien mira puede ver los datos personales de **una persona** (su nombre,
 * su correo)?
 *
 * Se decide por la cuenta y no por el comercio donde aparece: los locales de
 * ejemplo son públicos, y un vecino real puede canjear en uno. Su nombre no
 * pasa a ser «de ejemplo» por eso.
 */
export function veDatosDeLaPersona(
  quien: QuienMira,
  cuenta: { email: string },
): boolean {
  return !quien.esDemo || esCuentaFicticia(cuenta.email);
}

/**
 * ¿Quien mira puede ver lo restringido de **un comercio** (responsable, CUIT,
 * la cuenta que lo pidió)? El de demostración, sólo de los de ejemplo.
 */
export function veDatosDelComercio(
  quien: QuienMira,
  comercio: { esEjemplo: boolean },
): boolean {
  return !quien.esDemo || comercio.esEjemplo;
}

/**
 * La ficha de un comercio tal como la puede ver quien mira.
 *
 * Para el administrador de demostración, en un comercio que no es de ejemplo,
 * el responsable, el CUIT y los datos de la cuenta se **reemplazan** acá, en
 * la capa de datos, antes de que lleguen a la página: no es un cartel encima
 * del dato, el dato no viaja. `datosOcultos` le avisa a la pantalla.
 */
export function fichaParaQuienMira<
  Ficha extends {
    esEjemplo: boolean;
    responsable: string;
    cuit: string | null;
    usuario: { nombre: string; email: string; documento: string | null };
  },
>(quien: QuienMira, ficha: Ficha): Ficha & { datosOcultos: boolean } {
  if (veDatosDelComercio(quien, ficha)) {
    return { ...ficha, datosOcultos: false };
  }

  return {
    ...ficha,
    responsable: OCULTO_EN_DEMO,
    cuit: null,
    usuario: {
      ...ficha.usuario,
      nombre: OCULTO_EN_DEMO,
      email: OCULTO_EN_DEMO,
      documento: null,
    },
    datosOcultos: true,
  };
}

/** El nombre de una persona, o el rótulo si quien mira no lo puede ver. */
export function nombreParaQuienMira(
  quien: QuienMira,
  cuenta: { nombre: string; email: string },
): string {
  return veDatosDeLaPersona(quien, cuenta) ? cuenta.nombre : OCULTO_EN_DEMO;
}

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
