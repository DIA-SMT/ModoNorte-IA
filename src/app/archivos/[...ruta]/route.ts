import { NextResponse } from "next/server";

import { esBucketPublico, partirRuta } from "@/lib/media";
import { almacenamiento } from "@/lib/storage";

/**
 * Entrega un archivo de un bucket **público** desde el almacenamiento.
 *
 * En producción esta ruta casi no se usa: la idea es que nginx intercepte
 * `/archivos/` y sirva el archivo del disco sin molestar a Node. Existe igual,
 * y no es redundante, por dos motivos:
 *
 *  · `next/image` optimiza las fotos, y para hacerlo se pide el original **a sí
 *    mismo**, no al proxy de adelante. Sin esta ruta el optimizador recibe un
 *    404 y todas las imágenes subidas quedan rotas. En FerIA fue exactamente lo
 *    que estuvo a punto de pasar al mudar los archivos al disco.
 *  · En desarrollo no hay ningún nginx delante, así que ésta es la única forma
 *    de ver las fotos.
 *
 * ⚠️ Sólo los buckets públicos. La lista blanca es `BUCKETS_PUBLICOS`
 * (src/lib/media.ts); lo que no esté ahí no sale por acá aunque el archivo
 * exista en la misma carpeta.
 */
export const runtime = "nodejs";

export async function GET(
  _peticion: Request,
  { params }: { params: Promise<{ ruta: string[] }> },
): Promise<NextResponse> {
  const { ruta } = await params;
  const camino = ruta.join("/");

  const partes = partirRuta(camino);
  if (!partes) {
    return new NextResponse("Ruta inválida", { status: 400 });
  }

  // La lista blanca es la barrera, y va antes de tocar el disco: cualquier
  // bucket que no esté ahí no se sirve, aunque el archivo exista.
  if (!esBucketPublico(partes.bucket)) {
    return new NextResponse("No encontrado", { status: 404 });
  }

  let archivo;
  try {
    archivo = await almacenamiento.abrir(camino);
  } catch (error) {
    // Falta `ALMACENAMIENTO_LOCAL` en producción. Para quien pide la imagen es
    // un 404 más; el motivo queda en el log, que es donde sirve.
    console.error("[archivos]", error instanceof Error ? error.message : error);
    return new NextResponse("No encontrado", { status: 404 });
  }

  if (!archivo) {
    return new NextResponse("No encontrado", { status: 404 });
  }

  return new NextResponse(new Uint8Array(archivo.contenido), {
    headers: {
      "Content-Type": archivo.tipoMime,
      // Cada objeto lleva un UUID y nunca se reescribe, así que el contenido de
      // una ruta no cambia jamás: cambiar el logo de un local sube otro archivo
      // con otro nombre. Por eso se puede cachear un año.
      "Cache-Control": "public, max-age=31536000, immutable",
      // Que el navegador no adivine el tipo: lo que se sirve es lo que dice la
      // extensión, y nada de acá se tiene que poder interpretar como HTML.
      "X-Content-Type-Options": "nosniff",
    },
  });
}
