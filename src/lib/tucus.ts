import type { EstadoComercio, MotivoDeTucus, Rol } from "@prisma/client";

import { PLAZO_DE_ANULACION } from "@/lib/canjes";
import { ZONA_HORARIA } from "@/lib/fechas";

/**
 * Las reglas de los Tucus, la moneda del Mercado: cuántos se ganan, cuándo y
 * quién puede darlos.
 *
 * Etapa 1: se ganan de dos maneras.
 *
 *  · **Bienvenida**, una sola vez por cuenta, para que valga la pena crearla.
 *  · **Visitas**: el vecino muestra «Mi QR» en un local, el comercio lo escanea
 *    y toca «Sumar visita». Una por local y por día.
 *
 * Todavía no se gastan; en la etapa siguiente compran cupones. Para entonces
 * ya está lo que cuida que no se puedan fabricar: los Tucus de una visita
 * maduran 48 horas antes de poder gastarse, la Municipalidad puede congelar
 * una cuenta, revertir visitas y quitarle a un local la posibilidad de sumar,
 * y la libreta va encadenada con huellas (`src/lib/tucus-huella.ts`).
 *
 * Igual que `src/lib/canjes.ts`, esto es lógica pura —entran datos y un
 * instante, sale un veredicto— y es **la** regla: las pantallas la usan para
 * decidir qué mostrar y las escrituras (`src/lib/tucus-datos.ts`) la vuelven a
 * aplicar adentro de una transacción. Lo que impide las carreras está allá.
 */

// --------------------------------------------------------------------------
// Cuántos
// --------------------------------------------------------------------------

/** Los Tucus de regalo por crear la cuenta. */
export const TUCUS_DE_BIENVENIDA = 100;

/** Los Tucus de una visita confirmada. */
export const TUCUS_POR_VISITA = 10;

/**
 * Cuántas visitas con Tucus puede sumar una persona en un día, entre todos los
 * locales.
 *
 * Una visita por local y por día ya lo dice la base. Esto es lo otro: que un
 * grupo de locales amigos no le pueda regalar Tucus sin techo a una misma
 * cuenta. Cinco locales en una mañana es una buena vuelta por el Mercado; más
 * que eso, en un solo día, es raro.
 */
export const VISITAS_POR_DIA = 5;

/**
 * Cuánto vale un «Mi QR» desde que se genera: diez minutos.
 *
 * Lo mismo que el código de un canje, y por lo mismo: es el tiempo de estar
 * frente al mostrador. Una captura que se reenvía deja de servir enseguida, y
 * el código corto tiene pocos minutos para que alguien lo adivine. Al vencer,
 * la pantalla del vecino pide otro sola.
 */
export const DURACION_DEL_PASE = 10 * 60 * 1000;

/**
 * Hasta cuándo el local puede deshacer una visita que confirmó: lo mismo que un
 * canje, 24 horas. Alcanza para corregir «le sumé al que no era».
 */
export const PLAZO_DE_ANULACION_DE_VISITA = PLAZO_DE_ANULACION;

/**
 * Cuánto tardan en poder gastarse los Tucus de una visita: 48 horas.
 *
 * Es el tiempo para auditar. Sin él, un local que regala visitas a amigos
 * convierte esos Tucus en cupones de otro local en el mismo día, y cuando
 * alguien lo ve ya no hay qué revertir. La bienvenida se puede gastar en el
 * acto: la cuenta viene de CiDiTuc, con documento verificado.
 */
export const MADURACION_DE_VISITA = 48 * 60 * 60 * 1000;

/**
 * Desde cuándo se puede gastar un renglón nuevo de la libreta.
 *
 * Una anulación o una reversión hereda la fecha de la visita que deshace si
 * es más tarde que `ahora`: así, mientras la visita no maduró, los dos renglones
 * quedan fuera de lo disponible y se compensan entre sí, en lugar de que el
 * descuento le reste al vecino Tucus que sí tenía disponibles.
 */
export function disponibleDesde(
  motivo: MotivoDeTucus,
  ahora: Date,
  visita?: { disponibleDesde: Date } | null,
): Date {
  if (motivo === "VISITA") return new Date(ahora.getTime() + MADURACION_DE_VISITA);
  if (visita && visita.disponibleDesde.getTime() > ahora.getTime()) {
    return visita.disponibleDesde;
  }
  return ahora;
}

/**
 * Los Tucus que una cuenta puede gastar ahora: la suma de los renglones ya
 * maduros. Nunca es más que el saldo (lo que falta madurar suma cero o más).
 */
export function tucusDisponibles(
  renglones: ReadonlyArray<{ cantidad: number; disponibleDesde: Date }>,
  ahora: Date,
): number {
  let suma = 0;
  for (const renglon of renglones) {
    if (renglon.disponibleDesde.getTime() <= ahora.getTime()) suma += renglon.cantidad;
  }
  return suma;
}

/** Cuándo vence un pase generado en `ahora`. */
export function vencimientoDelPase(ahora: Date): Date {
  return new Date(ahora.getTime() + DURACION_DEL_PASE);
}

/** ¿El pase sirve todavía? El borde es del lado de «vencido». */
export function paseVigente(pase: { expiraEn: Date }, ahora: Date): boolean {
  return pase.expiraEn.getTime() > ahora.getTime();
}

// --------------------------------------------------------------------------
// El día
// --------------------------------------------------------------------------

const PARTES_DEL_DIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * El día de Tucumán al que pertenece un instante, como la medianoche UTC de esa
 * fecha: lo que Prisma espera para una columna `@db.Date`.
 *
 * Con la fecha UTC a secas, una visita a las 22 h de Tucumán —la 1 de la
 * mañana UTC— contaría para el día siguiente, y quien pasó por un local a la
 * noche podría volver a sumar ahí a las 9 de la mañana «del mismo día».
 */
export function diaEnTucuman(instante: Date): Date {
  const partes = PARTES_DEL_DIA.formatToParts(instante);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    Number(partes.find((parte) => parte.type === tipo)?.value);
  return new Date(Date.UTC(valor("year"), valor("month") - 1, valor("day")));
}

// --------------------------------------------------------------------------
// Bienvenida
// --------------------------------------------------------------------------

/**
 * ¿A esta cuenta le corresponde la bienvenida?
 *
 * A todos menos al personal municipal, que no junta ni gasta Tucus. Un
 * comerciante sí: tener un local no le quita lo de vecino.
 */
export function correspondeBienvenida(rol: Rol): boolean {
  return rol !== "ADMIN";
}

// --------------------------------------------------------------------------
// Sumar una visita
// --------------------------------------------------------------------------

/**
 * Por qué un local no puede sumarle una visita a alguien.
 *
 *  · `pase-vencido`         → el QR pasó sus diez minutos.
 *  · `propio`               → el comerciante escaneó su propio QR.
 *  · `comercio-no-aprobado` → el local todavía no está aprobado, o lo
 *                              suspendieron.
 *  · `visitas-bloqueadas`   → la Municipalidad le quitó al local la
 *                              posibilidad de sumar visitas.
 *  · `es-admin`             → el QR es de una cuenta municipal.
 *  · `en-revision`          → la Municipalidad congeló los Tucus del vecino.
 *  · `no-corresponde`       → una cuenta de demostración en un local real, o
 *                              una real en uno de ejemplo: no se mezclan.
 *  · `ya-sumada`            → ese vecino ya sumó hoy en este local.
 *  · `tope-diario`          → ese vecino ya sumó hoy en `VISITAS_POR_DIA`
 *                              locales.
 */
export type MotivoDeNoSumar =
  | "pase-vencido"
  | "propio"
  | "comercio-no-aprobado"
  | "visitas-bloqueadas"
  | "es-admin"
  | "en-revision"
  | "no-corresponde"
  | "ya-sumada"
  | "tope-diario";

export type VeredictoDeVisita =
  | { ok: true }
  | { ok: false; motivo: MotivoDeNoSumar };

export interface DatosParaSumar {
  /** Quién está en el mostrador. */
  comerciante: { usuarioId: string };
  comercio: {
    estado: EstadoComercio;
    esEjemplo: boolean;
    visitasBloqueadas: boolean;
  };
  /** De quién es el QR. */
  vecino: { id: string; rol: Rol; esDemo: boolean; congelado: boolean };
  pase: { expiraEn: Date };
  /** ¿Ya hay una visita de este vecino hoy en este local (anulada o no)? */
  yaSumadaHoy: boolean;
  /** Visitas de este vecino hoy en cualquier local, sin contar las anuladas. */
  visitasDeHoy: number;
}

/**
 * ¿Se le puede sumar la visita?
 *
 * El orden importa para lo que se le dice al comerciante: primero lo que es
 * del QR o del local (no tiene arreglo hoy), después lo que es del vecino.
 */
export function puedeSumarVisita(
  datos: DatosParaSumar,
  ahora: Date,
): VeredictoDeVisita {
  if (!paseVigente(datos.pase, ahora)) return { ok: false, motivo: "pase-vencido" };
  if (datos.comercio.estado !== "APROBADO") {
    return { ok: false, motivo: "comercio-no-aprobado" };
  }
  if (datos.comercio.visitasBloqueadas) {
    return { ok: false, motivo: "visitas-bloqueadas" };
  }
  if (datos.vecino.id === datos.comerciante.usuarioId) {
    return { ok: false, motivo: "propio" };
  }
  if (datos.vecino.rol === "ADMIN") return { ok: false, motivo: "es-admin" };
  if (datos.vecino.congelado) return { ok: false, motivo: "en-revision" };
  if (datos.vecino.esDemo !== datos.comercio.esEjemplo) {
    return { ok: false, motivo: "no-corresponde" };
  }
  if (datos.yaSumadaHoy) return { ok: false, motivo: "ya-sumada" };
  if (datos.visitasDeHoy >= VISITAS_POR_DIA) {
    return { ok: false, motivo: "tope-diario" };
  }
  return { ok: true };
}

/** Lo que se le dice al comerciante cuando no se puede, en sus palabras. */
export function textoDeNoSumar(motivo: MotivoDeNoSumar): {
  titulo: string;
  texto: string;
} {
  switch (motivo) {
    case "pase-vencido":
      return {
        titulo: "Ese QR venció",
        texto:
          "Dura 10 minutos. Pedile al vecino que abra «Mis Tucus» de nuevo: se genera otro solo.",
      };
    case "propio":
      return {
        titulo: "Es tu propio QR",
        texto: "Las visitas se suman a los vecinos que vienen a tu local.",
      };
    case "comercio-no-aprobado":
      return {
        titulo: "Tu local todavía no puede sumar visitas",
        texto:
          "Vas a poder hacerlo cuando la Municipalidad apruebe el alta del local.",
      };
    case "visitas-bloqueadas":
      return {
        titulo: "Las visitas de tu local están en pausa",
        texto:
          "La Municipalidad pausó la posibilidad de sumar visitas en este local. Comunicate con la Municipalidad para saber por qué.",
      };
    case "en-revision":
      return {
        titulo: "Esa cuenta no puede sumar visitas por ahora",
        texto:
          "Sus Tucus están en revisión. No es nada que tengas que resolver vos.",
      };
    case "es-admin":
      return {
        titulo: "Esa cuenta no junta Tucus",
        texto: "Es una cuenta del personal municipal.",
      };
    case "no-corresponde":
      return {
        titulo: "No se puede sumar en este local",
        texto:
          "Las cuentas de demostración suman sólo en los locales de ejemplo, y las reales sólo en los reales.",
      };
    case "ya-sumada":
      return {
        titulo: "Ya sumó la visita de hoy",
        texto: "Cada vecino suma una visita por local y por día. ¡Mañana de nuevo!",
      };
    case "tope-diario":
      return {
        titulo: "Llegó al máximo de hoy",
        texto: `Se pueden sumar visitas en hasta ${VISITAS_POR_DIA} locales por día. Mañana puede seguir juntando.`,
      };
  }
}

// --------------------------------------------------------------------------
// Anular una visita
// --------------------------------------------------------------------------

export type MotivoDeNoAnularVisita = "ya-anulada" | "fuera-de-plazo";

export type VeredictoDeAnulacionDeVisita =
  | { ok: true }
  | { ok: false; motivo: MotivoDeNoAnularVisita };

/** ¿El local puede deshacer esta visita? */
export function puedeAnularVisita(
  visita: { creadoEn: Date; anuladaEn: Date | null },
  ahora: Date,
): VeredictoDeAnulacionDeVisita {
  if (visita.anuladaEn) return { ok: false, motivo: "ya-anulada" };
  if (ahora.getTime() - visita.creadoEn.getTime() > PLAZO_DE_ANULACION_DE_VISITA) {
    return { ok: false, motivo: "fuera-de-plazo" };
  }
  return { ok: true };
}

// --------------------------------------------------------------------------
// Cómo se dice
// --------------------------------------------------------------------------

const NUMERO = new Intl.NumberFormat("es-AR");

/** «1 Tucu», «10 Tucus», «1.250 Tucus». */
export function formatearTucus(cantidad: number): string {
  return `${NUMERO.format(cantidad)} ${Math.abs(cantidad) === 1 ? "Tucu" : "Tucus"}`;
}

/** «+10», «−10»: la cantidad de un renglón de la libreta, con su signo. */
export function conSigno(cantidad: number): string {
  if (cantidad > 0) return `+${NUMERO.format(cantidad)}`;
  // El signo menos tipográfico, no el guion: se lee mejor al lado del número.
  if (cantidad < 0) return `−${NUMERO.format(-cantidad)}`;
  return "0";
}

/** Qué fue un renglón de la libreta, dicho para el vecino. */
export function textoDelMovimiento(
  motivo: MotivoDeTucus,
  local: string | null,
): string {
  switch (motivo) {
    case "BIENVENIDA":
      return "Bienvenida a MODO NORTE+";
    case "VISITA":
      return local ? `Visita a ${local}` : "Visita a un local";
    case "ANULACION_DE_VISITA":
      return local
        ? `${local} anuló una visita`
        : "Un local anuló una visita";
    case "REVERSION_MUNICIPAL":
      return local
        ? `La Municipalidad revirtió una visita a ${local}`
        : "La Municipalidad revirtió una visita";
  }
}
