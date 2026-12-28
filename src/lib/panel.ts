import { cache } from "react";
import type { Comercio, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import {
  obtenerComercioActual,
  obtenerSesion,
  requerirComerciante,
  type SesionApp,
} from "@/lib/session";

/**
 * Lo que lee y verifica el panel del comerciante (`/negocios/panel`).
 *
 * La regla de todo este archivo es una sola: **cada consulta lleva el
 * `comercioId` de quien está mirando**. Nunca se busca un cupón sólo por su
 * id: un id es un dato de la URL o de un campo oculto, o sea que lo escribe
 * quien quiera, y sin ese filtro un comerciante abriría el cupón de otro con
 * adivinarlo. El comercio no sale de ningún parámetro: sale de la sesión.
 *
 * Sólo servidor: importa el cliente de la base.
 */

// --------------------------------------------------------------------------
// Quién está mirando
// --------------------------------------------------------------------------

/**
 * La sesión y el comercio de quien abre una página del panel.
 *
 * Exige rol COMERCIANTE y que la cuenta tenga un comercio; quien no cumple va
 * a donde le corresponde (su pantalla o el alta). No exige que el comercio
 * esté aprobado: con el alta pendiente o rechazada se entra igual, a ver en
 * qué quedó y a preparar borradores.
 *
 * Con `cache` porque lo piden el layout y la página en el mismo render: así
 * son dos consultas y no cuatro.
 */
export const contextoDelPanel = cache(
  async (): Promise<{ sesion: SesionApp; comercio: Comercio }> => {
    await requerirComerciante();
    return obtenerComercioActual();
  },
);

/**
 * Lo mismo, para una Server Action: devuelve `null` en vez de redirigir.
 *
 * Una acción puede llegar con la sesión vencida, con un rol que cambió o sin
 * comercio —alcanza con dejar el formulario abierto en otra pestaña—, y ahí lo
 * que corresponde es un mensaje en el formulario, no una redirección que se
 * lleva puesto lo que la persona había escrito.
 */
export async function contextoDeAccion(): Promise<{
  sesion: SesionApp;
  comercio: Comercio;
} | null> {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "COMERCIANTE") return null;

  const comercio = await prisma.comercio.findUnique({
    where: { usuarioId: sesion.id },
  });
  if (!comercio) return null;

  return { sesion, comercio };
}

/**
 * ¿El local está RECHAZADO porque lo **suspendieron**, y no porque le
 * rechazaron el alta?
 *
 * Las dos decisiones dejan el mismo estado y el mismo campo de motivo, pero
 * para el comerciante no son lo mismo —«no entraste» y «te sacaron»—, y el
 * panel se lo tiene que decir con el título correcto. La diferencia está en el
 * `RegistroDeAdmin`: se mira la última de esas dos decisiones sobre su local.
 * De ahí sólo sale la acción: quién la tomó es asunto de la Municipalidad.
 */
export async function fueSuspendido(comercioId: string): Promise<boolean> {
  const ultima = await prisma.registroDeAdmin.findFirst({
    where: {
      comercioId,
      accion: { in: ["RECHAZAR_COMERCIO", "SUSPENDER_COMERCIO"] },
    },
    select: { accion: true },
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
  });

  return ultima?.accion === "SUSPENDER_COMERCIO";
}

/** El mensaje para cuando `contextoDeAccion` devuelve `null`. */
export const MENSAJE_SIN_PERMISO =
  "Tu sesión se cerró o ya no tenés acceso a este panel. Volvé a ingresar y probá de nuevo.";

// --------------------------------------------------------------------------
// Cupones del comercio
// --------------------------------------------------------------------------

/**
 * Lo que el panel muestra de un cupón propio. Incluye `motivoPausa`, que el
 * público no ve: por qué se pausó un cupón es entre el comerciante y la
 * Municipalidad, y acá el que mira es el comerciante.
 */
const CUPON_DEL_PANEL = {
  id: true,
  titulo: true,
  detalle: true,
  sello: true,
  condiciones: true,
  vigenteDesde: true,
  vigenteHasta: true,
  diasYHorarios: true,
  cupoTotal: true,
  limitePorUsuario: true,
  tucusPorCanje: true,
  estado: true,
  pausadoPorAdmin: true,
  motivoPausa: true,
  canjesRealizados: true,
  creadoEn: true,
  _count: { select: { canjes: true } },
} satisfies Prisma.CuponSelect;

export type CuponDelPanel = Prisma.CuponGetPayload<{
  select: typeof CUPON_DEL_PANEL;
}>;

/** Más que esto no entra en una pantalla sin paginar, y ningún local lo necesita. */
export const MAXIMO_DE_CUPONES_EN_LISTA = 200;

/** Los cupones de un comercio, del más nuevo al más viejo. */
export async function listarCuponesDelComercio(
  comercioId: string,
): Promise<CuponDelPanel[]> {
  return prisma.cupon.findMany({
    where: { comercioId },
    select: CUPON_DEL_PANEL,
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    take: MAXIMO_DE_CUPONES_EN_LISTA,
  });
}

/**
 * Un cupón **de ese comercio**, o `null`.
 *
 * `null` para todo lo que no se puede mostrar: el id no es un UUID, el cupón
 * no existe o es de otro local. Desde afuera las tres cosas se ven igual —«no
 * encontrado»—, así probar ids no sirve para averiguar cuáles existen.
 */
export async function obtenerCuponDelComercio(
  comercioId: string,
  id: string,
): Promise<CuponDelPanel | null> {
  if (!esUuid(id)) return null;

  return prisma.cupon.findFirst({
    where: { id: id.toLowerCase(), comercioId },
    select: CUPON_DEL_PANEL,
  });
}

/**
 * Los códigos de un cupón que están pedidos y todavía se pueden usar.
 *
 * Es el mismo filtro con que el mostrador busca un código corto: EMITIDO y sin
 * vencer, con la hora de la aplicación. Devuelve un `where` y no una cuenta
 * porque se usa de dos formas: para contar (la pantalla, la acción) y como
 * condición de una escritura (`canjes: { none: … }`).
 */
export function filtroDeCodigosVigentes(ahora: Date): Prisma.CanjeWhereInput {
  return { estado: "EMITIDO", expiraEn: { gt: ahora } };
}

/** Cuántos códigos vigentes tiene un cupón **de ese comercio**. */
export async function contarCodigosVigentes(
  comercioId: string,
  cuponId: string,
  ahora: Date,
): Promise<number> {
  return prisma.canje.count({
    where: { ...filtroDeCodigosVigentes(ahora), cuponId, cupon: { comercioId } },
  });
}

// --------------------------------------------------------------------------
// Resumen
// --------------------------------------------------------------------------

export interface ResumenDelComercio {
  /** Cupones en estado PUBLICADO, estén o no dentro de su vigencia. */
  publicados: number;
  /** De los publicados, los que un vecino puede pedir en este instante. */
  aLaVista: number;
  /** Suma de `canjesRealizados` de todos los cupones, también los finalizados. */
  canjes: number;
  /** Publicados y en vigencia que terminan dentro de `DIAS_POR_VENCER`. */
  porVencer: number;
  borradores: number;
}

export const DIAS_POR_VENCER = 7;

/** Qué hizo ya un local de lo que hay que hacer una sola vez, al empezar. */
export async function yaEmpezo(
  comercioId: string,
): Promise<{ publico: boolean; cargo: boolean }> {
  const [cupon, compra, visita] = await Promise.all([
    // Pausado o finalizado también cuenta: alguna vez estuvo a la vista.
    prisma.cupon.findFirst({
      where: { comercioId, estado: { not: "BORRADOR" } },
      select: { id: true },
    }),
    prisma.compraConTucus.findFirst({ where: { comercioId }, select: { id: true } }),
    prisma.visita.findFirst({ where: { comercioId }, select: { id: true } }),
  ]);
  return { publico: cupon !== null, cargo: compra !== null || visita !== null };
}

/** Los números de la portada del panel. Cuatro cuentas chicas, en paralelo. */
export async function resumenDelComercio(
  comercioId: string,
  ahora: Date,
): Promise<ResumenDelComercio> {
  const limite = new Date(
    ahora.getTime() + DIAS_POR_VENCER * 24 * 60 * 60 * 1000,
  );

  const enVigencia: Prisma.CuponWhereInput = {
    comercioId,
    estado: "PUBLICADO",
    pausadoPorAdmin: false,
    vigenteDesde: { lte: ahora },
    vigenteHasta: { gte: ahora },
  };

  const [publicados, aLaVista, porVencer, borradores, suma] = await Promise.all([
    prisma.cupon.count({ where: { comercioId, estado: "PUBLICADO" } }),
    prisma.cupon.count({
      where: {
        ...enVigencia,
        OR: [
          { cupoTotal: null },
          { canjesRealizados: { lt: prisma.cupon.fields.cupoTotal } },
        ],
      },
    }),
    prisma.cupon.count({
      where: { ...enVigencia, vigenteHasta: { gte: ahora, lte: limite } },
    }),
    prisma.cupon.count({ where: { comercioId, estado: "BORRADOR" } }),
    prisma.cupon.aggregate({
      where: { comercioId },
      _sum: { canjesRealizados: true },
    }),
  ]);

  return {
    publicados,
    aLaVista,
    porVencer,
    borradores,
    canjes: suma._sum.canjesRealizados ?? 0,
  };
}
