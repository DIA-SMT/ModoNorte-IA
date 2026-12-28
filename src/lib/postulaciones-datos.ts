import { randomUUID } from "node:crypto";

import type { EstadoDePostulacion, Planta, Prisma } from "@prisma/client";

import {
  esCuentaFicticia,
  puedeGestionarCuentas,
  type QuienMira,
} from "@/lib/admin-reglas";
import { cuentaPorDocumento } from "@/lib/cidituc-vecino";
import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import { paginar } from "@/lib/paginacion";
import { generarSlugUnico } from "@/lib/slug";
import type { DatosDePostulacion } from "@/lib/validations/postulacion";

/**
 * Las postulaciones, contra la base.
 *
 * Las mismas dos reglas de `src/lib/admin-datos.ts`: lo que autoriza una
 * escritura va en su `where`, y el renglón de `RegistroDeAdmin` va en la misma
 * transacción.
 *
 * El administrador de demostración ve sólo las ficticias y no decide sobre
 * ninguna: aceptar crea una cuenta de verdad, que sobreviviría a la
 * demostración (`puedeGestionarCuentas`).
 *
 * Sólo servidor.
 */

export const POSTULACIONES_POR_PAGINA = 20;

function visiblesPara(quienMira: QuienMira): Prisma.PostulacionWhereInput {
  return quienMira.esDemo
    ? { email: { endsWith: ".invalid", mode: "insensitive" } }
    : {};
}

export async function crearPostulacion(
  datos: DatosDePostulacion,
): Promise<void> {
  await prisma.postulacion.create({
    data: { ...datos, id: randomUUID() },
    select: { id: true },
  });
}

export function contarPostulacionesPendientes(
  quienMira: QuienMira,
): Promise<number> {
  return prisma.postulacion.count({
    where: { AND: [{ estado: "PENDIENTE" }, visiblesPara(quienMira)] },
  });
}

/** Las de un estado. Las pendientes, por orden de llegada; el resto, lo último primero. */
export async function listarPostulaciones({
  estado,
  pagina,
  quienMira,
}: {
  estado: EstadoDePostulacion;
  pagina: number;
  quienMira: QuienMira;
}) {
  const visibles = visiblesPara(quienMira);
  const donde: Prisma.PostulacionWhereInput = { AND: [{ estado }, visibles] };

  const grupos = await prisma.postulacion.groupBy({
    by: ["estado"],
    where: visibles,
    _count: { _all: true },
  });
  const porEstado: Record<EstadoDePostulacion, number> = {
    PENDIENTE: 0,
    ACEPTADA: 0,
    RECHAZADA: 0,
  };
  for (const grupo of grupos) porEstado[grupo.estado] = grupo._count._all;

  const paginado = paginar(porEstado[estado], pagina, POSTULACIONES_POR_PAGINA);
  const postulaciones = await prisma.postulacion.findMany({
    where: donde,
    select: {
      id: true,
      nombre: true,
      rubro: true,
      responsable: true,
      planta: true,
      numeroLocal: true,
      creadoEn: true,
      // Con la postulación aceptada, el lugar que vale es el del local.
      comercio: { select: { planta: true, numeroLocal: true } },
    },
    orderBy: [
      { creadoEn: estado === "PENDIENTE" ? "asc" : "desc" },
      { id: "asc" },
    ],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  return {
    postulaciones,
    porEstado,
    pagina: paginado.pagina,
    paginas: paginado.paginas,
  };
}

/**
 * Una postulación, con las otras que mandó la misma persona. `null` si no
 * existe o si quien mira no la puede ver: para la pantalla es lo mismo.
 */
export async function obtenerPostulacion(id: string, quienMira: QuienMira) {
  if (!esUuid(id)) return null;

  const postulacion = await prisma.postulacion.findFirst({
    where: { AND: [{ id: id.toLowerCase() }, visiblesPara(quienMira)] },
    include: {
      revisadoPor: { select: { nombre: true } },
      comercio: { select: { id: true, nombre: true } },
    },
  });
  if (!postulacion) return null;

  const otras = await prisma.postulacion.findMany({
    where: {
      AND: [
        { id: { not: postulacion.id } },
        {
          OR: [
            { email: postulacion.email },
            { documento: postulacion.documento },
          ],
        },
        visiblesPara(quienMira),
      ],
    },
    select: { id: true, nombre: true, estado: true, creadoEn: true },
    orderBy: { creadoEn: "desc" },
    take: 5,
  });

  return { ...postulacion, otras };
}

interface QuienDecide {
  adminId: string;
  adminEsDemo: boolean;
}

export type ResultadoDeAceptar =
  | { ok: true; cuenta: { nombre: string; email: string }; slug: string }
  | {
      ok: false;
      motivo:
        | "no-encontrada"
        | "cambio"
        | "no-permitido"
        | "correo-en-uso"
        | "documento-en-uso";
    };

/** Corta la transacción cuando otra persona ya decidió. */
class YaDecidida extends Error {}

/** ¿Es un choque de unicidad (P2002), y sobre qué columna? */
function columnaRepetida(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const { code, meta } = error as { code?: unknown; meta?: { target?: unknown } };
  return code === "P2002" ? String(meta?.target ?? "") : null;
}

/**
 * Acepta una postulación: crea la cuenta y el local, ya aprobado, y lo anota.
 * Todo junto o nada.
 *
 * Es una sola revisión y no dos: quien acepta tiene a la vista lo mismo que
 * miraría en el alta, y pone el lugar.
 *
 * Una rechazada también se puede aceptar: es como se corrige un rechazo hecho
 * por error o que la persona resolvió. Lo que impide aceptar dos veces es el
 * `where` del primer `UPDATE`.
 *
 * Recibe el **hash** de la clave temporal, como `crearCuentaInvitada`.
 */
export async function aceptarPostulacion({
  id,
  lugar,
  passwordHash,
  quien,
  ahora,
}: {
  id: string;
  lugar: { planta: Planta; numeroLocal: string };
  passwordHash: string;
  quien: QuienDecide;
  ahora: Date;
}): Promise<ResultadoDeAceptar> {
  if (!puedeGestionarCuentas({ esDemo: quien.adminEsDemo }).ok) {
    return { ok: false, motivo: "no-permitido" };
  }

  const postulacion = await prisma.postulacion.findUnique({ where: { id } });
  if (!postulacion) return { ok: false, motivo: "no-encontrada" };
  if (postulacion.estado === "ACEPTADA") return { ok: false, motivo: "cambio" };

  const { email, documento, responsable, nombre } = postulacion;

  const mismoCorreo = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true },
  });
  if (mismoCorreo) return { ok: false, motivo: "correo-en-uso" };
  if (await cuentaPorDocumento(documento)) {
    return { ok: false, motivo: "documento-en-uso" };
  }

  const usuarioId = randomUUID();
  const comercioId = randomUUID();
  const slug = await generarSlugUnico(nombre, async (candidato) =>
    Boolean(
      await prisma.comercio.findUnique({
        where: { slug: candidato },
        select: { id: true },
      }),
    ),
  );

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.postulacion.updateMany({
        where: { id, estado: { not: "ACEPTADA" } },
        data: {
          estado: "ACEPTADA",
          motivo: null,
          revisadoEn: ahora,
          revisadoPorId: quien.adminId,
        },
      });
      if (count === 0) throw new YaDecidida();

      await tx.usuario.create({
        data: {
          id: usuarioId,
          email,
          nombre: responsable,
          rol: "COMERCIANTE",
          passwordHash,
          claveTemporal: true,
          documento,
          creadoPorId: quien.adminId,
          creadoEn: ahora,
        },
        select: { id: true },
      });
      await tx.comercio.create({
        data: {
          id: comercioId,
          usuarioId,
          slug,
          nombre,
          rubro: postulacion.rubro,
          descripcion: postulacion.descripcion,
          ...lugar,
          whatsapp: postulacion.whatsapp,
          instagram: postulacion.instagram,
          responsable,
          estado: "APROBADO",
          revisadoEn: ahora,
          revisadoPorId: quien.adminId,
          // Un correo que no puede existir es de una prueba: el local sale con
          // el cartel de ejemplo.
          esEjemplo: esCuentaFicticia(email),
        },
        select: { id: true },
      });
      await tx.postulacion.update({
        where: { id },
        data: { comercioId },
        select: { id: true },
      });
      await tx.registroDeAdmin.create({
        data: {
          id: randomUUID(),
          adminId: quien.adminId,
          accion: "ACEPTAR_POSTULACION",
          postulacionId: id,
          usuarioId,
          comercioId,
          creadoEn: ahora,
        },
        select: { id: true },
      });
    });
  } catch (error) {
    if (error instanceof YaDecidida) return { ok: false, motivo: "cambio" };
    const columna = columnaRepetida(error);
    if (columna === null) throw error;
    // El slug también es único: si chocó ése, con volver a intentar alcanza.
    return {
      ok: false,
      motivo: columna.includes("email") ? "correo-en-uso" : "cambio",
    };
  }

  return { ok: true, cuenta: { nombre: responsable, email }, slug };
}

export type ResultadoDeRechazar =
  | { ok: true }
  | { ok: false; motivo: "cambio" | "no-permitido" };

/** Rechaza una postulación pendiente, con su motivo. */
export async function rechazarPostulacion({
  id,
  motivo,
  quien,
  ahora,
}: {
  id: string;
  motivo: string;
  quien: QuienDecide;
  ahora: Date;
}): Promise<ResultadoDeRechazar> {
  if (!puedeGestionarCuentas({ esDemo: quien.adminEsDemo }).ok) {
    return { ok: false, motivo: "no-permitido" };
  }

  const aplicada = await prisma.$transaction(async (tx) => {
    const { count } = await tx.postulacion.updateMany({
      where: { id, estado: "PENDIENTE" },
      data: {
        estado: "RECHAZADA",
        motivo,
        revisadoEn: ahora,
        revisadoPorId: quien.adminId,
      },
    });
    if (count === 0) return false;

    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId: quien.adminId,
        accion: "RECHAZAR_POSTULACION",
        postulacionId: id,
        motivo,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return true;
  });

  return aplicada ? { ok: true } : { ok: false, motivo: "cambio" };
}
