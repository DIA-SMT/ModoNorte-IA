import type { EstadoCanje } from "@prisma/client";

/**
 * Señales para la auditoría selectiva de canjes.
 *
 * Son **reglas fijas, no un modelo**: dos cuentas que cualquiera puede hacer a
 * mano sobre el historial y explicar en una frase. No dicen que haya pasado
 * algo malo —una familia grande que almuerza seguido en el mismo local también
 * las dispara—; dicen por dónde empezar a mirar cuando no se puede mirar todo.
 * Por eso en pantalla van como «para revisar» y no como alerta.
 *
 * Es lógica pura: entra una lista de canjes confirmados, salen los casos. La
 * consulta que arma la lista está en `src/lib/admin-datos.ts`.
 */

/** Lo que hace falta de cada canje confirmado. */
export interface CanjeParaSenales {
  usuarioId: string;
  comercioId: string;
  /** CANJEADO, o ANULADO si se deshizo después de confirmarlo. */
  estado: EstadoCanje;
  canjeadoEn: Date;
}

// --------------------------------------------------------------------------
// Muchos canjes de la misma persona en el mismo local
// --------------------------------------------------------------------------

/** Cuántos canjes de un vecino en un local, y en cuánto tiempo, llaman la
 *  atención: cinco o más en 24 horas. */
export const MINIMO_DE_CANJES_SEGUIDOS = 5;
export const VENTANA_DE_CANJES_SEGUIDOS = 24 * 60 * 60 * 1000;

export interface ParConMuchosCanjes {
  usuarioId: string;
  comercioId: string;
  /** La mayor cantidad de canjes que entró en una ventana. */
  cantidad: number;
  /** El primero y el último canje de esa ventana. */
  desde: Date;
  hasta: Date;
}

/**
 * Los pares vecino–comercio con `minimo` o más canjes confirmados dentro de
 * alguna ventana de `ventanaMs`.
 *
 * La ventana es deslizante, no «por día»: cinco canjes entre las 22 y las 2 de
 * la mañana son cinco en cuatro horas aunque caigan en dos fechas. De cada par
 * se informa su peor ventana, una sola vez.
 *
 * Cuentan también los que después se anularon: confirmar y anular en bucle es
 * justamente algo que conviene ver.
 */
export function paresConMuchosCanjes(
  canjes: readonly CanjeParaSenales[],
  {
    minimo = MINIMO_DE_CANJES_SEGUIDOS,
    ventanaMs = VENTANA_DE_CANJES_SEGUIDOS,
  }: { minimo?: number; ventanaMs?: number } = {},
): ParConMuchosCanjes[] {
  const porPar = new Map<
    string,
    { usuarioId: string; comercioId: string; momentos: number[] }
  >();

  for (const canje of canjes) {
    const clave = `${canje.usuarioId}|${canje.comercioId}`;
    const par = porPar.get(clave) ?? {
      usuarioId: canje.usuarioId,
      comercioId: canje.comercioId,
      momentos: [],
    };
    par.momentos.push(canje.canjeadoEn.getTime());
    porPar.set(clave, par);
  }

  const salida: ParConMuchosCanjes[] = [];

  for (const { usuarioId, comercioId, momentos } of porPar.values()) {
    if (momentos.length < minimo) continue;
    momentos.sort((a, b) => a - b);

    // Dos punteros: para cada canje como final de la ventana, cuántos de los
    // anteriores caen a menos de `ventanaMs`.
    let mejor = { cantidad: 0, desde: 0, hasta: 0 };
    let inicio = 0;
    for (const [fin, momento] of momentos.entries()) {
      while (momento - (momentos[inicio] ?? momento) >= ventanaMs) inicio++;
      const cantidad = fin - inicio + 1;
      if (cantidad > mejor.cantidad) {
        mejor = { cantidad, desde: momentos[inicio] ?? momento, hasta: momento };
      }
    }

    if (mejor.cantidad >= minimo) {
      salida.push({
        usuarioId,
        comercioId,
        cantidad: mejor.cantidad,
        desde: new Date(mejor.desde),
        hasta: new Date(mejor.hasta),
      });
    }
  }

  return salida.sort(
    (a, b) => b.cantidad - a.cantidad || b.hasta.getTime() - a.hasta.getTime(),
  );
}

// --------------------------------------------------------------------------
// Muchas anulaciones en un local
// --------------------------------------------------------------------------

/**
 * Desde qué proporción de anulaciones se avisa: tres de cada diez. Y con
 * cuántos canjes como mínimo: con menos de cinco, «la mitad anulados» es un
 * solo error de mostrador y no un patrón.
 */
export const PROPORCION_DE_ANULACIONES = 0.3;
export const MINIMO_PARA_PROPORCION = 5;

export interface ComercioConAnulaciones {
  comercioId: string;
  /** Canjes confirmados, incluidos los que después se anularon. */
  confirmados: number;
  anulados: number;
  /** `anulados / confirmados`, entre 0 y 1. */
  proporcion: number;
}

/** Los comercios que anularon una parte alta de lo que confirmaron. */
export function comerciosConMuchasAnulaciones(
  canjes: readonly CanjeParaSenales[],
  {
    proporcion = PROPORCION_DE_ANULACIONES,
    minimo = MINIMO_PARA_PROPORCION,
  }: { proporcion?: number; minimo?: number } = {},
): ComercioConAnulaciones[] {
  const porComercio = new Map<string, { confirmados: number; anulados: number }>();

  for (const canje of canjes) {
    const cuenta = porComercio.get(canje.comercioId) ?? {
      confirmados: 0,
      anulados: 0,
    };
    cuenta.confirmados++;
    if (canje.estado === "ANULADO") cuenta.anulados++;
    porComercio.set(canje.comercioId, cuenta);
  }

  const salida: ComercioConAnulaciones[] = [];
  for (const [comercioId, { confirmados, anulados }] of porComercio) {
    if (confirmados < minimo) continue;
    const parte = anulados / confirmados;
    if (parte >= proporcion) {
      salida.push({ comercioId, confirmados, anulados, proporcion: parte });
    }
  }

  return salida.sort(
    (a, b) => b.proporcion - a.proporcion || b.anulados - a.anulados,
  );
}
