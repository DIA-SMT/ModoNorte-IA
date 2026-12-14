"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  cambiarPausaMunicipal,
  crearCuentaInvitada,
  decidirSobreComercio,
  restablecerClaveDeCuenta,
} from "@/lib/admin-datos";
import {
  DECISIONES_DE_COMERCIO,
  MOTIVO_MAXIMO,
  MOTIVO_MINIMO,
  puedeGestionarCuentas,
  type DecisionDeComercio,
} from "@/lib/admin-reglas";
import { hashearPassword } from "@/lib/auth/password";
import { generarClaveTemporal } from "@/lib/clave-temporal";
import type { EstadoDeClaveGenerada } from "@/lib/claves";
import { esRutaInternaSegura } from "@/lib/destinos";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import {
  camposDeTexto,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { requerirAdmin } from "@/lib/session";
import { texto, uuid } from "@/lib/validations/comunes";
import {
  CAMPOS_DE_CUENTA_NUEVA,
  cuentaNuevaSchema,
} from "@/lib/validations/cuenta";

/**
 * Las decisiones del panel municipal: el alta de los comercios, la pausa de
 * los cupones y las cuentas de comerciante por invitación.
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
 *     su renglón de `RegistroDeAdmin` en la misma transacción. Ahí mismo se
 *     mira, contra la base, que el administrador de demostración sólo toque
 *     locales de ejemplo (`puedeDecidirSobre`).
 *
 * Cuando sale bien **terminan en una redirección** con una palabra clave en la
 * URL, igual que las del canje: la página siguiente se dibuja con lo que quedó
 * en la base. Cuando no, devuelven un estado para el formulario —así no se
 * pierde un motivo a medio escribir—, y ese estado nunca lleva un error crudo:
 * ver `accionDeAdmin`.
 *
 * Las dos de cuentas (al final) son la excepción a lo de la redirección, y
 * tienen que serlo: devuelven una clave que se muestra una sola vez, y una
 * clave no puede viajar en una URL.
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
async function accionDeAdmin<Estado extends EstadoFormulario>(
  cuerpo: () => Promise<Estado>,
): Promise<Estado | EstadoFormulario> {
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
      // El administrador de demostración sólo decide sobre locales de
      // ejemplo. Lo verifica la escritura contra la base: de acá sólo sale
      // quién es el que pide.
      adminEsDemo: admin.esDemo,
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
      // Ídem: sólo cupones de locales de ejemplo.
      adminEsDemo: admin.esDemo,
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

// --------------------------------------------------------------------------
// Cuentas por invitación
// --------------------------------------------------------------------------

const RUTA_CUENTAS = "/admin/cuentas";

/**
 * Tope de claves generadas por administrador: 20 cada diez minutos, entre
 * altas y restablecimientos.
 *
 * Sobra para cargar los locales de un pasillo de una sentada. Lo que frena es
 * una sesión de administración en manos equivocadas —o un script con su
 * cookie— fabricando cuentas o dejando a todos los comerciantes afuera de una
 * pasada: cada restablecimiento le cierra las sesiones a alguien.
 */
const superaTopeDeClaves = crearLimiteDeRitmo({
  ventanaMs: 10 * 60 * 1000,
  maximo: 20,
});

const MENSAJE_TOPE_DE_CLAVES =
  "Generaste muchas claves seguidas. Esperá unos minutos y volvé a probar.";

/**
 * Crea la cuenta de un comerciante, con una clave temporal que genera el
 * sistema.
 *
 * **La clave vuelve en el estado de la acción y en ningún otro lado.** No va
 * en una redirección —quedaría en la URL, en el historial y en los logs de
 * nginx—, no se escribe en la consola ni en `RegistroDeAdmin`, y a la base
 * llega sólo su hash. La pantalla la muestra con lo que trae esta respuesta;
 * recargar la página ya no la tiene, y no hay forma de volver a pedirla: si se
 * perdió, se restablece y sale otra.
 *
 * El orden importa: el tope se mira después de validar (un error de tipeo no
 * gasta) y antes de bcrypt y de la base.
 */
export async function crearCuentaDeComerciante(
  _estado: EstadoDeClaveGenerada,
  datos: FormData,
): Promise<EstadoDeClaveGenerada> {
  return accionDeAdmin<EstadoDeClaveGenerada>(async () => {
    const admin = await requerirAdmin();

    // Antes de leer el formulario: el administrador de demostración no crea
    // cuentas. Una cuenta creada acá sobreviviría a la demostración.
    const permiso = puedeGestionarCuentas(admin);
    if (!permiso.ok) return estadoDeError(permiso.motivo);

    const validacion = cuentaNuevaSchema.safeParse(
      camposDeTexto(datos, CAMPOS_DE_CUENTA_NUEVA),
    );
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    if (superaTopeDeClaves(admin.id)) {
      return estadoDeError(MENSAJE_TOPE_DE_CLAVES);
    }

    const clave = generarClaveTemporal();

    const resultado = await crearCuentaInvitada({
      ...validacion.data,
      passwordHash: await hashearPassword(clave),
      adminId: admin.id,
      ahora: new Date(),
    });

    if (!resultado.ok) {
      // Se dice que el correo (o el documento) ya está en uso y nada más: ni
      // de quién es esa cuenta, ni qué rol tiene, ni si entra por CiDiTuc.
      return resultado.motivo === "correo-en-uso"
        ? {
            ok: false,
            mensaje: "No se creó ninguna cuenta.",
            errores: { email: ["Ya hay una cuenta con ese correo."] },
          }
        : {
            ok: false,
            mensaje: "No se creó ninguna cuenta.",
            errores: {
              documento: ["Ya hay una cuenta con ese documento."],
            },
          };
    }

    revalidatePath("/admin", "layout");

    return {
      ok: true,
      mensaje: "Cuenta creada.",
      generada: {
        clave,
        nombre: resultado.cuenta.nombre,
        email: resultado.cuenta.email,
      },
    };
  });
}

/**
 * Le genera a una cuenta invitada una clave temporal nueva y le cierra las
 * sesiones. Es la «recuperación de contraseña» de los comerciantes: no hay
 * una automática, se le pide a la Dirección.
 *
 * Sólo sobre las cuentas que lista `/admin/cuentas`: ni las de administración
 * (`npm run db:clave`) ni las que no tienen contraseña (CiDiTuc). Lo decide
 * `restablecerClaveDeCuenta` en el `WHERE`, no la pantalla.
 *
 * La clave vuelve igual que al crear: en el estado, una sola vez.
 */
export async function restablecerClaveDeCuentaInvitada(
  _estado: EstadoDeClaveGenerada,
  datos: FormData,
): Promise<EstadoDeClaveGenerada> {
  return accionDeAdmin<EstadoDeClaveGenerada>(async () => {
    const admin = await requerirAdmin();

    // Ni restablece claves: sería cerrarle la sesión a un comerciante real y
    // quedarse con su clave nueva.
    const permiso = puedeGestionarCuentas(admin);
    if (!permiso.ok) return estadoDeError(permiso.motivo);

    const id = uuid.safeParse(camposDeTexto(datos, ["id"]).id);
    if (!id.success) return estadoDeError("No encontramos esa cuenta.");

    if (superaTopeDeClaves(admin.id)) {
      return estadoDeError(MENSAJE_TOPE_DE_CLAVES);
    }

    const clave = generarClaveTemporal();

    const resultado = await restablecerClaveDeCuenta({
      usuarioId: id.data,
      passwordHash: await hashearPassword(clave),
      adminId: admin.id,
      ahora: new Date(),
    });

    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrada":
          return estadoDeError("No encontramos esa cuenta.");
        case "es-admin":
          return estadoDeError(
            "La clave de una cuenta de administración no se restablece desde acá.",
          );
        case "sin-clave":
          return estadoDeError(
            "Esa cuenta no entra con contraseña, así que no hay clave que restablecer.",
          );
      }
    }

    revalidatePath(RUTA_CUENTAS);
    revalidatePath("/admin/actividad");

    return {
      ok: true,
      mensaje: "Clave restablecida.",
      generada: {
        clave,
        nombre: resultado.cuenta.nombre,
        email: resultado.cuenta.email,
      },
    };
  });
}
