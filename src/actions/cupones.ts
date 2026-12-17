"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  camposBloqueados,
  puedeBorrarse,
  puedeEditarse,
  transicionDeComerciante,
  validarCupo,
} from "@/lib/cupones-reglas";
import { prisma } from "@/lib/db";
import {
  camposDeTexto,
  ejecutarAccion,
  estadoDeError,
  estadoDeExito,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import {
  contextoDeAccion,
  filtroDeCodigosVigentes,
  MAXIMO_DE_CUPONES_EN_LISTA,
  MENSAJE_SIN_PERMISO,
} from "@/lib/panel";
import { uuid } from "@/lib/validations/comunes";
import { CAMPOS_DE_CUPON, cuponSchema } from "@/lib/validations/cupon";

/**
 * Los cupones de un local, desde su panel.
 *
 * Todas las acciones siguen el mismo orden, y el orden es la seguridad:
 *
 *  1. Quién es y cuál es su comercio (`contextoDeAccion`: sesión contra la
 *     base, rol COMERCIANTE, comercio por `usuarioId`).
 *  2. El id que vino en el formulario, validado como UUID.
 *  3. El cupón, buscado **con ese id y con el `comercioId` del paso 1**. Un
 *     cupón de otro local no «da prohibido»: no aparece, igual que uno que no
 *     existe.
 *  4. La regla de `src/lib/cupones-reglas.ts` que corresponda.
 *  5. La escritura, otra vez con el `comercioId` en el `where` y con el estado
 *     que se leyó: si entre la lectura y la escritura el cupón cambió —un
 *     canje en el mostrador, una pausa municipal, otra pestaña—, no se pisa.
 *
 * Los cupones se publican sin revisión previa: la Municipalidad aprueba el
 * alta del local y después puede pausar (fase E), pero no modera cada uno.
 */

const RUTA_CUPONES = "/negocios/panel/cupones";

const MENSAJE_NO_ENCONTRADO =
  "No encontramos ese cupón. Puede que lo hayas borrado desde otra pestaña.";

const MENSAJE_CAMBIO =
  "El cupón cambió mientras lo tenías abierto. Recargá la página y volvé a intentarlo.";

/**
 * Tope de cupones nuevos por cuenta: veinte cada diez minutos. Nadie arma más
 * que eso a mano, y sin tope un formulario repetido llena la tabla.
 */
const superaTopeDeCupones = crearLimiteDeRitmo({
  ventanaMs: 10 * 60 * 1000,
  maximo: 20,
});

/** Las páginas donde aparece un cupón. Ver la nota en `revalidarLoPublico`
 *  de src/actions/comercio.ts: hoy son dinámicas. */
function revalidar(slug: string, cuponId?: string): void {
  revalidatePath("/negocios/panel", "layout");
  revalidatePath("/beneficios");
  revalidatePath("/locales");
  revalidatePath(`/locales/${slug}`);
  if (cuponId) revalidatePath(`/beneficios/${cuponId}`);
}

// --------------------------------------------------------------------------
// Crear y editar
// --------------------------------------------------------------------------

/**
 * Crea un cupón, siempre como BORRADOR.
 *
 * Publicar es un paso aparte y a la vista (`cambiarEstadoDelCupon`): así lo
 * que se guarda desde este formulario nunca sale al público por accidente, y
 * un local con el alta pendiente puede ir preparando los suyos.
 */
export async function crearCupon(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const contexto = await contextoDeAccion();
    if (!contexto) return estadoDeError(MENSAJE_SIN_PERMISO);
    const { sesion, comercio } = contexto;

    const validacion = cuponSchema.safeParse(
      camposDeTexto(datos, CAMPOS_DE_CUPON),
    );
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    if (superaTopeDeCupones(sesion.id)) {
      return estadoDeError(
        "Creaste muchos cupones seguidos. Esperá unos minutos y volvé a probar.",
      );
    }

    const cantidad = await prisma.cupon.count({
      where: { comercioId: comercio.id },
    });
    if (cantidad >= MAXIMO_DE_CUPONES_EN_LISTA) {
      return estadoDeError(
        `Tu local ya tiene ${MAXIMO_DE_CUPONES_EN_LISTA} cupones cargados. Borrá los borradores que no uses antes de crear otro.`,
      );
    }

    const id = randomUUID();
    await prisma.cupon.create({
      data: {
        ...validacion.data,
        id,
        comercioId: comercio.id,
        estado: "BORRADOR",
      },
      select: { id: true },
    });

    revalidar(comercio.slug);
    redirect(`${RUTA_CUPONES}/${id}?aviso=creado`);
  });
}

/**
 * Guarda los cambios de un cupón.
 *
 * No cambia el estado: un cupón publicado que se edita sigue publicado, y sus
 * cambios se ven en el acto.
 */
export async function guardarCupon(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const contexto = await contextoDeAccion();
    if (!contexto) return estadoDeError(MENSAJE_SIN_PERMISO);
    const { comercio } = contexto;

    const id = uuid.safeParse(datos.get("id"));
    if (!id.success) return estadoDeError(MENSAJE_NO_ENCONTRADO);

    const ahora = new Date();
    const vigentes = filtroDeCodigosVigentes(ahora);

    const cupon = await prisma.cupon.findFirst({
      where: { id: id.data, comercioId: comercio.id },
      select: {
        id: true,
        titulo: true,
        detalle: true,
        sello: true,
        tucusPorCanje: true,
        estado: true,
        pausadoPorAdmin: true,
        canjesRealizados: true,
        _count: { select: { canjes: { where: vigentes } } },
      },
    });
    if (!cupon) return estadoDeError(MENSAJE_NO_ENCONTRADO);

    const editable = puedeEditarse(cupon);
    if (!editable.ok) return estadoDeError(editable.motivo);

    // Los campos fijos no se leen del formulario: se toman de la base. No
    // alcanza con deshabilitarlos en pantalla, porque el formulario lo puede
    // armar cualquiera. Quedan fijos con un canje hecho y también con un
    // código pedido que todavía se puede usar.
    const fijos = camposBloqueados({
      canjesRealizados: cupon.canjesRealizados,
      codigosVigentes: cupon._count.canjes,
    });
    const campos = camposDeTexto(datos, CAMPOS_DE_CUPON);
    for (const fijo of fijos) {
      campos[fijo] =
        fijo === "tucusPorCanje"
          ? (cupon.tucusPorCanje?.toString() ?? "")
          : cupon[fijo];
    }

    const validacion = cuponSchema.safeParse(campos);
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const cupo = validarCupo(validacion.data.cupoTotal, cupon.canjesRealizados);
    if (!cupo.ok) {
      return {
        ok: false,
        mensaje: "Revisá los datos ingresados.",
        errores: { cupoTotal: [cupo.motivo] },
      };
    }

    // `canjesRealizados` en el `where`: las dos reglas de arriba —campos fijos
    // y cupo— se decidieron con ese número. Si mientras tanto se confirmó un
    // canje, la decisión ya no vale y no se escribe.
    //
    // Lo mismo con los códigos: si se decidió que nada quedaba fijo, la
    // escritura exige que siga sin haber ninguno vigente. Un vecino que pide
    // el cupón entre la lectura y este `UPDATE` hace que no se escriba, en
    // vez de encontrarse con otro título en el mostrador.
    const { count } = await prisma.cupon.updateMany({
      where: {
        id: cupon.id,
        comercioId: comercio.id,
        estado: cupon.estado,
        pausadoPorAdmin: false,
        canjesRealizados: cupon.canjesRealizados,
        ...(fijos.length === 0 ? { canjes: { none: vigentes } } : {}),
      },
      data: validacion.data,
    });
    if (count !== 1) return estadoDeError(MENSAJE_CAMBIO);

    revalidar(comercio.slug, cupon.id);
    return estadoDeExito(
      cupon.estado === "PUBLICADO"
        ? "Guardamos los cambios. Ya se ven en la página pública."
        : "Guardamos los cambios.",
    );
  });
}

// --------------------------------------------------------------------------
// Estado
// --------------------------------------------------------------------------

const cambioDeEstadoSchema = z.object({
  id: uuid,
  // BORRADOR no está: nada vuelve a borrador.
  destino: z.enum(["PUBLICADO", "PAUSADO", "FINALIZADO"]),
});

const MENSAJES_DE_CAMBIO = {
  PUBLICADO: "El cupón está publicado.",
  PAUSADO: "El cupón quedó en pausa: ya no se ve en la lista de beneficios.",
  FINALIZADO: "El cupón quedó finalizado.",
} as const;

/** Publica, pausa, reanuda o finaliza un cupón. */
export async function cambiarEstadoDelCupon(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const contexto = await contextoDeAccion();
    if (!contexto) return estadoDeError(MENSAJE_SIN_PERMISO);
    const { comercio } = contexto;

    const pedido = cambioDeEstadoSchema.safeParse({
      id: datos.get("id"),
      destino: datos.get("destino"),
    });
    if (!pedido.success) return estadoDeError(MENSAJE_NO_ENCONTRADO);

    const cupon = await prisma.cupon.findFirst({
      where: { id: pedido.data.id, comercioId: comercio.id },
      select: { id: true, estado: true, pausadoPorAdmin: true },
    });
    if (!cupon) return estadoDeError(MENSAJE_NO_ENCONTRADO);

    // El estado del comercio sale de la base en este pedido, no del token ni
    // de la pantalla: es lo que impide publicar sin estar aprobado.
    const veredicto = transicionDeComerciante(
      cupon,
      pedido.data.destino,
      comercio.estado,
    );
    if (!veredicto.ok) return estadoDeError(veredicto.motivo);

    const { count } = await prisma.cupon.updateMany({
      where: {
        id: cupon.id,
        comercioId: comercio.id,
        estado: cupon.estado,
        pausadoPorAdmin: cupon.pausadoPorAdmin,
      },
      data: { estado: pedido.data.destino },
    });
    if (count !== 1) return estadoDeError(MENSAJE_CAMBIO);

    revalidar(comercio.slug, cupon.id);
    return estadoDeExito(MENSAJES_DE_CAMBIO[pedido.data.destino]);
  });
}

// --------------------------------------------------------------------------
// Borrar
// --------------------------------------------------------------------------

/**
 * Borra un cupón que no dejó rastro. Con canjes o códigos pedidos, no: se
 * finaliza (ver `puedeBorrarse`).
 *
 * El `deleteMany` repite la condición —`canjesRealizados: 0`— y, si aun así
 * apareciera un código entre la lectura y el borrado, la base lo frena: la
 * relación de `canjes` con su cupón es `Restrict`.
 */
export async function borrarCupon(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const contexto = await contextoDeAccion();
    if (!contexto) return estadoDeError(MENSAJE_SIN_PERMISO);
    const { comercio } = contexto;

    const id = uuid.safeParse(datos.get("id"));
    if (!id.success) return estadoDeError(MENSAJE_NO_ENCONTRADO);

    const cupon = await prisma.cupon.findFirst({
      where: { id: id.data, comercioId: comercio.id },
      select: {
        id: true,
        canjesRealizados: true,
        _count: { select: { canjes: true } },
      },
    });
    if (!cupon) return estadoDeError(MENSAJE_NO_ENCONTRADO);

    const veredicto = puedeBorrarse({
      canjesRealizados: cupon.canjesRealizados,
      codigosEmitidos: cupon._count.canjes,
    });
    if (!veredicto.ok) return estadoDeError(veredicto.motivo);

    const { count } = await prisma.cupon.deleteMany({
      where: { id: cupon.id, comercioId: comercio.id, canjesRealizados: 0 },
    });
    if (count !== 1) return estadoDeError(MENSAJE_CAMBIO);

    revalidar(comercio.slug, cupon.id);
    redirect(`${RUTA_CUPONES}?aviso=borrado`);
  });
}
