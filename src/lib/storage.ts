import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { comprimirImagen, LADO_PORTADA } from "@/lib/imagenes";
import { partirRuta, type Bucket } from "@/lib/media";

/**
 * Almacenamiento de archivos, en el disco del propio servidor.
 *
 * Guarda y devuelve rutas con el bucket adelante (`"comercios/abc.webp"`); las
 * URL se arman en `src/lib/media.ts`. Si algún día hiciera falta otro
 * proveedor, alcanza con escribir otra clase que implemente esta interfaz y
 * cambiar la instancia exportada al final del archivo.
 *
 * ⚠️ Sólo servidor: toca el sistema de archivos.
 */
export interface AlmacenamientoArchivos {
  /** Guarda el archivo y devuelve su ruta, ej. `comercios/abc.webp`. */
  guardar(archivo: File, bucket: Bucket, carpeta?: string): Promise<string>;
  /** Guarda un buffer ya procesado (lo que sale de `sharp`). */
  guardarBuffer(
    contenido: Buffer,
    bucket: Bucket,
    opciones?: { tipoMime?: string; carpeta?: string },
  ): Promise<string>;
  /** Elimina un archivo previamente guardado. Nunca lanza si no existe. */
  eliminar(ruta: string): Promise<void>;
  /** Lee un archivo, para entregarlo desde `/archivos`. */
  abrir(ruta: string): Promise<{ contenido: Buffer; tipoMime: string } | null>;
}

export const TAMANIO_MAXIMO_BYTES = 5 * 1024 * 1024; // 5 MB

const TIPOS_IMAGEN_PERMITIDOS: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

const EXTENSIONES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

/** La inversa de `EXTENSIONES`, para devolver el tipo al leer del disco. */
const TIPO_POR_EXTENSION: Record<string, string> = Object.fromEntries(
  Object.entries(EXTENSIONES).map(([tipo, extension]) => [extension, tipo]),
);

export class ErrorDeArchivo extends Error {}

/**
 * Valida tipo y tamaño de una imagen antes de guardarla.
 *
 * El tipo que se mira es el que declara el navegador, que cualquiera puede
 * falsear. No es la única barrera: después la imagen pasa por `sharp`, que la
 * decodifica y la reescribe, así que lo que llega al disco es siempre un WebP
 * hecho por nosotros y nunca los bytes que mandó el cliente.
 */
export function validarImagen(archivo: File): void {
  if (archivo.size === 0) {
    throw new ErrorDeArchivo("El archivo está vacío.");
  }
  if (archivo.size > TAMANIO_MAXIMO_BYTES) {
    throw new ErrorDeArchivo(
      `La imagen supera el tamaño máximo de ${TAMANIO_MAXIMO_BYTES / 1024 / 1024} MB.`,
    );
  }
  if (!TIPOS_IMAGEN_PERMITIDOS.includes(archivo.type)) {
    throw new ErrorDeArchivo(
      "Formato no permitido. Se aceptan imágenes JPG, PNG, WEBP o AVIF.",
    );
  }
}

/**
 * Almacenamiento en el disco del propio servidor.
 *
 * Guarda cada objeto en `<raíz>/<bucket>/<objeto>`, así que la ruta que queda
 * en la base (`comercios/abc.webp`) no dice nada de dónde está el disco. En
 * producción los archivos los entrega nginx desde la raíz; en desarrollo, y
 * para `next/image`, la ruta `/archivos` de este sitio.
 *
 * La raíz vive fuera del directorio de la versión desplegada a propósito: si
 * estuviera adentro, cada despliegue estrenaría un disco vacío y las fotos de
 * los comercios desaparecerían.
 */
class AlmacenamientoLocal implements AlmacenamientoArchivos {
  /**
   * La raíz se pide recién al usarla, no al construir: ver `raizLocal`.
   */
  constructor(private readonly raiz: () => string) {}

  /**
   * Convierte una ruta lógica en una del sistema de archivos, verificando que
   * no se escape de la raíz.
   *
   * La ruta `/archivos` recibe el camino directo de la URL, o sea que acá
   * llega lo que escriba cualquiera. Esto es una función que recibe un string
   * y abre un archivo: la comprobación va acá, al lado de la operación
   * peligrosa, y no en cada llamador.
   */
  private rutaEnDisco(ruta: string): string | null {
    const partes = partirRuta(ruta);
    if (!partes) return null;

    const raiz = this.raiz();
    const destino = path.resolve(raiz, partes.bucket, partes.objeto);
    const raizNormalizada = path.resolve(raiz) + path.sep;

    return destino.startsWith(raizNormalizada) ? destino : null;
  }

  private async escribir(
    bucket: Bucket,
    objeto: string,
    contenido: Buffer,
  ): Promise<string> {
    const ruta = `${bucket}/${objeto}`;
    const destino = this.rutaEnDisco(ruta);
    if (!destino) throw new ErrorDeArchivo("Ruta de archivo inválida.");

    try {
      await mkdir(path.dirname(destino), { recursive: true });
      // `wx` falla si el archivo ya existe. Con nombres UUID no debería pasar
      // nunca; si pasa, es mejor enterarse que pisar en silencio el archivo de
      // otra persona.
      await writeFile(destino, contenido, { flag: "wx" });
    } catch (error) {
      throw new ErrorDeArchivo(
        `No se pudo guardar el archivo en el disco: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return ruta;
  }

  /**
   * `carpeta` prefija el objeto. Usada con el id del comercio
   * (`cupones/<comercioId>/<uuid>.webp`), ese prefijo no es cosmético: es lo
   * que permite verificar después que una ruta que llega en un formulario le
   * pertenece a quien la manda, antes de borrarla o guardarla.
   */
  async guardar(archivo: File, bucket: Bucket, carpeta?: string): Promise<string> {
    const extension = EXTENSIONES[archivo.type] ?? ".bin";
    const nombre = `${randomUUID()}${extension}`;
    const objeto = carpeta ? `${carpeta}/${nombre}` : nombre;

    return this.escribir(
      bucket,
      objeto,
      Buffer.from(await archivo.arrayBuffer()),
    );
  }

  async guardarBuffer(
    contenido: Buffer,
    bucket: Bucket,
    opciones: { tipoMime?: string; carpeta?: string } = {},
  ): Promise<string> {
    const tipoMime = opciones.tipoMime ?? "image/webp";
    const extension = EXTENSIONES[tipoMime] ?? ".bin";
    const nombre = `${randomUUID()}${extension}`;
    const objeto = opciones.carpeta ? `${opciones.carpeta}/${nombre}` : nombre;

    return this.escribir(bucket, objeto, contenido);
  }

  async eliminar(ruta: string): Promise<void> {
    let destino: string | null;
    try {
      destino = this.rutaEnDisco(ruta);
    } catch {
      // Sin raíz configurada no hay nada que borrar, y esto «nunca lanza».
      return;
    }
    if (!destino) return;

    // Es limpieza, no parte del negocio. Que el archivo ya no esté no puede
    // tumbar la operación que lo estaba borrando.
    await rm(destino, { force: true }).catch(() => undefined);
  }

  async abrir(
    ruta: string,
  ): Promise<{ contenido: Buffer; tipoMime: string } | null> {
    const destino = this.rutaEnDisco(ruta);
    if (!destino) return null;

    try {
      return {
        contenido: await readFile(destino),
        tipoMime:
          TIPO_POR_EXTENSION[path.extname(destino).toLowerCase()] ??
          "application/octet-stream",
      };
    } catch {
      return null;
    }
  }
}

/** Dónde se guarda en desarrollo si nadie dijo otra cosa. Está en `.gitignore`. */
const RAIZ_DE_DESARROLLO = "./.archivos";

/**
 * La carpeta donde se guardan los archivos.
 *
 * `ALMACENAMIENTO_LOCAL` es su ruta. Va de la mano con
 * `NEXT_PUBLIC_ARCHIVOS_URL` en `src/lib/media.ts`: una dice dónde se escribe y
 * la otra con qué URL se lee.
 *
 * Sin la variable, en desarrollo se usa `./.archivos` para que el proyecto
 * arranque sin configurar nada. En producción **falla**, y a propósito: el
 * default caería adentro de la versión desplegada, cada despliegue estrenaría
 * una carpeta vacía y las fotos de los comercios desaparecerían sin que nada
 * avise. Es preferible un error el primer día que un disco que se vacía solo.
 *
 * Se lee al usarla y no al cargar el módulo: `next build` importa este archivo
 * (por la ruta `/archivos`) con `NODE_ENV=production`, y construir no tiene que
 * exigir una variable que sólo hace falta para servir.
 */
function raizLocal(): string {
  const configurada = process.env.ALMACENAMIENTO_LOCAL;
  if (configurada) return configurada;

  if (process.env.NODE_ENV === "production") {
    throw new ErrorDeArchivo(
      "Falta ALMACENAMIENTO_LOCAL: la carpeta donde se guardan las imágenes. " +
        "En producción no tiene valor por defecto, porque tiene que quedar " +
        "fuera del directorio de la versión desplegada. Ver .env.example.",
    );
  }

  return RAIZ_DE_DESARROLLO;
}

export const almacenamiento: AlmacenamientoArchivos = new AlmacenamientoLocal(
  raizLocal,
);

/**
 * Guarda una imagen opcional venida de un `FormData`, comprimida.
 *
 * Devuelve `null` si el campo vino vacío (el usuario no subió nada).
 *
 * La compresión no es un agregado: ver `comprimirImagen` para qué se le hace y
 * qué no.
 */
export async function guardarImagenOpcional(
  valor: FormDataEntryValue | null,
  bucket: Bucket,
  opciones: { ladoMaximo?: number; carpeta?: string } = {},
): Promise<string | null> {
  if (!(valor instanceof File) || valor.size === 0) return null;
  validarImagen(valor);

  const entrada = Buffer.from(await valor.arrayBuffer());

  let comprimida: Buffer;
  try {
    comprimida = await comprimirImagen(
      entrada,
      opciones.ladoMaximo ?? LADO_PORTADA,
    );
  } catch {
    // `sharp` no la pudo leer: dice ser una imagen y no lo es, o está rota.
    throw new ErrorDeArchivo(
      "No pudimos leer la imagen. Probá con otro archivo JPG, PNG o WEBP.",
    );
  }

  return almacenamiento.guardarBuffer(comprimida, bucket, {
    carpeta: opciones.carpeta,
  });
}
