/**
 * Resolución de URLs de los archivos guardados.
 *
 * En la base se guarda la **ruta** del objeto con su bucket adelante, por
 * ejemplo `comercios/8f3a…webp`. La URL se arma acá. En FerIA esa separación
 * fue lo que permitió mudar los archivos de un proveedor al disco del servidor
 * sin tocar un solo dato: cambia cómo se arma la URL, no lo que está guardado.
 *
 * Este módulo sólo lee variables `NEXT_PUBLIC_`, así que puede importarse
 * también desde componentes de cliente. La subida y el borrado, que tocan el
 * disco, viven aparte en `src/lib/storage.ts`.
 */

/**
 * Buckets públicos: cualquiera con la URL puede ver el archivo.
 *
 *  · `comercios` → logo y portada de cada local.
 *  · `cupones`   → la imagen de un cupón, cuando la tenga.
 *
 * Hoy no hay ninguno privado. Esta lista es la que la ruta `/archivos` usa de
 * lista blanca: si algún día se guarda algo que no es para todos (un
 * comprobante, la constancia de un comerciante), **no** se agrega acá.
 */
export const BUCKETS_PUBLICOS = ["comercios", "cupones"] as const;

export type BucketPublico = (typeof BUCKETS_PUBLICOS)[number];
export type Bucket = BucketPublico;

/** ¿Es uno de los buckets que se sirven sin preguntar quién pide? */
export function esBucketPublico(valor: string): valor is BucketPublico {
  return BUCKETS_PUBLICOS.some((bucket) => bucket === valor);
}

/**
 * Prefijo de las URL públicas cuando `NEXT_PUBLIC_ARCHIVOS_URL` no está.
 *
 * Es la ruta de este mismo sitio que entrega los archivos
 * (`src/app/archivos`), así que anda sin configurar nada.
 */
const PREFIJO_POR_DEFECTO = "/archivos";

/**
 * URL pública de un archivo. Devuelve `null` si no hay ruta cargada, para
 * poder pasarle el resultado directo a los componentes de imagen.
 */
export function urlPublica(ruta: string | null | undefined): string | null {
  if (!ruta) return null;

  // Una ruta absoluta ya es una URL de este sitio: se devuelve tal cual. Es el
  // caso de los datos de ejemplo, que usan fotos de `public/mercado`.
  if (ruta.startsWith("/")) return ruta;

  // Tolerancia: si alguna vez se guardó una URL completa, se devuelve tal cual.
  if (/^https?:\/\//i.test(ruta)) return ruta;

  // Va de la mano con `ALMACENAMIENTO_LOCAL`, que dice dónde se escriben; ésta
  // dice con qué URL se leen. Son dos variables porque las lee gente distinta:
  // aquélla sólo el servidor, ésta también el navegador. `||` y no `??`: el
  // `.env.example` la trae vacía, y una variable vacía no es `undefined`.
  const prefijo = process.env.NEXT_PUBLIC_ARCHIVOS_URL || PREFIJO_POR_DEFECTO;

  return `${prefijo.replace(/\/+$/, "")}/${ruta}`;
}

/** Separa `"comercios/abc.webp"` en su bucket y el nombre del objeto. */
export function partirRuta(
  ruta: string,
): { bucket: string; objeto: string } | null {
  const separador = ruta.indexOf("/");
  if (separador <= 0 || separador === ruta.length - 1) return null;
  return {
    bucket: ruta.slice(0, separador),
    objeto: ruta.slice(separador + 1),
  };
}
