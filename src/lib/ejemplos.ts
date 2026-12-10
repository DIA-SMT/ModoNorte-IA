/**
 * Datos de EJEMPLO para el prototipo de la plataforma.
 *
 * Nada de esto es real: los locales no llevan nombre propio a propósito
 * («Local 12»), para que nadie los confunda con un comercio que existe. Se
 * reemplazan por la base de datos a medida que la plataforma se conecta.
 *
 * Qué sigue usando cada cosa:
 *
 *  · `PROMOCIONES` ya no la muestra ninguna página: `/beneficios` lee la
 *    base. Sigue acá porque es de donde `prisma/seed.ts` saca los cupones de
 *    ejemplo que carga. No borrarla sin mover esos datos al seed.
 *  · `RUBROS` y `Promocion` los usa la maqueta del panel de `/negocios`.
 *  · El resto, las maquetas de `/negocios` y `/datos`.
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

export const SUGERENCIAS_IA = [
  { titulo: "Tu mejor horario es el mediodía", texto: "El 46 % de los canjes fue entre las 12 y las 14 h. Probá una promoción corta en esa franja.", accion: "Crear promo de mediodía" },
  { titulo: "Los martes tenés lugar para crecer", texto: "Es tu día más flojo y el de mayor circulación en el patio de comidas.", accion: "Programar para el martes" },
  { titulo: "Los vecinos piden opciones para compartir", texto: "En las opiniones se repite «para dos» y «familia». Un combo podría funcionar.", accion: "Armar un combo" },
];

export const RESULTADOS_SEMANA = [
  { dia: "Lun", canjes: 18 },
  { dia: "Mar", canjes: 11 },
  { dia: "Mié", canjes: 22 },
  { dia: "Jue", canjes: 27 },
  { dia: "Vie", canjes: 41 },
  { dia: "Sáb", canjes: 52 },
  { dia: "Dom", canjes: 34 },
];

export const INDICADORES = [
  { rotulo: "Beneficios canjeados", valor: 3260, sufijo: "" },
  { rotulo: "Comercios activos", valor: 41, sufijo: "" },
  { rotulo: "Satisfacción ciudadana", valor: 92, sufijo: " %" },
  { rotulo: "Comercios capacitados", valor: 27, sufijo: "" },
];

export const MOVIMIENTO_POR_RUBRO: { rubro: Rubro; canjes: number }[] = [
  { rubro: "Gastronomía", canjes: 1420 },
  { rubro: "Almacén y fiambrería", canjes: 780 },
  { rubro: "Indumentaria", canjes: 540 },
  { rubro: "Hogar", canjes: 310 },
  { rubro: "Servicios", canjes: 210 },
];
