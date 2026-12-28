import { aFechaHoraLocal, desdeFechaHoraLocal } from "@/lib/fechas";

/**
 * Las reglas del tablero de la administración (`/admin/datos`): qué período se
 * mira, contra qué se compara y cómo se acomodan las cuentas para dibujarlas.
 *
 * Es lógica pura; las consultas están en `src/lib/tablero-datos.ts`.
 */

// --------------------------------------------------------------------------
// Qué se cuenta
// --------------------------------------------------------------------------

/**
 * Una **atención** es una vez que alguien pasó por un mostrador y quedó
 * registrado. Una compra que además sumó la visita del día son dos renglones
 * en la base pero una sola atención, y cuenta como compra: sumar los dos
 * inflaría los números de los locales que usan bien la caja.
 */
export const TIPOS_DE_ATENCION = ["compra", "canje", "visita"] as const;
export type TipoDeAtencion = (typeof TIPOS_DE_ATENCION)[number];

export type CuentaPorTipo = Record<TipoDeAtencion, number>;

export const sinAtenciones = (): CuentaPorTipo => ({
  compra: 0,
  canje: 0,
  visita: 0,
});

export const totalDe = (cuenta: CuentaPorTipo): number =>
  TIPOS_DE_ATENCION.reduce((suma, tipo) => suma + cuenta[tipo], 0);

/**
 * Los Tucus, por de dónde salen y a dónde van: los que dieron las compras, los
 * que dieron las visitas —también las que acompañaron una compra, porque se
 * entregaron igual— y los que se usaron para pagar un cupón.
 */
export const RUBROS_DE_TUCUS = ["compras", "visitas", "usados"] as const;
export type RubroDeTucus = (typeof RUBROS_DE_TUCUS)[number];
export type CuentaDeTucus = Record<RubroDeTucus, number>;

export const sinTucus = (): CuentaDeTucus => ({
  compras: 0,
  visitas: 0,
  usados: 0,
});

export const tucusEntregados = ({ compras, visitas }: CuentaDeTucus): number =>
  compras + visitas;

// --------------------------------------------------------------------------
// El período
// --------------------------------------------------------------------------

/** 84 días y no 90: son doce semanas justas, y se dibujan por semana. */
export const PERIODOS = [
  { dias: 7, etiqueta: "7 días" },
  { dias: 30, etiqueta: "30 días" },
  { dias: 84, etiqueta: "12 semanas" },
] as const;

export type DiasDelPeriodo = (typeof PERIODOS)[number]["dias"];

export const PERIODO_INICIAL: DiasDelPeriodo = 30;

/** El período que pide la URL, o el inicial si pide cualquier otra cosa. */
export function leerPeriodo(valor: string | undefined): DiasDelPeriodo {
  return (
    PERIODOS.find(({ dias }) => String(dias) === valor)?.dias ?? PERIODO_INICIAL
  );
}

/** «los últimos 30 días» y «los 30 días anteriores», o en femenino las semanas. */
export function textosDelPeriodo(dias: DiasDelPeriodo): {
  ultimos: string;
  anteriores: string;
} {
  return dias === 84
    ? { ultimos: "las últimas 12 semanas", anteriores: "las 12 semanas anteriores" }
    : { ultimos: `los últimos ${dias} días`, anteriores: `los ${dias} días anteriores` };
}

const DIA = 24 * 60 * 60 * 1000;

/** Suma días a una fecha «2026-12-28», sin hora ni zona de por medio. */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * DIA)
    .toISOString()
    .slice(0, 10);
}

export interface RangoDelTablero {
  dias: DiasDelPeriodo;
  /** El primer y el último día, en Tucumán: «2026-12-28». */
  primerDia: string;
  ultimoDia: string;
  desde: Date;
  hasta: Date;
  /**
   * El período anterior, cortado **a la misma hora**. Si a las diez de la
   * mañana se comparara contra un día entero, todo parecería venir en baja.
   */
  anterior: { desde: Date; hasta: Date };
}

/** Los últimos `dias` días de Tucumán, contando hoy. */
export function rangoDelTablero(
  ahora: Date,
  dias: DiasDelPeriodo,
): RangoDelTablero {
  const ultimoDia = aFechaHoraLocal(ahora).slice(0, 10);
  const primerDia = sumarDias(ultimoDia, 1 - dias);
  const desde = desdeFechaHoraLocal(`${primerDia}T00:00`) ?? ahora;

  return {
    dias,
    primerDia,
    ultimoDia,
    desde,
    hasta: ahora,
    anterior: {
      desde: new Date(desde.getTime() - dias * DIA),
      hasta: new Date(ahora.getTime() - dias * DIA),
    },
  };
}

/**
 * Desde cuándo cuentan «los últimos N días». Lo usan también el Resumen y la
 * página pública: contando 720 horas para atrás en lugar de 30 días de
 * calendario, entraba un pedazo del día 31 y las pantallas no coincidían.
 */
export const desdeHaceDias = (ahora: Date, dias: DiasDelPeriodo): Date =>
  rangoDelTablero(ahora, dias).desde;

// --------------------------------------------------------------------------
// Reales o de ejemplo
// --------------------------------------------------------------------------

export type OrigenDelTablero = "reales" | "ejemplo";

/**
 * De qué locales salen los números. Nunca de los dos juntos: un indicador
 * municipal no suma comercios inventados a los que existen.
 *
 * El administrador de demostración ve sólo los de ejemplo, pida lo que pida:
 * cuánto mueve un local de verdad es un dato de ese negocio.
 */
export function origenDelTablero({
  pedido,
  hayReales,
  esDemo,
}: {
  pedido: string | undefined;
  hayReales: boolean;
  esDemo: boolean;
}): OrigenDelTablero {
  if (esDemo || !hayReales) return "ejemplo";
  return pedido === "ejemplo" ? "ejemplo" : "reales";
}

// --------------------------------------------------------------------------
// La comparación
// --------------------------------------------------------------------------

export interface Variacion {
  sentido: "sube" | "baja" | "igual";
  texto: string;
}

/** Por debajo de esto un porcentaje engaña: de 1 a 3 es «+200 %». */
const MINIMO_PARA_PORCENTAJE = 10;

/** Cuánto cambió respecto del período anterior, o `null` si no hay contra qué. */
export function variacion(actual: number, anterior: number): Variacion | null {
  if (anterior === 0) return null;
  const diferencia = actual - anterior;
  const sentido =
    diferencia > 0 ? "sube" : diferencia < 0 ? "baja" : "igual";
  if (sentido === "igual") return { sentido, texto: "Igual" };

  const signo = sentido === "sube" ? "+" : "−";
  if (anterior < MINIMO_PARA_PORCENTAJE) {
    return {
      sentido,
      texto: `${signo}${Math.abs(diferencia).toLocaleString("es-AR")}`,
    };
  }
  const porcentaje = Math.round((Math.abs(diferencia) / anterior) * 100);
  return porcentaje === 0
    ? { sentido: "igual", texto: "Casi igual" }
    : { sentido, texto: `${signo}${porcentaje.toLocaleString("es-AR")} %` };
}

// --------------------------------------------------------------------------
// La serie por día o por semana
// --------------------------------------------------------------------------

export interface TramoDeLaSerie {
  /** «lun, 28 dic» o «22 dic al 28 dic». */
  nombre: string;
  /** Lo que entra debajo de la columna: «28 dic». */
  corto: string;
  cuenta: CuentaPorTipo;
  tucus: CuentaDeTucus;
}

const CON_DIA = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const CORTA = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const comoFecha = (dia: string): Date => new Date(`${dia}T00:00:00Z`);

/** De a cuántos días va cada columna. */
const pasoDeLaSerie = (dias: number): number => (dias > 31 ? 7 : 1);

/** En qué columna cae un día. Fuera del período da una que no existe. */
const numeroDeTramo = (dia: string, primerDia: string, paso: number): number =>
  Math.floor((Date.parse(dia) - Date.parse(primerDia)) / DIA / paso);

/**
 * Una columna por día, o por semana en el período largo. Los días sin
 * movimiento también van: un hueco es información, y sin él dos días separados
 * quedarían pegados.
 */
export function armarSerie(
  filas: ReadonlyArray<{ dia: string; tipo: TipoDeAtencion; cantidad: number }>,
  { dias, primerDia }: Pick<RangoDelTablero, "dias" | "primerDia">,
  deTucus: ReadonlyArray<{
    dia: string;
    rubro: RubroDeTucus;
    cantidad: number;
  }> = [],
): TramoDeLaSerie[] {
  const paso = pasoDeLaSerie(dias);

  const tramos = Array.from({ length: dias / paso }, (_, i): TramoDeLaSerie => {
    const inicio = sumarDias(primerDia, i * paso);
    const fin = sumarDias(inicio, paso - 1);
    const corto = CORTA.format(comoFecha(inicio));
    return {
      nombre:
        paso === 1
          ? CON_DIA.format(comoFecha(inicio))
          : `${corto} al ${CORTA.format(comoFecha(fin))}`,
      corto,
      cuenta: sinAtenciones(),
      tucus: sinTucus(),
    };
  });

  const tramoDe = (dia: string) => tramos[numeroDeTramo(dia, primerDia, paso)];
  for (const { dia, tipo, cantidad } of filas) {
    const tramo = tramoDe(dia);
    if (tramo) tramo.cuenta[tipo] += cantidad;
  }
  for (const { dia, rubro, cantidad } of deTucus) {
    const tramo = tramoDe(dia);
    if (tramo) tramo.tucus[rubro] += cantidad;
  }
  return tramos;
}

/**
 * Cuántos Tucus había al cerrar cada día (o semana) de la serie.
 *
 * Se arma de atrás para adelante, desde lo que hay ahora: así el último punto
 * es siempre el mismo número que muestra la pantalla en grande.
 */
export function armarSaldos(
  cambios: ReadonlyArray<{ dia: string; cantidad: number }>,
  { dias, primerDia }: Pick<RangoDelTablero, "dias" | "primerDia">,
  ahora: number,
): number[] {
  const paso = pasoDeLaSerie(dias);
  const porTramo = Array.from({ length: dias / paso }, () => 0);
  for (const { dia, cantidad } of cambios) {
    const tramo = numeroDeTramo(dia, primerDia, paso);
    if (porTramo[tramo] !== undefined) porTramo[tramo] += cantidad;
  }

  const saldos: number[] = [];
  let saldo = ahora;
  for (const cambio of porTramo.reverse()) {
    saldos.unshift(saldo);
    saldo -= cambio;
  }
  return saldos;
}

/**
 * Las marcas del eje, de cero al primer número redondo que alcanza al máximo.
 * Siempre enteras: no hay media atención.
 */
export function marcasDelEje(maximo: number): number[] {
  const tope = Math.max(1, Math.ceil(maximo));
  const crudo = tope / 4;
  const magnitud = 10 ** Math.floor(Math.log10(crudo));
  const paso = Math.max(
    1,
    [1, 2, 5, 10].map((n) => n * magnitud).find((n) => n >= crudo) ?? 1,
  );
  const cuantas = Math.ceil(tope / paso);
  return Array.from({ length: cuantas + 1 }, (_, i) => i * paso);
}

/**
 * El eje de un gráfico que también baja del cero. El paso es el mismo para los
 * dos lados: si cada uno tuviera el suyo, una columna de abajo se vería igual
 * de larga que una de arriba valiendo menos.
 */
export function marcasConSigno(arriba: number, abajo: number): number[] {
  const paso = marcasDelEje(Math.max(arriba, abajo))[1] ?? 1;
  const debajo = Math.ceil(Math.max(0, abajo) / paso);
  const encima = Math.max(1, Math.ceil(arriba / paso));
  return Array.from(
    { length: debajo + encima + 1 },
    (_, i) => (i - debajo) * paso,
  );
}

// --------------------------------------------------------------------------
// El mapa de días y horarios
// --------------------------------------------------------------------------

export const DIAS_DE_LA_SEMANA = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
] as const;

export interface MapaDeHorarios {
  /** Dónde empieza cada franja de dos horas: 8, 10, 12… */
  franjas: number[];
  /** Una fila por día, de lunes a domingo; una celda por franja. */
  filas: number[][];
  maximo: number;
  /** La celda con más movimiento, si hay una sola. */
  pico: { dia: number; franja: number } | null;
}

/**
 * Cuánto se mueve cada día en cada franja. De 8 a 20 siempre; si hubo
 * movimiento más temprano o más tarde el mapa se estira, en vez de perderlo.
 */
export function armarMapaDeHorarios(
  // `dia` como lo da PostgreSQL con ISODOW: 1 es lunes y 7, domingo.
  cuentas: ReadonlyArray<{ dia: number; hora: number; cantidad: number }>,
): MapaDeHorarios {
  const inicios = cuentas.map(({ hora }) => Math.floor(hora / 2) * 2);
  const primera = Math.min(8, ...inicios);
  const ultima = Math.max(18, ...inicios);
  const franjas = Array.from(
    { length: (ultima - primera) / 2 + 1 },
    (_, i) => primera + i * 2,
  );

  const filas = DIAS_DE_LA_SEMANA.map(() => franjas.map(() => 0));
  for (const { dia, hora, cantidad } of cuentas) {
    const fila = filas[dia - 1];
    const columna = (Math.floor(hora / 2) * 2 - primera) / 2;
    if (fila?.[columna] !== undefined) fila[columna] += cantidad;
  }

  const maximo = Math.max(0, ...filas.flat());
  const picos = filas.flatMap((fila, dia) =>
    fila.flatMap((valor, i) =>
      valor === maximo && maximo > 0 ? [{ dia, franja: franjas[i] ?? 0 }] : [],
    ),
  );
  return {
    franjas,
    filas,
    maximo,
    pico: picos.length === 1 ? (picos[0] ?? null) : null,
  };
}

/** De 0 (nada) a 4 (lo más movido), en cuartos del máximo. */
export function nivelDeCalor(valor: number, maximo: number): 0 | 1 | 2 | 3 | 4 {
  if (valor <= 0 || maximo <= 0) return 0;
  return Math.min(4, Math.ceil((valor / maximo) * 4)) as 1 | 2 | 3 | 4;
}

/** «3 h», «2 días»: cuánto se tardó en contestar, sin falsa precisión. */
export function textoDeEspera(horas: number): string {
  if (horas < 1) return "menos de 1 h";
  if (horas < 48) return `${Math.round(horas)} h`;
  return `${Math.round(horas / 24)} días`;
}
