import type { Planta, Rubro } from "@prisma/client";

import { PLANTAS, RUBROS } from "@/lib/etiquetas";

/**
 * Lo que llega por la URL a las páginas públicas, leído con desconfianza.
 *
 * Los filtros de `/beneficios` y `/locales` viven en la URL (`?rubro=…&q=…`):
 * así andan sin JavaScript, se pueden compartir y sobreviven al botón de atrás.
 * El precio es que la URL la escribe cualquiera, así que todo pasa por acá
 * antes de llegar a una consulta. La regla es la de `leerPagina`: un valor raro
 * se ignora y la página muestra algo, no se rompe.
 *
 * Es lógica pura —sólo se importan tipos de Prisma— y se prueba sin base.
 */

type Parametro = string | string[] | undefined;

/** Un parámetro repetido en la URL llega como arreglo: vale el primero. */
export function primero(valor: Parametro): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

/**
 * El rubro pedido, sólo si es uno del enum.
 *
 * `Object.hasOwn` y no `in`: con `in`, `?rubro=toString` sería un rubro.
 */
export function leerRubro(valor: Parametro): Rubro | undefined {
  const texto = primero(valor);
  return texto !== undefined && Object.hasOwn(RUBROS, texto)
    ? (texto as Rubro)
    : undefined;
}

/** La planta pedida, sólo si es una del enum. */
export function leerPlanta(valor: Parametro): Planta | undefined {
  const texto = primero(valor);
  return texto !== undefined && Object.hasOwn(PLANTAS, texto)
    ? (texto as Planta)
    : undefined;
}

/**
 * Un valor de la URL, sólo si es una de las claves de ese `Record` de
 * etiquetas (`ESTADOS_COMERCIO`, `ESTADOS_CUPON`…). Es `leerRubro` para
 * cualquier enum: lo usan los filtros del panel municipal.
 */
export function leerOpcion<Clave extends string>(
  valor: Parametro,
  etiquetas: Record<Clave, string>,
): Clave | undefined {
  const texto = primero(valor);
  return texto !== undefined && Object.hasOwn(etiquetas, texto)
    ? (texto as Clave)
    : undefined;
}

/** Más que esto no es alguien buscando una pizzería. */
export const LARGO_MAXIMO_BUSQUEDA = 60;

/**
 * El texto de búsqueda, saneado. Devuelve `""` si no queda nada que buscar.
 *
 * Qué se le saca, y por qué:
 *
 *  · Caracteres de control, y los espacios de más: no se buscan.
 *  · `%`, `_` y `\`: son los comodines y el escape de `LIKE`, que es en lo que
 *    termina un `contains`. La consulta va parametrizada —no hay inyección
 *    posible—, pero un `%%%%` haría recorrer la tabla entera para nada y un
 *    `_` encontraría cosas que nadie escribió.
 *  · Todo lo que pase del largo máximo.
 */
export function leerBusqueda(valor: Parametro): string {
  const texto = primero(valor);
  if (!texto) return "";

  return (
    texto
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/[%_\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, LARGO_MAXIMO_BUSQUEDA)
      .trim()
  );
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * ¿Tiene forma de UUID?
 *
 * Las columnas de id son `uuid`: pasarle a Prisma un `id` que no lo es no
 * devuelve «no encontrado», lanza. Sin este chequeo, `/beneficios/hola` sería
 * un error 500 en vez de un 404.
 */
export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor);
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Los que arma `generarSlug` no pasan de 80, más el sufijo de desempate. */
const LARGO_MAXIMO_SLUG = 100;

/** ¿Tiene la forma de los slugs que genera `src/lib/slug.ts`? */
export function esSlug(valor: unknown): valor is string {
  return (
    typeof valor === "string" &&
    valor.length <= LARGO_MAXIMO_SLUG &&
    SLUG.test(valor)
  );
}

/** Los filtros de un listado, ya validados. Los vacíos no se escriben. */
export interface FiltrosDeListado {
  rubro?: Rubro;
  planta?: Planta;
  q?: string;
  pagina?: number;
}

/**
 * Los filtros como parámetros de URL, para `Paginacion` y para los enlaces.
 * Sin `pagina`: cambiar un filtro vuelve siempre a la primera.
 */
export function parametrosDeFiltros(
  filtros: FiltrosDeListado,
): Record<string, string | undefined> {
  return {
    rubro: filtros.rubro,
    planta: filtros.planta,
    q: filtros.q || undefined,
  };
}

/**
 * La URL de un listado con esos filtros: `/beneficios?rubro=HOGAR&q=cama`.
 *
 * `ancla` es el `id` hasta donde bajar al llegar (`#resultados`): los filtros
 * están debajo de la portada, y sin ancla cada clic devolvería al comienzo de
 * la página.
 */
export function hrefDeListado(
  ruta: string,
  filtros: FiltrosDeListado,
  ancla?: string,
): string {
  const consulta = new URLSearchParams();

  for (const [clave, valor] of Object.entries(parametrosDeFiltros(filtros))) {
    if (valor) consulta.set(clave, valor);
  }
  if (filtros.pagina && filtros.pagina > 1) {
    consulta.set("pagina", String(filtros.pagina));
  }

  const texto = consulta.toString();
  return `${ruta}${texto ? `?${texto}` : ""}${ancla ? `#${ancla}` : ""}`;
}
