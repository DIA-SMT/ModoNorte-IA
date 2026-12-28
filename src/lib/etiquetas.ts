import type {
  AccionDeAdmin,
  EstadoCanje,
  EstadoComercio,
  EstadoCupon,
  EstadoDePostulacion,
  Planta,
  Rol,
  Rubro,
} from "@prisma/client";

/**
 * Cómo se le muestra a la gente cada valor de los enums de la base.
 *
 * En la base van en mayúsculas y sin tildes (`ALMACEN_Y_FIAMBRERIA`); en
 * pantalla, en castellano. Están todos acá para que un mismo estado no se
 * llame de dos formas según la pantalla, y como `Record<Enum, …>` para que el
 * compilador avise si se agrega un valor al enum y falta su texto.
 *
 * Sólo se importan **tipos** de Prisma, así que este archivo se puede usar
 * también desde componentes de cliente sin arrastrar el cliente de la base.
 */

/** Los colores de `Badge` (src/components/ui/badge.tsx). */
export type TonoBadge =
  "azul" | "celeste" | "amarillo" | "verde" | "rojo" | "neutro";

/**
 * Los rubros, escritos igual que en las páginas de presentación
 * (`src/lib/ejemplos.ts`): el vecino tiene que encontrar «Almacén y
 * fiambrería» con el mismo nombre en el prototipo y en el directorio.
 */
export const RUBROS: Record<Rubro, string> = {
  GASTRONOMIA: "Gastronomía",
  ALMACEN_Y_FIAMBRERIA: "Almacén y fiambrería",
  INDUMENTARIA: "Indumentaria",
  HOGAR: "Hogar",
  SERVICIOS: "Servicios",
  OTROS: "Otros",
};

/** Sin estado bueno ni malo: el tono sólo ayuda a distinguirlos de un vistazo. */
export const TONO_RUBRO: Record<Rubro, TonoBadge> = {
  GASTRONOMIA: "amarillo",
  ALMACEN_Y_FIAMBRERIA: "verde",
  INDUMENTARIA: "celeste",
  HOGAR: "azul",
  SERVICIOS: "neutro",
  OTROS: "neutro",
};

export const PLANTAS: Record<Planta, string> = {
  BAJA: "Planta baja",
  ALTA: "Planta alta",
};

export const TONO_PLANTA: Record<Planta, TonoBadge> = {
  BAJA: "neutro",
  ALTA: "celeste",
};

export const ESTADOS_COMERCIO: Record<EstadoComercio, string> = {
  PENDIENTE: "Pendiente de aprobación",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
};

export const TONO_ESTADO_COMERCIO: Record<EstadoComercio, TonoBadge> = {
  PENDIENTE: "amarillo",
  APROBADO: "verde",
  RECHAZADO: "rojo",
};

export const ESTADOS_DE_POSTULACION: Record<EstadoDePostulacion, string> = {
  PENDIENTE: "Para revisar",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
};

export const TONO_ESTADO_DE_POSTULACION: Record<EstadoDePostulacion, TonoBadge> =
  { PENDIENTE: "amarillo", ACEPTADA: "verde", RECHAZADA: "rojo" };

export const ESTADOS_CUPON: Record<EstadoCupon, string> = {
  BORRADOR: "Borrador",
  PUBLICADO: "Publicado",
  PAUSADO: "Pausado",
  FINALIZADO: "Finalizado",
};

export const TONO_ESTADO_CUPON: Record<EstadoCupon, TonoBadge> = {
  BORRADOR: "neutro",
  PUBLICADO: "verde",
  PAUSADO: "amarillo",
  FINALIZADO: "neutro",
};

export const ESTADOS_CANJE: Record<EstadoCanje, string> = {
  EMITIDO: "Sin usar",
  CANJEADO: "Canjeado",
  VENCIDO: "Vencido",
  ANULADO: "Anulado",
};

export const TONO_ESTADO_CANJE: Record<EstadoCanje, TonoBadge> = {
  EMITIDO: "azul",
  CANJEADO: "verde",
  VENCIDO: "neutro",
  ANULADO: "rojo",
};

export const ROLES: Record<Rol, string> = {
  VECINO: "Vecino",
  COMERCIANTE: "Comerciante",
  ADMIN: "Administración",
};

/**
 * Las opciones de un enum para un `<Seleccion>`, en el orden en que está
 * declarado el `Record`.
 */
export function opcionesDe<Clave extends string>(
  etiquetas: Record<Clave, string>,
): Array<{ valor: Clave; etiqueta: string }> {
  return (Object.keys(etiquetas) as Clave[]).map((valor) => ({
    valor,
    etiqueta: etiquetas[valor],
  }));
}

/**
 * Dónde está un local dentro del edificio: «Planta baja · Local 12».
 *
 * `numeroLocal` es texto libre porque no todos los puestos son un número
 * («Isla 3»). Cuando empieza con un dígito se le antepone «Local»; cuando no,
 * ya dice qué es y se deja como está, para no escribir «Local Isla 3».
 */
export function ubicacionDeLocal(planta: Planta, numeroLocal: string): string {
  const numero = numeroLocal.trim();
  if (!numero) return PLANTAS[planta];
  return `${PLANTAS[planta]} · ${/^\d/.test(numero) ? `Local ${numero}` : numero}`;
}

/**
 * Lo que hizo el personal municipal, como se lee en «Actividad» y en el
 * historial de un comercio: en pasado y con el sujeto delante («Ana Pérez
 * aprobó el alta»).
 */
export const ACCIONES_DE_ADMIN: Record<AccionDeAdmin, string> = {
  APROBAR_COMERCIO: "Aprobó el alta",
  RECHAZAR_COMERCIO: "Rechazó el alta",
  REABRIR_COMERCIO: "Reabrió el alta",
  SUSPENDER_COMERCIO: "Suspendió el local",
  PAUSAR_CUPON: "Pausó un cupón",
  REANUDAR_CUPON: "Levantó la pausa de un cupón",
  CREAR_CUENTA: "Creó una cuenta",
  RESTABLECER_CLAVE: "Restableció una clave",
  CONGELAR_TUCUS: "Congeló los Tucus de una cuenta",
  DESCONGELAR_TUCUS: "Descongeló los Tucus de una cuenta",
  REVERTIR_VISITA: "Revirtió una visita",
  REVERTIR_COMPRA: "Revirtió una compra",
  BLOQUEAR_VISITAS: "Pausó las cargas de Tucus de un local",
  DESBLOQUEAR_VISITAS: "Reanudó las cargas de Tucus de un local",
  APROBAR_CAMBIO: "Publicó un cambio de la ficha",
  RECHAZAR_CAMBIO: "No publicó un cambio de la ficha",
  BAJAR_CAMBIO: "Bajó un cambio que había publicado Migue",
  ACEPTAR_POSTULACION: "Aceptó una postulación",
  RECHAZAR_POSTULACION: "Rechazó una postulación",
};

export const TONO_ACCION_DE_ADMIN: Record<AccionDeAdmin, TonoBadge> = {
  APROBAR_COMERCIO: "verde",
  RECHAZAR_COMERCIO: "rojo",
  REABRIR_COMERCIO: "amarillo",
  SUSPENDER_COMERCIO: "rojo",
  PAUSAR_CUPON: "amarillo",
  REANUDAR_CUPON: "verde",
  CREAR_CUENTA: "azul",
  RESTABLECER_CLAVE: "amarillo",
  CONGELAR_TUCUS: "rojo",
  DESCONGELAR_TUCUS: "verde",
  REVERTIR_VISITA: "rojo",
  REVERTIR_COMPRA: "rojo",
  BLOQUEAR_VISITAS: "rojo",
  DESBLOQUEAR_VISITAS: "verde",
  APROBAR_CAMBIO: "verde",
  RECHAZAR_CAMBIO: "rojo",
  BAJAR_CAMBIO: "rojo",
  ACEPTAR_POSTULACION: "verde",
  RECHAZAR_POSTULACION: "rojo",
};
