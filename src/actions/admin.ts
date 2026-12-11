"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { cambiarPausaMunicipal, decidirSobreComercio } from "@/lib/admin-datos";
import {
  DECISIONES_DE_COMERCIO,
  MOTIVO_MAXIMO,
  MOTIVO_MINIMO,
  type DecisionDeComercio,
} from "@/lib/admin-reglas";
import { esRutaInternaSegura } from "@/lib/destinos";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import {
  camposDeTexto,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { requerirAdmin } from "@/lib/session";
import { texto, uuid } from "@/lib/validations/comunes";

/**
 * Las decisiones del panel municipal: el alta de los comercios y la pausa de
 * los cupones.
 *
 * Todas las acciones tienen la misma forma, y el orden es la seguridad:
 *
 *  1. **`requerirAdmin()`, antes que nada.** Lee la sesión y el rol **de la
 *     base**, no del token. El middleware ya protege `/admin`, pero una Server
 *     Action no es una página: se la puede llamar con un `POST` a cualquier
 *     ruta del sitio con la cabecera `Next-Action`, sin pasar por `/admin`.
 *     Lo único que la protege es lo que hace ella misma. Quien no es ADMIN es
 *     redirigido a su pantalla y la acción no llega a leer el formulario.
 *  2. El id, validado como UUID, y el motivo donde hace falta, con zod.
 *  3. La escritura, en `src/lib/admin-datos.ts`: condicional por estado y con
 *     su renglón de `RegistroDeAdmin` en la misma transacción.
 *
 * Cuando sale bien **terminan en una redirección** con una palabra clave en la
 * URL, igual que las del canje: la página siguiente se dibuja con lo que quedó
 * en la base. Cuando no, devuelven un estado para el formulario —así no se
 * pierde un motivo a medio escribir—, y ese estado nunca lleva un error crudo:
 * ver `accionDeAdmin`.
 */

const RUTA_COMERCIOS = "/admin/comercios";
const RUTA_CUPONES = "/admin/cupones";

const MENSAJE_ERROR =
  "No pudimos completar la operación. Probá de nuevo en un momento.";

const MENSAJE_CAMBIO =
  "Alguien más cambió esto mientras lo tenías abierto, así que no se aplicó nada. Recargá la página para ver cómo quedó.";

/**
 * Envuelve el cuerpo de una acción de administración.
 *
 * No usa `ejecutarAccion` (src/lib/form.ts) a propósito: aquélla devuelve el
 * `message` de los errores que no son de la base, y acá no se devuelve el
 * texto de ninguna excepción. Queda en el log; a la pantalla va un mensaje
 * fijo. Los `redirect()` suben, que es como funcionan.
 */
async function accionDeAdmin(
  cuerpo: () => Promise<EstadoFormulario>,
): Promise<EstadoFormulario> {
  try {
    return await cuerpo();
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    console.error("[admin]", error);
    return estadoDeError(MENSAJE_ERROR);
  }
}

const motivoSchema = z.object({
  motivo: texto(MOTIVO_MINIMO, MOTIVO_MAXIMO, "El motivo"),
});

// --------------------------------------------------------------------------
// Comercios
// --------------------------------------------------------------------------

/**
 * Las páginas que cambian cuando un comercio entra o sale del directorio.
 *
 * Hoy son todas dinámicas y esto no invalida nada; está para que el día que
 * alguna se guarde en caché —`/datos` es la candidata— no haya que acordarse
 * de venir a agregarlo.
 */
function revalidarComercio(slug: string): void {
  revalidatePath("/admin", "layout");
  revalidatePath("/negocios/panel", "layout");
  revalidatePath("/locales");
  revalidatePath(`/locales/${slug}`);
  revalidatePath("/beneficios");
  revalidatePath("/datos");
}

/** La palabra que cada decisión deja en la URL del detalle. */
const AVISO_DE_DECISION: Record<DecisionDeComercio, string> = {
  aprobar: "aprobado",
  rechazar: "rechazado",
  suspender: "suspendido",
  reabrir: "reabierto",
};

async function decidir(
  decision: DecisionDeComercio,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeAdmin(async () => {
    const admin = await requerirAdmin();

    const campos = camposDeTexto(datos, ["id", "motivo"]);

    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError("No encontramos ese comercio.");

    let motivo: string | null = null;
    if (DECISIONES_DE_COMERCIO[decision].pideMotivo) {
      const validacion = motivoSchema.safeParse({ motivo: campos.motivo });
      if (!validacion.success) return estadoDesdeZod(validacion.error);
      motivo = validacion.data.motivo;
    }

    const resultado = await decidirSobreComercio({
      comercioId: id.data,
      decision,
      motivo,
      adminId: admin.id,
      ahora: new Date(),
    });

    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrado":
          return estadoDeError("No encontramos ese comercio.");
        case "cambio":
          return estadoDeError(MENSAJE_CAMBIO);
        case "no-permitido":
          return estadoDeError(resultado.texto);
      }
    }

    revalidarComercio(resultado.comercio.slug);
    redirect(
      `${RUTA_COMERCIOS}/${resultado.comercio.id}?aviso=${AVISO_DE_DECISION[decision]}`,
    );
  });
}

/** PENDIENTE → APROBADO: el local entra al directorio. */
export async function aprobarComercio(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return decidir("aprobar", datos);
}

/** PENDIENTE → RECHAZADO, con el motivo que va a leer el comerciante. */
export async function rechazarComercio(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return decidir("rechazar", datos);
}

/** APROBADO → RECHAZADO, con motivo: el local y sus cupones dejan de verse. */
export async function suspenderComercio(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return decidir("suspender", datos);
}

/** RECHAZADO → PENDIENTE: se vuelve a revisar. */
export async function reabrirComercio(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return decidir("reabrir", datos);
}

// --------------------------------------------------------------------------
// Cupones
// --------------------------------------------------------------------------

/**
 * A dónde volver después de pausar: el listado de cupones **con los filtros y
 * la página que tenía**, más el aviso.
 *
 * `volver` viene en un campo oculto, o sea que lo escribe quien quiera: sólo
 * se acepta si es una ruta interna y es exactamente el listado de cupones. Con
 * cualquier otra cosa se vuelve al listado sin filtros.
 */
function destinoTrasPausa(volver: string | undefined, aviso: string): string {
  const consulta = new URLSearchParams();

  if (esRutaInternaSegura(volver)) {
    const url = new URL(volver, "http://interno.invalid");
    if (url.pathname === RUTA_CUPONES) {
      for (const [clave, valor] of url.searchParams) consulta.set(clave, valor);
    }
  }

  consulta.set("aviso", aviso);
  return `${RUTA_CUPONES}?${consulta}`;
}

async function cambiarPausa(
  pausar: boolean,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeAdmin(async () => {
    const admin = await requerirAdmin();

    const campos = camposDeTexto(datos, ["id", "motivo", "volver"]);

    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError("No encontramos ese cupón.");

    let motivo: string | null = null;
    if (pausar) {
      const validacion = motivoSchema.safeParse({ motivo: campos.motivo });
      if (!validacion.success) return estadoDesdeZod(validacion.error);
      motivo = validacion.data.motivo;
    }

    const resultado = await cambiarPausaMunicipal({
      cuponId: id.data,
      pausar,
      motivo,
      adminId: admin.id,
      ahora: new Date(),
    });

    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrado":
          return estadoDeError("No encontramos ese cupón.");
        case "cambio":
          return estadoDeError(MENSAJE_CAMBIO);
        case "no-permitido":
          return estadoDeError(resultado.texto);
      }
    }

    revalidatePath("/admin", "layout");
    revalidatePath("/negocios/panel", "layout");
    revalidatePath("/beneficios");
    revalidatePath(`/beneficios/${resultado.cupon.id}`);
    revalidatePath("/locales");
    revalidatePath(`/locales/${resultado.cupon.slugDelComercio}`);
    revalidatePath("/datos");

    redirect(destinoTrasPausa(campos.volver, pausar ? "pausado" : "reanudado"));
  });
}

/** Pausa municipal de un cupón, con el motivo que va a leer el comerciante. */
export async function pausarCuponDesdeAdmin(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return cambiarPausa(true, datos);
}

/** Levanta la pausa municipal: el cupón vuelve a estar publicado. */
export async function levantarPausaDesdeAdmin(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return cambiarPausa(false, datos);
}
