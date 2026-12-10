import sharp from "sharp";

/**
 * Compresión de las imágenes que suben los comercios: logo, portada y la
 * imagen de un cupón.
 *
 * Viene de FerIA, de donde se trajo sólo esto. Allá el archivo también mejora
 * fotos de producto (encuadre, exposición, fondo blanco); acá no hay catálogo
 * de productos, así que no vino.
 */

/** Calidad WebP. 82 mantiene detalle de textura sin inflar el disco. */
const CALIDAD = 82;

/**
 * Lado máximo de una portada.
 *
 * 1600 porque es la única que se muestra a ancho completo, en el encabezado
 * del local. Más que eso no se ve en ninguna pantalla y sólo sirve para que el
 * vecino descargue píxeles que nadie mira.
 */
export const LADO_PORTADA = 1600;

/**
 * Lado máximo de un logo.
 *
 * Se muestra a 128 px en el panel y más chico todavía en las tarjetas del
 * directorio, así que 512 ya da de sobra para una pantalla retina.
 */
export const LADO_LOGO = 512;

/**
 * Deja una imagen en WebP y con un tamaño razonable.
 *
 * En FerIA estas imágenes se subían **tal cual venían** y se midió lo que
 * costaba: había un PNG de 2,9 MB que bajaba entero a cada visita. Por eso acá
 * la compresión está desde el primer día.
 *
 * No se retoca nada: no se levanta la exposición ni se toca el fondo. Una
 * portada es una escena y un logo es una marca; meterles mano sería
 * estropearlos. Lo único que se hace es:
 *
 * - `rotate()`, que aplica la orientación del EXIF. Sin esto una foto vertical
 *   de celular se publica acostada. De paso, al reescribir la imagen se van los
 *   metadatos: la foto que sacó un comerciante con el teléfono no sale
 *   publicada con las coordenadas de dónde la sacó.
 * - `inside` con `withoutEnlargement`, que **no recorta**: topea el lado mayor y
 *   respeta la proporción. Una imagen que ya es chica sale igual que entró.
 * - WebP, que es donde está la mayor parte de la diferencia frente a un PNG.
 *
 * No se aplana el fondo: un logo con transparencia tiene que seguir teniéndola.
 */
export async function comprimirImagen(
  entrada: Buffer,
  ladoMaximo: number,
): Promise<Buffer> {
  return sharp(entrada, { failOn: "none" })
    .rotate()
    .resize(ladoMaximo, ladoMaximo, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: CALIDAD })
    .toBuffer();
}
