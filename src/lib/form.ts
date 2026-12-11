import { ZodError } from "zod";

import { esControlDeFlujoDeNext } from "@/lib/errores";

/**
 * Estado que devuelven todas las Server Actions de formularios.
 * Se consume desde el cliente con `useActionState`.
 */
export interface EstadoFormulario {
  ok?: boolean;
  mensaje?: string;
  /** Errores por campo, tal como los agrupa Zod. */
  errores?: Record<string, string[]>;
}

export const ESTADO_INICIAL: EstadoFormulario = {};

/** Convierte un `ZodError` en el estado que espera el formulario. */
export function estadoDesdeZod(error: ZodError): EstadoFormulario {
  const porCampo = error.flatten().fieldErrors;
  const errores: Record<string, string[]> = {};

  for (const [campo, mensajes] of Object.entries(porCampo)) {
    if (mensajes && mensajes.length > 0) errores[campo] = mensajes;
  }

  // Errores que no corresponden a un campo puntual (ej. reglas cruzadas).
  const generales = error.flatten().formErrors;

  return {
    ok: false,
    mensaje: generales[0] ?? "Revisá los datos ingresados.",
    errores,
  };
}

export function estadoDeError(mensaje: string): EstadoFormulario {
  return { ok: false, mensaje };
}

export function estadoDeExito(mensaje: string): EstadoFormulario {
  return { ok: true, mensaje };
}

/**
 * Envuelve el cuerpo de una Server Action para no repetir el try/catch.
 *
 * Traduce los errores de Zod y los de restricciones únicas de Prisma en
 * mensajes legibles, y deja pasar los `redirect()` de Next.js.
 */
export async function ejecutarAccion(
  cuerpo: () => Promise<EstadoFormulario>,
): Promise<EstadoFormulario> {
  try {
    return await cuerpo();
  } catch (error) {
    // `redirect()` y `notFound()` funcionan lanzando: hay que dejarlos subir.
    if (esControlDeFlujoDeNext(error)) throw error;

    if (error instanceof ZodError) {
      return estadoDesdeZod(error);
    }

    if (esErrorDeUnicidad(error)) {
      return estadoDeError(
        "Ya existe un registro con esos datos. Revisá los campos únicos.",
      );
    }

    console.error("[accion]", error);

    // Los errores de la base no se le muestran a nadie: el mensaje de Prisma
    // trae el nombre del servidor, de la base y de las columnas, y a veces la
    // consulta entera. Quedan en el log, que es donde sirven.
    if (esErrorDeLaBase(error)) {
      return estadoDeError(
        "No pudimos completar la operación. Intentá de nuevo en unos minutos.",
      );
    }

    return estadoDeError(
      error instanceof Error && error.message
        ? error.message
        : "Ocurrió un error inesperado. Intentá de nuevo.",
    );
  }
}

/**
 * ¿El error salió del cliente de Prisma?
 *
 * Se reconoce por el nombre de la clase y no con `instanceof` para no importar
 * el cliente acá: este archivo lo usan también los componentes de cliente, por
 * `ESTADO_INICIAL` y el tipo del estado.
 */
function esErrorDeLaBase(error: unknown): boolean {
  return error instanceof Error && error.name.startsWith("PrismaClient");
}

/** Detecta el código P2002 de Prisma (violación de restricción única). */
function esErrorDeUnicidad(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Los campos de texto de un `FormData`, por nombre.
 *
 * `FormData.get` devuelve `null` para un campo que no vino —pasa con todo
 * control `disabled`— y un `File` para los de archivo. Los esquemas de Zod
 * esperan texto o `undefined`: con un `null` un campo opcional falla con
 * «Expected string», que no le dice nada a nadie. Acá todo lo que no es texto
 * queda como `undefined`.
 */
export function camposDeTexto<Nombre extends string>(
  datos: FormData,
  nombres: readonly Nombre[],
): Record<Nombre, string | undefined> {
  const campos = {} as Record<Nombre, string | undefined>;

  for (const nombre of nombres) {
    const valor = datos.get(nombre);
    campos[nombre] = typeof valor === "string" ? valor : undefined;
  }

  return campos;
}
