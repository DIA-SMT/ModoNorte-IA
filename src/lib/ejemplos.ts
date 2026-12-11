/**
 * Datos de EJEMPLO: los cupones que carga el seed.
 *
 * Nada de esto es real: los locales no llevan nombre propio a propósito
 * («Local 12»), para que nadie los confunda con un comercio que existe.
 *
 * Ya no lo muestra ninguna página. Todas las de la plataforma —`/beneficios`,
 * `/locales`, `/negocios` y, desde la fase E, `/datos`— leen la base. Lo que
 * queda es de donde `prisma/seed.ts` saca los cupones de demostración:
 *
 *  · `PROMOCIONES`, la lista. No borrarla sin mover esos datos al seed.
 *  · `RUBROS` y `Promocion`, sus tipos. `etiquetas.test.ts` verifica que estos
 *    rubros se llamen igual que los de la base.
 *
 * Los números inventados que tenía la maqueta de `/datos` (`INDICADORES`,
 * `MOVIMIENTO_POR_RUBRO`) se borraron: los indicadores salen de la base
 * (`src/lib/indicadores-datos.ts`).
 */

export const RUBROS = [
  "Gastronomía",
  "Almacén y fiambrería",
  "Indumentaria",
  "Hogar",
  "Servicios",
] as const;

export type Rubro = (typeof RUBROS)[number];

export interface Promocion {
  id: string;
  local: string;
  rubro: Rubro;
  titulo: string;
  detalle: string;
  /** Texto corto del sello: «2×1», «20 %»… */
  sello: string;
  vigencia: string;
}

export const PROMOCIONES: Promocion[] = [
  { id: "p1", local: "Local 04 · Planta alta", rubro: "Gastronomía", titulo: "Pizza de parado, como antes", detalle: "Dos porciones y una bebida a precio promocional, en la barra.", sello: "2×1", vigencia: "Lunes a jueves" },
  { id: "p2", local: "Local 12 · Planta baja", rubro: "Almacén y fiambrería", titulo: "Picada del Mercado", detalle: "Descuento llevando fiambres y quesos seleccionados.", sello: "15 %", vigencia: "Todos los días" },
  { id: "p3", local: "Local 21 · Planta baja", rubro: "Indumentaria", titulo: "Temporada de verano", detalle: "Segunda prenda con descuento presentando el beneficio.", sello: "30 %", vigencia: "Hasta fin de mes" },
  { id: "p4", local: "Isla 3 · Planta alta", rubro: "Gastronomía", titulo: "Café y medialunas", detalle: "Desayuno completo para dos en la terraza.", sello: "Combo", vigencia: "De 8 a 11 h" },
  { id: "p5", local: "Local 30 · Planta alta", rubro: "Hogar", titulo: "Renová tu descanso", detalle: "Cuotas sin interés en productos seleccionados.", sello: "6 cuotas", vigencia: "Fines de semana" },
  { id: "p6", local: "Local 08 · Planta alta", rubro: "Servicios", titulo: "Corte y peinado", detalle: "Precio especial para vecinos registrados.", sello: "20 %", vigencia: "Martes y miércoles" },
  { id: "p7", local: "Local 15 · Planta baja", rubro: "Almacén y fiambrería", titulo: "Empanadas por docena", detalle: "Llevando dos docenas, la tercera con descuento.", sello: "3×2", vigencia: "Viernes" },
  { id: "p8", local: "Local 26 · Planta baja", rubro: "Indumentaria", titulo: "Vuelta al Mercado", detalle: "Regalo de bienvenida con tu primera compra.", sello: "Regalo", vigencia: "Diciembre" },
];
