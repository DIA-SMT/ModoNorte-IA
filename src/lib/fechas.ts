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

/**
 * «11 de diciembre, 14:32 h»: un instante con su hora, para el registro de un
 * canje. En Tucumán, como todo lo de este archivo.
 */
export function fechaYHora(fecha: Date, ahora: Date): string {
  return `${fechaLarga(fecha, ahora)}, ${horaDelDia(fecha)} h`;
}

/**
 * Cuánto falta, en minutos y segundos: «9:05». Nunca negativo.
 *
 * Redondea para arriba: mientras quede una fracción de segundo el contador no
 * muestra «0:00», que se leería como «ya venció».
 */
export function textoDeCuentaRegresiva(milisegundos: number): string {
  const segundos = Math.max(0, Math.ceil(milisegundos / 1000));
  const resto = String(segundos % 60).padStart(2, "0");
  return `${Math.floor(segundos / 60)}:${resto}`;
}

// --------------------------------------------------------------------------
// De ida y vuelta con un `<input type="datetime-local">`
// --------------------------------------------------------------------------

/*
  El comerciante escribe la vigencia de un cupón como la lee en su reloj:
  «hasta el 31 a las 23:59». Un `datetime-local` manda ese texto sin zona
  («2026-12-31T23:59»), y `new Date(texto)` lo interpretaría en la zona del
  proceso: en la VPS, que está en UTC, el cupón vencería tres horas antes de lo
  que su dueño escribió. Estas dos funciones hacen la cuenta con la zona de
  Tucumán escrita, corra donde corra.
*/

const PARTES_LOCALES = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** El reloj de Tucumán en ese instante, escrito como si fuera UTC. */
function relojLocalComoUtc(instante: Date): number {
  const partes: Record<string, number> = {};
  for (const parte of PARTES_LOCALES.formatToParts(instante)) {
    if (parte.type !== "literal") partes[parte.type] = Number(parte.value);
  }

  return Date.UTC(
    partes.year ?? 0,
    (partes.month ?? 1) - 1,
    partes.day ?? 1,
    partes.hour ?? 0,
    partes.minute ?? 0,
    partes.second ?? 0,
  );
}

/**
 * Un instante como valor de un `datetime-local`, en hora de Tucumán:
 * «2026-12-31T23:59». Los segundos se descartan: el campo no los muestra.
 */
export function aFechaHoraLocal(instante: Date): string {
  return new Date(relojLocalComoUtc(instante)).toISOString().slice(0, 16);
}

const FECHA_HORA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * El instante que corresponde a un `datetime-local` leído en hora de Tucumán,
 * o `null` si el texto no es una fecha y hora que exista.
 *
 * Se valida que la fecha exista de verdad —`Date.UTC` convierte un 31 de
 * febrero en 3 de marzo sin avisar— y que el año sea razonable: el campo deja
 * escribir «0002» mientras se tipea el año.
 *
 * El desfase se le pregunta a `Intl` en vez de restar tres horas a mano. Hoy
 * daría lo mismo —Tucumán no tiene horario de verano—, pero así la regla está
 * en un solo lugar, que es `ZONA_HORARIA`.
 */
export function desdeFechaHoraLocal(texto: string): Date | null {
  const partes = FECHA_HORA_LOCAL.exec(texto.trim());
  if (!partes) return null;

  const [anio, mes, dia, hora, minuto, segundo] = partes
    .slice(1)
    .map((parte) => (parte === undefined ? 0 : Number(parte)));

  if (
    anio === undefined || mes === undefined || dia === undefined ||
    hora === undefined || minuto === undefined || segundo === undefined
  ) {
    return null;
  }
  if (anio < 2000 || anio > 2100) return null;
  if (hora > 23 || minuto > 59 || segundo > 59) return null;

  // Lo que dice el reloj, tomado como si fuera UTC.
  const reloj = Date.UTC(anio, mes - 1, dia, hora, minuto, segundo);
  const verificacion = new Date(reloj);
  if (
    verificacion.getUTCFullYear() !== anio ||
    verificacion.getUTCMonth() !== mes - 1 ||
    verificacion.getUTCDate() !== dia
  ) {
    return null;
  }

  // Cuánto adelanta o atrasa el reloj de Tucumán respecto de UTC alrededor de
  // ese momento. Se calcula dos veces: la primera con el instante aproximado,
  // la segunda con el corregido, que es lo que haría falta si la zona tuviera
  // un cambio de hora justo ahí.
  let instante = reloj;
  for (let paso = 0; paso < 2; paso++) {
    const desfase = relojLocalComoUtc(new Date(instante)) - instante;
    instante = reloj - desfase;
  }

  return new Date(instante);
}

/**
 * La vigencia con que arranca el formulario de un cupón nuevo: desde el
 * comienzo de hoy y por `dias` días, hasta las 23:59 del último.
 *
 * «Hoy» es el de Tucumán: a las 22 h de acá en el servidor ya es mañana.
 */
export function vigenciaPorDefecto(
  ahora: Date,
  dias = 30,
): { desde: string; hasta: string } {
  const hoy = aFechaHoraLocal(ahora).slice(0, 10);
  const ultimo = aFechaHoraLocal(
    new Date(ahora.getTime() + dias * 24 * 60 * 60 * 1000),
  ).slice(0, 10);

  return { desde: `${hoy}T00:00`, hasta: `${ultimo}T23:59` };
}
