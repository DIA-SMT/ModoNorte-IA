/**
 * Fechas como las lee un vecino: en castellano y con la hora de Tucumán.
 *
 * La zona va escrita en cada formateador y no se toma la del proceso: el
 * servidor de producción puede estar en UTC, y ahí un cupón que vence el 31 a
 * la noche se anunciaría «hasta el 1 de enero». Tucumán está en UTC−3 todo el
 * año, sin horario de verano.
 *
 * Es lógica pura y se puede usar desde cualquier lado.
 */

export const ZONA_HORARIA = "America/Argentina/Tucuman";

const DIA_Y_MES = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  day: "numeric",
  month: "long",
});

const DIA_MES_Y_ANIO = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  day: "numeric",
  month: "long",
  year: "numeric",
});

const ANIO = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
});

const HORA = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * «31 de diciembre». Lleva el año sólo cuando no es el que corre: «hasta el 31
 * de diciembre de 2026» leído en diciembre de 2026 es ruido, pero «hasta el 15
 * de enero» leído en diciembre necesita decir de qué año.
 */
export function fechaLarga(fecha: Date, ahora: Date): string {
  return ANIO.format(fecha) === ANIO.format(ahora)
    ? DIA_Y_MES.format(fecha)
    : DIA_MES_Y_ANIO.format(fecha);
}

/** La hora en Tucumán, en 24 horas: «21:00». */
export function horaDelDia(fecha: Date): string {
  return HORA.format(fecha);
}

/**
 * «Hasta el 31 de diciembre», para el final de una vigencia.
 *
 * Un final no es una fecha sino un instante, y hay dos casos en que mostrar el
 * día a secas mentiría:
 *
 *  · Termina justo a la medianoche. Ese instante ya es el día siguiente, pero
 *    lo que el comerciante quiso decir es «todo el día anterior»: se muestra
 *    el anterior.
 *  · Termina a media tarde. El día está bien, pero quien llega a la noche se
 *    encuentra con el cupón vencido. Con `conHora` se agrega «a las 18:00 h»;
 *    la tarjeta del listado, que no tiene lugar, muestra sólo el día.
 */
export function textoHasta(
  hasta: Date,
  ahora: Date,
  opciones: { conHora?: boolean } = {},
): string {
  const hora = horaDelDia(hasta);

  if (hora === "00:00") {
    return `Hasta el ${fechaLarga(new Date(hasta.getTime() - 1), ahora)}`;
  }

  const dia = `Hasta el ${fechaLarga(hasta, ahora)}`;
  // 23:59 es «todo el día»: la hora no agrega nada.
  if (!opciones.conHora || hora === "23:59") return dia;

  return `${dia}, a las ${hora} h`;
}

/** «Desde el 5 de enero», para una vigencia que todavía no empezó. */
export function textoDesde(desde: Date, ahora: Date): string {
  const hora = horaDelDia(desde);
  const dia = `Desde el ${fechaLarga(desde, ahora)}`;
  return hora === "00:00" ? dia : `${dia}, a las ${hora} h`;
}
