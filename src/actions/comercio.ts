"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { abrirSesion, instanteDeInvalidacion } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { destinoSegunRol } from "@/lib/destinos";
import {
  camposDeTexto,
  ejecutarAccion,
  estadoDeError,
  estadoDeExito,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { LADO_LOGO, LADO_PORTADA } from "@/lib/imagenes";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { contextoDeAccion, MENSAJE_SIN_PERMISO } from "@/lib/panel";
import { obtenerSesion } from "@/lib/session";
import { generarSlugUnico } from "@/lib/slug";
import {
  almacenamiento,
  ErrorDeArchivo,
  guardarImagenOpcional,
} from "@/lib/storage";
import {
  altaDeComercioSchema,
  CAMPOS_DE_FICHA,
  fichaDeComercioSchema,
  type FichaDeComercio,
} from "@/lib/validations/comercio";

/**
 * El alta de un local y la edición de su ficha.
 *
 * Toda acción de acá empieza igual: quién es (la sesión, contra la base) y
 * cuál es su comercio (por `usuarioId`, nunca por un id que venga en el
 * formulario). No hay acción que reciba «el comercio a editar»: el único
 * comercio que una cuenta puede tocar es el suyo.
 */

const RUTA_PANEL = "/negocios/panel";
const DIEZ_MINUTOS = 10 * 60 * 1000;

/**
 * Tope de pedidos de alta por cuenta.
 *
 * Cada envío puede traer dos imágenes de 5 MB que pasan por `sharp`: sin tope,
 * una cuenta sola alcanza para tener ocupado al servidor. Cinco en diez
 * minutos sobra para quien se equivocó en un campo y vuelve a enviar.
 */
const superaTopeDeAltas = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 5,
});

/** Lo mismo para la edición de la ficha, más holgado: se edita de a poco. */
const superaTopeDeEdiciones = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 30,
});

const MENSAJE_TOPE =
  "Hiciste muchos envíos seguidos. Esperá unos minutos y volvé a probar.";

// --------------------------------------------------------------------------
// Imágenes
// --------------------------------------------------------------------------

interface ImagenesDeFicha {
  logo: string | null;
  imagenPortada: string | null;
}

/**
 * Guarda el logo y la portada que vengan en el formulario.
 *
 * Van a `comercios/<id del comercio>/…`: el prefijo dice de quién es cada
 * archivo sin tener que preguntarle a la base.
 *
 * Devuelve las rutas guardadas (`null` donde no vino archivo) o, si alguna
 * imagen no sirve, el error ya puesto en su campo. Si la segunda falla se
 * borra la primera: de acá no sale nada a medio guardar.
 */
async function guardarImagenes(
  datos: FormData,
  comercioId: string,
): Promise<
  | { ok: true; imagenes: ImagenesDeFicha }
  | { ok: false; estado: EstadoFormulario }
> {
  let logo: string | null = null;

  try {
    logo = await guardarImagenOpcional(datos.get("logo"), "comercios", {
      ladoMaximo: LADO_LOGO,
      carpeta: comercioId,
    });
  } catch (error) {
    if (!(error instanceof ErrorDeArchivo)) throw error;
    return { ok: false, estado: errorDeImagen("logo", error) };
  }

  try {
    const imagenPortada = await guardarImagenOpcional(
      datos.get("imagenPortada"),
      "comercios",
      { ladoMaximo: LADO_PORTADA, carpeta: comercioId },
    );
    return { ok: true, imagenes: { logo, imagenPortada } };
  } catch (error) {
    await descartar({ logo, imagenPortada: null });
    if (!(error instanceof ErrorDeArchivo)) throw error;
    return { ok: false, estado: errorDeImagen("imagenPortada", error) };
  }
}

function errorDeImagen(campo: string, error: ErrorDeArchivo): EstadoFormulario {
  return {
    ok: false,
    mensaje: "Revisá las imágenes.",
    errores: { [campo]: [error.message] },
  };
}

/** Borra del disco lo que se guardó para una operación que no terminó. */
async function descartar(imagenes: ImagenesDeFicha): Promise<void> {
  for (const ruta of [imagenes.logo, imagenes.imagenPortada]) {
    if (ruta) await almacenamiento.eliminar(ruta);
  }
}

/** ¿Es el error de Prisma por una restricción única? */
function esChoqueDeUnicidad(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

// --------------------------------------------------------------------------
// Alta
// --------------------------------------------------------------------------

/**
 * Pide el alta de un local.
 *
 * En una sola transacción crea el comercio en PENDIENTE y, si la cuenta era
 * VECINO, la pasa a COMERCIANTE. El rol no publica nada —eso lo hace la
 * aprobación municipal, que mira `Comercio.estado`—: lo único que habilita es
 * entrar al panel a ver en qué quedó el pedido y preparar borradores.
 *
 * Después **reemite la sesión**. El rol viaja en el token y el middleware
 * decide con él sin consultar la base: con el token viejo, que dice VECINO, la
 * persona sería rebotada del panel al que se la acaba de mandar.
 */
export async function pedirAltaDeComercio(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const sesion = await obtenerSesion();
    if (!sesion) return estadoDeError(MENSAJE_SIN_PERMISO);

    // El personal municipal revisa altas, no las pide: un comercio a nombre de
    // quien después lo aprueba sería juez y parte.
    if (sesion.rol === "ADMIN") {
      return estadoDeError(
        "Las cuentas de administración no dan de alta comercios.",
      );
    }

    const validacion = altaDeComercioSchema.safeParse({
      ...camposDeTexto(datos, CAMPOS_DE_FICHA),
      aceptaCondiciones: datos.get("aceptaCondiciones"),
    });
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const { aceptaCondiciones: _aceptadas, ...ficha } = validacion.data;

    // Después de validar y antes del trabajo caro (imágenes y base): un error
    // de tipeo no gasta un intento.
    if (superaTopeDeAltas(sesion.id)) return estadoDeError(MENSAJE_TOPE);

    const yaTiene = await prisma.comercio.findUnique({
      where: { usuarioId: sesion.id },
      select: { id: true },
    });
    if (yaTiene) return entrarConComercio(sesion.id);

    // El id se genera acá para poder guardar las imágenes en su carpeta antes
    // de que el comercio exista.
    const comercioId = randomUUID();

    const guardado = await guardarImagenes(datos, comercioId);
    if (!guardado.ok) return guardado.estado;

    try {
      await crearComercio(
        sesion.id,
        comercioId,
        { ...ficha, ...guardado.imagenes },
        // Lo que nace de una cuenta de demostración nace marcado. Sale de la
        // sesión —que se leyó de la base—, no de nada que mande el formulario.
        sesion.esDemo,
      );
    } catch (error) {
      // La transacción no escribió nada: lo que quedó en el disco sobra.
      await descartar(guardado.imagenes);

      // Doble envío: mientras se procesaba este pedido, otro igual ya creó el
      // comercio de esta cuenta (`usuarioId` es único). No es un error para la
      // persona: su alta está hecha, y se la lleva al panel.
      if (esChoqueDeUnicidad(error)) {
        const ganador = await prisma.comercio.findUnique({
          where: { usuarioId: sesion.id },
          select: { id: true },
        });
        if (ganador) return entrarConComercio(sesion.id);

        return estadoDeError(
          "No pudimos registrar el local porque otro pedido se estaba guardando al mismo tiempo. Probá enviarlo de nuevo.",
        );
      }

      throw error;
    }

    revalidatePath(RUTA_PANEL, "layout");
    await abrirSesion(sesion.id, "COMERCIANTE");
    redirect(RUTA_PANEL);
  });
}

/**
 * La transacción del alta: el comercio y el cambio de rol, o ninguno de los
 * dos.
 *
 * `sesionesValidasDesde` se mueve junto con el rol, que es la regla de esa
 * columna: los tokens viejos de esta cuenta dicen VECINO y el middleware los
 * renueva conservando lo que dicen, así que en otro dispositivo la persona
 * quedaría sin poder entrar al panel indefinidamente. Invalidarlos la obliga a
 * ingresar de nuevo ahí, y sale con el rol correcto. El `updateMany` con
 * `rol: "VECINO"` no toca a quien ya era COMERCIANTE.
 */
async function crearComercio(
  usuarioId: string,
  comercioId: string,
  datos: FichaDeComercio & ImagenesDeFicha,
  /**
   * El alta la pide una cuenta de demostración: el comercio nace con
   * `esEjemplo`. Así se puede probar el circuito «pedir el alta → aprobarla»
   * sin que ese local pase por real: en el sitio lleva el cartel de ejemplo,
   * queda afuera de `/datos` cuando haya comercios de verdad, y es de los
   * que el administrador de demostración sí puede aprobar
   * (`puedeDecidirSobre`). Ninguna otra alta puede nacer marcada: el
   * formulario no tiene ese campo.
   */
  esDeDemostracion: boolean,
): Promise<void> {
  const slug = await generarSlugUnico(datos.nombre, async (candidato) =>
    Boolean(
      await prisma.comercio.findUnique({
        where: { slug: candidato },
        select: { id: true },
      }),
    ),
  );

  await prisma.$transaction([
    prisma.comercio.create({
      data: {
        ...datos,
        id: comercioId,
        slug,
        usuarioId,
        estado: "PENDIENTE",
        esEjemplo: esDeDemostracion,
      },
      select: { id: true },
    }),
    prisma.usuario.updateMany({
      where: { id: usuarioId, rol: "VECINO" },
      data: {
        rol: "COMERCIANTE",
        sesionesValidasDesde: instanteDeInvalidacion(),
      },
    }),
  ]);
}

/**
 * Lleva al panel a una cuenta que ya tiene comercio, dejándola con el rol y el
 * token que el panel pide.
 *
 * Cubre dos casos: el doble envío del alta, y una cuenta que quedó con
 * comercio pero como VECINO (las altas cargadas antes de que el alta diera el
 * rol). Nunca toca a un ADMIN.
 */
async function entrarConComercio(usuarioId: string): Promise<EstadoFormulario> {
  const cuenta = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { rol: true },
  });
  if (!cuenta) return estadoDeError(MENSAJE_SIN_PERMISO);
  if (cuenta.rol === "ADMIN") redirect(destinoSegunRol("ADMIN"));

  if (cuenta.rol === "VECINO") {
    await prisma.usuario.updateMany({
      where: { id: usuarioId, rol: "VECINO" },
      data: {
        rol: "COMERCIANTE",
        sesionesValidasDesde: instanteDeInvalidacion(),
      },
    });
  }

  await abrirSesion(usuarioId, "COMERCIANTE");
  redirect(RUTA_PANEL);
}

/**
 * «Entrar a mi panel», para quien ya tiene un comercio y sigue como VECINO.
 *
 * Es un formulario y no un enlace porque tiene que escribir la cookie de
 * sesión, y una página no puede.
 */
export async function entrarAlPanel(): Promise<void> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/ingresar");

  const comercio = await prisma.comercio.findUnique({
    where: { usuarioId: sesion.id },
    select: { id: true },
  });
  if (!comercio) redirect("/negocios/alta");

  await entrarConComercio(sesion.id);
}

// --------------------------------------------------------------------------
// Ficha
// --------------------------------------------------------------------------

/**
 * Guarda la ficha del local desde el panel.
 *
 * Lo que **no** cambia acá, a propósito:
 *
 *  · El `slug`. Sale del nombre con el que se pidió el alta y queda fijo: los
 *    enlaces que el comerciante ya compartió no se rompen por corregir una
 *    tilde.
 *  · El `estado`. La Municipalidad aprueba el alta, no cada edición: un local
 *    aprobado sigue aprobado y sus cambios se publican en el acto. Uno
 *    rechazado tampoco vuelve solo a revisión por guardar: para eso está
 *    «volver a enviar», que es una decisión aparte.
 */
export async function guardarFichaDelLocal(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const contexto = await contextoDeAccion();
    if (!contexto) return estadoDeError(MENSAJE_SIN_PERMISO);
    const { sesion, comercio } = contexto;

    const validacion = fichaDeComercioSchema.safeParse(
      camposDeTexto(datos, CAMPOS_DE_FICHA),
    );
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    if (superaTopeDeEdiciones(sesion.id)) return estadoDeError(MENSAJE_TOPE);

    const guardado = await guardarImagenes(datos, comercio.id);
    if (!guardado.ok) return guardado.estado;
    const nuevas = guardado.imagenes;

    // Un archivo nuevo le gana a la casilla de «quitar»: quien eligió una foto
    // y además dejó tildada la casilla quiere la foto.
    const quitarLogo = datos.get("quitarLogo") === "on" && !nuevas.logo;
    const quitarPortada =
      datos.get("quitarPortada") === "on" && !nuevas.imagenPortada;

    try {
      await prisma.comercio.update({
        where: { id: comercio.id },
        data: {
          ...validacion.data,
          ...(nuevas.logo ? { logo: nuevas.logo } : {}),
          ...(quitarLogo ? { logo: null } : {}),
          ...(nuevas.imagenPortada
            ? { imagenPortada: nuevas.imagenPortada }
            : {}),
          ...(quitarPortada ? { imagenPortada: null } : {}),
        },
        select: { id: true },
      });
    } catch (error) {
      await descartar(nuevas);
      throw error;
    }

    // Recién ahora, con la ficha ya guardada, se borran los archivos que
    // dejaron de usarse. Al revés —borrar y después guardar—, una falla de la
    // base dejaría al local apuntando a una imagen que ya no existe. Las rutas
    // viejas salen de la base, no del formulario.
    await descartar({
      logo: nuevas.logo || quitarLogo ? comercio.logo : null,
      imagenPortada:
        nuevas.imagenPortada || quitarPortada ? comercio.imagenPortada : null,
    });

    revalidarLoPublico(comercio.slug);
    return estadoDeExito(
      comercio.estado === "APROBADO"
        ? "Guardamos los cambios. Ya se ven en la página de tu local."
        : "Guardamos los cambios.",
    );
  });
}

/**
 * Vuelve a enviar a revisión un alta rechazada.
 *
 * Pasa a PENDIENTE y limpia lo que dejó la revisión anterior (motivo, fecha y
 * revisor): la que viene es una revisión nueva. El `where` con
 * `estado: "RECHAZADO"` hace que apretar dos veces, o hacerlo sobre un
 * comercio que entretanto fue aprobado, no cambie nada.
 */
export async function reenviarAlta(
  _estado: EstadoFormulario,
  _datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const contexto = await contextoDeAccion();
    if (!contexto) return estadoDeError(MENSAJE_SIN_PERMISO);

    const { count } = await prisma.comercio.updateMany({
      where: { id: contexto.comercio.id, estado: "RECHAZADO" },
      data: {
        estado: "PENDIENTE",
        motivoRechazo: null,
        revisadoEn: null,
        revisadoPorId: null,
      },
    });

    revalidatePath(RUTA_PANEL, "layout");

    return count === 1
      ? estadoDeExito("Listo: tu local volvió a revisión.")
      : estadoDeError(
          "Tu local ya no figura como rechazado. Recargá la página para ver cómo quedó.",
        );
  });
}

/**
 * Las páginas donde aparece la ficha de un local.
 *
 * Hoy son todas dinámicas y esto no invalida nada; está para que el día que
 * alguna se guarde en caché no haya que acordarse de venir a agregarlo.
 */
function revalidarLoPublico(slug: string): void {
  revalidatePath(RUTA_PANEL, "layout");
  revalidatePath("/locales");
  revalidatePath(`/locales/${slug}`);
  revalidatePath("/beneficios");
}
