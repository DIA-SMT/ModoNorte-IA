import type { EstadoComercio, MotivoDeTucus, Rol } from "@prisma/client";

import { PLAZO_DE_ANULACION } from "@/lib/canjes";
import { ZONA_HORARIA } from "@/lib/fechas";

/**
 * Las reglas de los Tucus: los puntos de cada local.
 *
 * **Son de cada local.** Los Tucus que alguien junta en la carnicería son de la
 * carnicería: no se mezclan con los de la librería, no son dinero, no se
 * compran ni se pasan a otra persona. El total que ve el cliente es sólo la
 * suma de lo que tiene en cada local.
 *
 * Cómo se juntan:
 *
 *  1. El cliente escanea con su celular el **QR fijo de la caja** del local
 *     (impreso una vez y pegado en el mostrador). Queda «en caja» unos
 *     minutos, y el vendedor lo ve en su pantalla.
 *  2. El vendedor lo elige y carga la **compra**: escribe el importe y los
 *     Tucus salen de la regla del local («1 Tucu cada $1.000»). Nunca se
 *     escriben puntos a mano.
 *  3. Y la **visita**: los Tucus por visita de la regla, una vez por día y
 *     por local. Va junto con la compra, en la misma confirmación, o sola si
 *     no compró nada.
 *
 * El orden —primero escanea el cliente, después carga el vendedor— es a
 * propósito: el vendedor siempre ve a quién le carga, y un QR fotografiado no
 * le sirve a nadie que no esté en el mostrador.
 *
 * Igual que `src/lib/canjes.ts`, esto es lógica pura —entran datos y un
 * instante, sale un veredicto— y es **la** regla: las pantallas la usan para
 * decidir qué mostrar y las escrituras (`src/lib/tucus-datos.ts`) la vuelven a
 * aplicar adentro de una transacción.
 */

// --------------------------------------------------------------------------
// La regla del local
// --------------------------------------------------------------------------

export interface ReglaDelLocal {
  /** Cuántos centavos de compra hacen un Tucu. */
  centavosPorTucu: number;
  /** Los Tucus de una visita sin compra. Cero: el local no da por visitas. */
  tucusPorVisita: number;
}

/**
 * La regla de un local que todavía no eligió la suya: 1 Tucu cada $1.000 y
 * 10 por visita. El dueño la cambia en «Tucus del local».
 */
export const REGLA_INICIAL: ReglaDelLocal = {
  centavosPorTucu: 100_000,
  tucusPorVisita: 10,
};

/** Lo mínimo y lo máximo que puede pedir un local por cada Tucu: de $1 a $100.000. */
export const CENTAVOS_POR_TUCU_MINIMO = 100;
export const CENTAVOS_POR_TUCU_MAXIMO = 10_000_000;

/** El tope de Tucus por visita: más que esto ya no es «pasar a saludar». */
export const TUCUS_POR_VISITA_MAXIMO = 50;

export type ProblemaDeRegla =
  | "pesos-invalido"
  | "pesos-fuera-de-rango"
  | "visita-invalida"
  | "visita-fuera-de-rango";

/** ¿Es una regla que se puede guardar? */
export function validarRegla(regla: ReglaDelLocal): ProblemaDeRegla | null {
  if (!Number.isSafeInteger(regla.centavosPorTucu)) return "pesos-invalido";
  if (
    regla.centavosPorTucu < CENTAVOS_POR_TUCU_MINIMO ||
    regla.centavosPorTucu > CENTAVOS_POR_TUCU_MAXIMO
  ) {
    return "pesos-fuera-de-rango";
  }
  if (!Number.isSafeInteger(regla.tucusPorVisita)) return "visita-invalida";
  if (regla.tucusPorVisita < 0 || regla.tucusPorVisita > TUCUS_POR_VISITA_MAXIMO) {
    return "visita-fuera-de-rango";
  }
  return null;
}

// --------------------------------------------------------------------------
// Importes y cálculo
// --------------------------------------------------------------------------

/** La compra más grande que se carga de una vez: $5.000.000. Más es un error de tipeo. */
export const IMPORTE_MAXIMO_CENTAVOS = 500_000_000;

/**
 * Un importe escrito como lo escribe alguien en Argentina, en centavos; `null`
 * si no se entiende.
 *
 * Acepta «12500», «12.500», «$ 12.500», «12.500,50» y «12500,5». El punto es
 * separador de miles y la coma, de decimales (dos como máximo). No acepta
 * signos ni letras: un importe negativo no es un importe.
 */
export function leerImporte(valor: unknown): number | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.replace(/[\s$]/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpio)) return null;
  const [enteros = "", decimales = ""] = limpio.split(",");
  const pesos = Number(enteros.replaceAll(".", ""));
  const centavos = Number(decimales.padEnd(2, "0"));
  const total = pesos * 100 + centavos;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Los Tucus de una compra: la parte entera del importe dividido lo que cuesta
 * un Tucu, con enteros (centavos). Lo que sobra no se guarda para la próxima:
 * en esta primera versión, el resto de cada compra se descarta.
 */
export function tucusPorCompra(importeCentavos: number, regla: ReglaDelLocal): number {
  if (importeCentavos <= 0 || regla.centavosPorTucu <= 0) return 0;
  return Math.floor(importeCentavos / regla.centavosPorTucu);
}

/** Cuánto le falta a un importe para llegar al primer Tucu, en centavos. */
export function faltaParaUnTucu(importeCentavos: number, regla: ReglaDelLocal): number {
  return Math.max(0, regla.centavosPorTucu - importeCentavos);
}

export type ProblemaDeImporte = "invalido" | "cero" | "excesivo" | "no-alcanza";

/** ¿Se puede cargar una compra por este importe? */
export function validarImporte(
  importeCentavos: number | null,
  regla: ReglaDelLocal,
): ProblemaDeImporte | null {
  if (importeCentavos === null || !Number.isSafeInteger(importeCentavos)) return "invalido";
  if (importeCentavos <= 0) return "cero";
  if (importeCentavos > IMPORTE_MAXIMO_CENTAVOS) return "excesivo";
  if (tucusPorCompra(importeCentavos, regla) === 0) return "no-alcanza";
  return null;
}

/** El número de ticket, si vino: hasta 30 letras, números y guiones. */
export function leerNumeroDeTicket(valor: unknown): string | null | "invalido" {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim().toUpperCase();
  if (limpio === "") return null;
  return /^[A-Z0-9][A-Z0-9-]{0,29}$/.test(limpio) ? limpio : "invalido";
}

// --------------------------------------------------------------------------
// En caja
// --------------------------------------------------------------------------

/**
 * Cuánto tiempo aparece alguien en la caja después de escanear el QR: quince
 * minutos. Alcanza para hacer la fila y pagar; quien escaneó y se fue deja de
 * aparecerle al vendedor.
 */
export const DURACION_EN_CAJA = 15 * 60 * 1000;

/**
 * Hasta cuándo el local puede deshacer una compra o una visita que cargó: lo
 * mismo que un canje, 24 horas. Alcanza para corregir «le cargué al que no
 * era» o «puse un cero de más».
 */
export const PLAZO_DE_ANULACION_DE_CARGA = PLAZO_DE_ANULACION;

/** ¿Esta persona sigue en caja? Escaneó hace poco y no la atendieron. */
export function enCaja(
  presencia: { llegadaEn: Date; atendidaEn: Date | null } | null,
  ahora: Date,
): boolean {
  if (!presencia || presencia.atendidaEn) return false;
  return ahora.getTime() - presencia.llegadaEn.getTime() <= DURACION_EN_CAJA;
}

/** Un renglón que la caja le cargó a alguien, tal como sale de la libreta. */
export interface RenglonDeCaja {
  numero: number;
  cantidad: number;
  motivo: MotivoDeTucus;
  saldoEnLocal: number | null;
  /** El importe, si el renglón es de una compra. */
  importeCentavos: number | null;
}

/** Lo que le cargaron a alguien con un mismo escaneo: la compra, la visita o las dos. */
export interface CargaEnCaja {
  /** El último renglón, para darlo por visto. */
  numero: number;
  /** Todo lo que sumó con este escaneo. */
  tucus: number;
  compra: { tucus: number; importeCentavos: number } | null;
  visita: { tucus: number } | null;
  /** Lo que tiene en el local después de la carga. */
  saldoEnLocal: number;
}

/**
 * Junta lo que la caja cargó desde que la persona escaneó. Una compra con
 * visita son dos renglones de la libreta, y el cliente tiene que ver la suma,
 * no sólo el último. `null` si no le cargaron nada.
 */
export function cargaEnCaja(renglones: readonly RenglonDeCaja[]): CargaEnCaja | null {
  const cargas = renglones
    .filter((r) => (r.motivo === "COMPRA" || r.motivo === "VISITA") && r.cantidad > 0)
    .sort((a, b) => a.numero - b.numero);
  const ultimo = cargas.at(-1);
  if (!ultimo) return null;

  const compras = cargas.filter((r) => r.motivo === "COMPRA");
  const visitas = cargas.filter((r) => r.motivo === "VISITA");
  const suma = (lista: readonly RenglonDeCaja[]) => lista.reduce((total, r) => total + r.cantidad, 0);
  return {
    numero: ultimo.numero,
    tucus: suma(cargas),
    compra:
      compras.length > 0
        ? {
            tucus: suma(compras),
            importeCentavos: compras.reduce((total, r) => total + (r.importeCentavos ?? 0), 0),
          }
        : null,
    visita: visitas.length > 0 ? { tucus: suma(visitas) } : null,
    saldoEnLocal: ultimo.saldoEnLocal ?? 0,
  };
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
// Cargar Tucus: compra o visita
// --------------------------------------------------------------------------

/**
 * Por qué la caja no le puede cargar Tucus a alguien.
 *
 *  · `comercio-no-aprobado` → el local todavía no está aprobado, o lo
 *                              suspendieron.
 *  · `cargas-bloqueadas`    → la Municipalidad pausó las cargas del local.
 *  · `no-esta-en-caja`      → no escaneó el QR, ya pasaron 15 minutos o ya
 *                              le cargaron algo con ese escaneo (la compra y
 *                              la visita, si van juntas, son una sola carga).
 *  · `propio`               → el dueño del local escaneó su propia caja.
 *  · `es-admin`             → una cuenta municipal.
 *  · `en-revision`          → la Municipalidad congeló sus Tucus.
 *  · `no-corresponde`       → una cuenta de demostración en un local real, o
 *                              una real en uno de ejemplo: no se mezclan.
 *  · `visitas-apagadas`     → (visita) el local da 0 Tucus por visita.
 *  · `ya-sumada`            → (visita) ya sumó la visita de hoy acá.
 */
export type MotivoDeNoCargar =
  | "comercio-no-aprobado"
  | "cargas-bloqueadas"
  | "no-esta-en-caja"
  | "propio"
  | "es-admin"
  | "en-revision"
  | "no-corresponde"
  | "visitas-apagadas"
  | "ya-sumada";

export type VeredictoDeCarga = { ok: true } | { ok: false; motivo: MotivoDeNoCargar };

export interface DatosParaCargar {
  /** Quién está en la caja. */
  vendedor: { usuarioId: string };
  comercio: { estado: EstadoComercio; esEjemplo: boolean; cargasBloqueadas: boolean };
  /** A quién se le carga. */
  cliente: { id: string; rol: Rol; esFicticia: boolean; congelado: boolean };
  /** Su escaneo del QR de esta caja, si lo hay. */
  presencia: { llegadaEn: Date; atendidaEn: Date | null } | null;
}

/**
 * ¿Se le pueden cargar Tucus? Para una visita, además `visita` con lo que
 * hace falta saber del día y de la regla.
 *
 * El orden importa para lo que se le dice al vendedor: primero lo que es del
 * local (no tiene arreglo hoy), después lo que es del cliente.
 */
export function puedeCargar(
  datos: DatosParaCargar,
  ahora: Date,
  visita?: { tucusPorVisita: number; yaSumadaHoy: boolean },
): VeredictoDeCarga {
  if (datos.comercio.estado !== "APROBADO") {
    return { ok: false, motivo: "comercio-no-aprobado" };
  }
  if (datos.comercio.cargasBloqueadas) return { ok: false, motivo: "cargas-bloqueadas" };
  if (datos.cliente.id === datos.vendedor.usuarioId) return { ok: false, motivo: "propio" };
  if (datos.cliente.rol === "ADMIN") return { ok: false, motivo: "es-admin" };
  // En los dos sentidos: una cuenta de prueba en un local real ensuciaría sus
  // números, y una persona real no puede juntar puntos en un local inventado.
  if (datos.cliente.esFicticia !== datos.comercio.esEjemplo) {
    return { ok: false, motivo: "no-corresponde" };
  }
  if (!enCaja(datos.presencia, ahora)) return { ok: false, motivo: "no-esta-en-caja" };
  if (datos.cliente.congelado) return { ok: false, motivo: "en-revision" };
  if (visita) {
    if (visita.tucusPorVisita <= 0) return { ok: false, motivo: "visitas-apagadas" };
    if (visita.yaSumadaHoy) return { ok: false, motivo: "ya-sumada" };
  }
  return { ok: true };
}

/** Lo que se le dice al vendedor cuando no se puede, en sus palabras. */
export function textoDeNoCargar(motivo: MotivoDeNoCargar): {
  titulo: string;
  texto: string;
} {
  switch (motivo) {
    case "comercio-no-aprobado":
      return {
        titulo: "Tu local todavía no puede cargar Tucus",
        texto: "Vas a poder hacerlo cuando la Municipalidad apruebe el alta del local.",
      };
    case "cargas-bloqueadas":
      return {
        titulo: "Las cargas de Tucus de tu local están en pausa",
        texto:
          "La Municipalidad pausó la carga de Tucus en este local. Comunicate con la Municipalidad para saber por qué.",
      };
    case "no-esta-en-caja":
      return {
        titulo: "Esa persona ya no está en caja",
        texto:
          "Pasaron más de 15 minutos desde que escaneó, o ya le cargaste algo. Pedile que escanee el QR de la caja de nuevo.",
      };
    case "propio":
      return {
        titulo: "Es tu propia cuenta",
        texto: "Los Tucus del local se les cargan a los clientes, no al dueño.",
      };
    case "es-admin":
      return {
        titulo: "Esa cuenta no junta Tucus",
        texto: "Es una cuenta del personal municipal.",
      };
    case "en-revision":
      return {
        titulo: "Esa cuenta no puede sumar Tucus por ahora",
        texto: "Sus Tucus están en revisión. No es nada que tengas que resolver vos.",
      };
    case "no-corresponde":
      return {
        titulo: "No se le puede cargar en este local",
        texto:
          "Las cuentas de prueba suman sólo en los locales de ejemplo, y las reales sólo en los reales.",
      };
    case "visitas-apagadas":
      return {
        titulo: "Tu local no da Tucus por visita",
        texto: "Lo podés cambiar en «Tucus del local». Las compras se cargan igual.",
      };
    case "ya-sumada":
      return {
        titulo: "Ya sumó la visita de hoy",
        texto: "Una visita por día en cada local. Si compra algo, cargale la compra.",
      };
  }
}

// --------------------------------------------------------------------------
// Anular una carga
// --------------------------------------------------------------------------

export type MotivoDeNoAnularCarga = "ya-anulada" | "fuera-de-plazo";

export type VeredictoDeAnulacionDeCarga =
  | { ok: true }
  | { ok: false; motivo: MotivoDeNoAnularCarga };

/** ¿El local puede deshacer esta compra o visita? */
export function puedeAnularCarga(
  carga: { creadoEn: Date; anuladaEn: Date | null },
  ahora: Date,
): VeredictoDeAnulacionDeCarga {
  if (carga.anuladaEn) return { ok: false, motivo: "ya-anulada" };
  if (ahora.getTime() - carga.creadoEn.getTime() > PLAZO_DE_ANULACION_DE_CARGA) {
    return { ok: false, motivo: "fuera-de-plazo" };
  }
  return { ok: true };
}

// --------------------------------------------------------------------------
// Cómo se dice
// --------------------------------------------------------------------------

const NUMERO = new Intl.NumberFormat("es-AR");
const PESOS = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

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

/** «$12.500», «$12.500,50»: un importe en centavos, en pesos. */
export function formatearPesos(centavos: number): string {
  return PESOS.format(centavos / 100).replace(/ /g, "");
}

/** «1 Tucu cada $1.000», para la caja, la billetera y la regla. */
export function textoDeRegla(regla: ReglaDelLocal): string {
  return `1 Tucu cada ${formatearPesos(regla.centavosPorTucu)}`;
}

/** «10 Tucus por visita» o «No da Tucus por visita». */
export function textoDeVisita(regla: ReglaDelLocal): string {
  return regla.tucusPorVisita > 0
    ? `${formatearTucus(regla.tucusPorVisita)} por visita`
    : "No da Tucus por visita";
}

/** Qué fue un renglón de la libreta, dicho para el cliente. */
export function textoDelMovimiento(
  motivo: MotivoDeTucus,
  local: string | null,
  importeCentavos: number | null = null,
): string {
  const compra = importeCentavos !== null ? `compra de ${formatearPesos(importeCentavos)}` : "compra";
  switch (motivo) {
    case "COMPRA":
      return importeCentavos !== null ? `Compra de ${formatearPesos(importeCentavos)}` : "Compra";
    case "ANULACION_DE_COMPRA":
      return `${local ?? "El local"} anuló una ${compra}`;
    case "BIENVENIDA":
      return "Bienvenida a MODO NORTE+";
    case "VISITA":
      return "Visita al local";
    case "ANULACION_DE_VISITA":
      return `${local ?? "El local"} anuló una visita`;
    case "CANJE_DE_CUPON":
      return "Cupón canjeado";
    case "ANULACION_DE_CANJE":
      return "Canje anulado";
    case "REVERSION_MUNICIPAL":
      return importeCentavos !== null
        ? `La Municipalidad revirtió una ${compra}`
        : "La Municipalidad revirtió una carga";
  }
}
