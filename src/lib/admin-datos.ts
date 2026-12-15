import { randomUUID } from "node:crypto";

import { cache } from "react";

import {
  Prisma,
  type EstadoCanje,
  type EstadoComercio,
  type EstadoCupon,
  type Rol,
  type Rubro,
} from "@prisma/client";

import {
  fichaParaQuienMira,
  nombreParaQuienMira,
  OCULTO_EN_DEMO,
  puedeDecidirSobre,
  puedeLevantarsePausa,
  puedePausarseDesdeAdmin,
  transicionDeComercio,
  veDatosDelComercio,
  veDatosDeLaPersona,
  type DecisionDeComercio,
  type QuienMira,
} from "@/lib/admin-reglas";
import { instanteDeInvalidacion } from "@/lib/auth/sesion";
import { cuentaPorDocumento } from "@/lib/cidituc-vecino";
import { filtroALaVista } from "@/lib/consultas-publicas";
import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import { paginar } from "@/lib/paginacion";
import { requerirAdmin, type SesionApp } from "@/lib/session";
import {
  comerciosConMuchasAnulaciones,
  paresConMuchosCanjes,
  type CanjeParaSenales,
} from "@/lib/senales";

/**
 * Lo que lee y escribe el panel municipal (`/admin`).
 *
 * Es el reverso de `consultas-publicas.ts`: allá está lo que puede ver
 * cualquiera y acá **lo que sólo ve la Municipalidad** —el CUIT, el
 * responsable, la cuenta detrás de un comercio, el nombre completo de quien
 * canjeó—. Por eso este archivo no se importa desde ninguna página fuera de
 * `/admin`. Las consultas y escrituras de acá abajo no verifican quién llama:
 * eso lo hace, antes, `adminActual()` en el layout y en cada página, y
 * `requerirAdmin()` en cada acción.
 *
 * Dos reglas para las escrituras:
 *
 *  · **Lo que autoriza un cambio va en su `where`.** Aprobar es un `UPDATE …
 *    WHERE estado = 'PENDIENTE'`, no «leer, ver que está pendiente, escribir»:
 *    si dos personas deciden a la vez sobre la misma alta, la segunda no toca
 *    ninguna fila y se entera, en vez de pisar la decisión de la primera.
 *  · **El registro va en la misma transacción.** No hay decisión sin su
 *    renglón en `RegistroDeAdmin`, ni renglón de algo que no se aplicó.
 *
 * Y una para las lecturas: **toda consulta que trae datos de personas recibe
 * `quienMira`**, y es obligatorio. Para el administrador de demostración
 * (src/lib/demo-cuentas.ts) los datos personales de lo que no es de ejemplo
 * se reemplazan acá, antes de salir de este archivo: quien tenga el enlace de
 * una demostración no tiene por qué leer el CUIT de un comerciante ni el
 * nombre de un vecino. Se hace acá y no en los componentes para que el dato no
 * viaje; las reglas están en `src/lib/admin-reglas.ts`.
 *
 * El código largo de un canje (`codigo`) no se selecciona en ningún lado de
 * este archivo: la Municipalidad audita canjes, no los puede usar.
 *
 * Sólo servidor.
 */

const DIA = 24 * 60 * 60 * 1000;

// --------------------------------------------------------------------------
// Quién está mirando
// --------------------------------------------------------------------------

/**
 * La sesión de quien abre una página del panel municipal. Exige rol ADMIN
 * **contra la base**; quien no lo tiene va a su propia pantalla.
 *
 * Lo llama el layout y lo vuelve a llamar cada página, y no es redundante: al
 * navegar entre dos páginas del panel Next no vuelve a ejecutar el layout, así
 * que una página que confiara en él quedaría sin verificación propia. Con
 * `cache`, cuando sí corren los dos en el mismo render es una sola consulta.
 */
export const adminActual = cache((): Promise<SesionApp> => requerirAdmin());

/** `contains` sin distinguir mayúsculas. */
function contiene(texto: string) {
  return { contains: texto, mode: "insensitive" as const };
}

// --------------------------------------------------------------------------
// Resumen
// --------------------------------------------------------------------------

export interface ResumenMunicipal {
  /** Altas esperando revisión: lo que pide atención. */
  pendientes: number;
  aprobados: number;
  /** De los aprobados, cuántos cargó el seed (`esEjemplo`). */
  aprobadosDeEjemplo: number;
  /** Cupones que un vecino puede pedir en este instante. */
  cuponesALaVista: number;
  /** Cupones con la pausa municipal puesta. */
  pausasMunicipales: number;
  canjes7: number;
  canjes30: number;
  /** Personas distintas con al menos un canje confirmado y no anulado. */
  vecinosQueCanjearon: number;
}

/** Los números de la portada. Cuentas chicas, en paralelo. */
export async function resumenMunicipal(ahora: Date): Promise<ResumenMunicipal> {
  const hace = (dias: number): Date => new Date(ahora.getTime() - dias * DIA);

  const [
    pendientes,
    aprobados,
    aprobadosDeEjemplo,
    cuponesALaVista,
    pausasMunicipales,
    canjes7,
    canjes30,
    vecinos,
  ] = await Promise.all([
    prisma.comercio.count({ where: { estado: "PENDIENTE" } }),
    prisma.comercio.count({ where: { estado: "APROBADO" } }),
    prisma.comercio.count({ where: { estado: "APROBADO", esEjemplo: true } }),
    prisma.cupon.count({
      where: { ...filtroALaVista(ahora), comercio: { estado: "APROBADO" } },
    }),
    prisma.cupon.count({
      where: { pausadoPorAdmin: true, estado: "PAUSADO" },
    }),
    prisma.canje.count({
      where: { estado: "CANJEADO", canjeadoEn: { gte: hace(7) } },
    }),
    prisma.canje.count({
      where: { estado: "CANJEADO", canjeadoEn: { gte: hace(30) } },
    }),
    // Contar personas distintas no se puede con `count`; con `groupBy` habría
    // que traer una fila por persona para contarlas acá.
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(DISTINCT "usuarioId")::int AS "cantidad"
      FROM "canjes"
      WHERE "estado" = 'CANJEADO'
    `,
  ]);

  return {
    pendientes,
    aprobados,
    aprobadosDeEjemplo,
    cuponesALaVista,
    pausasMunicipales,
    canjes7,
    canjes30,
    vecinosQueCanjearon: vecinos[0]?.cantidad ?? 0,
  };
}

// --------------------------------------------------------------------------
// Comercios
// --------------------------------------------------------------------------

export const COMERCIOS_POR_PAGINA = 20;

const COMERCIO_EN_LISTA = {
  id: true,
  nombre: true,
  rubro: true,
  planta: true,
  numeroLocal: true,
  responsable: true,
  estado: true,
  esEjemplo: true,
  creadoEn: true,
  _count: { select: { cupones: true } },
} satisfies Prisma.ComercioSelect;

export type ComercioEnListaDeAdmin = Prisma.ComercioGetPayload<{
  select: typeof COMERCIO_EN_LISTA;
}>;

/**
 * Todos los comercios, en cualquier estado.
 *
 * Los pendientes van primero —es por lo que se entra a esta página— y eso sale
 * del orden en que está declarado el enum (PENDIENTE, APROBADO, RECHAZADO),
 * que es el orden con que PostgreSQL compara sus valores. Dentro de cada
 * estado, el alta más nueva arriba; salvo cuando se filtra por pendientes, que
 * es una cola: ahí va primero el que más espera.
 *
 * `q` busca también en lo que el público no ve —responsable, CUIT, correo de
 * la cuenta—: es como la Municipalidad suele tener identificado a un local.
 * Tiene que llegar saneado por `leerBusqueda`.
 */
export async function listarComerciosParaAdmin({
  estado,
  rubro,
  q = "",
  pagina = 1,
  quienMira,
}: {
  estado?: EstadoComercio;
  rubro?: Rubro;
  q?: string;
  pagina?: number;
  quienMira: QuienMira;
}): Promise<{
  comercios: ComercioEnListaDeAdmin[];
  total: number;
  pagina: number;
  paginas: number;
}> {
  const donde: Prisma.ComercioWhereInput = {
    ...(estado ? { estado } : {}),
    ...(rubro ? { rubro } : {}),
    ...(q
      ? {
          OR: [
            { nombre: contiene(q) },
            { numeroLocal: contiene(q) },
            // Buscar por un dato que no se muestra es otra forma de leerlo:
            // «¿hay algún comercio con este CUIT?». El administrador de
            // demostración busca sólo por lo público.
            ...(quienMira.esDemo
              ? []
              : [
                  { responsable: contiene(q) },
                  { cuit: contiene(q) },
                  { usuario: { email: contiene(q) } },
                  { usuario: { nombre: contiene(q) } },
                ]),
          ],
        }
      : {}),
  };

  const total = await prisma.comercio.count({ where: donde });
  const paginado = paginar(total, pagina, COMERCIOS_POR_PAGINA);

  const filas = await prisma.comercio.findMany({
    where: donde,
    select: COMERCIO_EN_LISTA,
    orderBy: [
      { estado: "asc" },
      { creadoEn: estado === "PENDIENTE" ? "asc" : "desc" },
      { id: "asc" },
    ],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  const comercios = filas.map((comercio) =>
    veDatosDelComercio(quienMira, comercio)
      ? comercio
      : { ...comercio, responsable: OCULTO_EN_DEMO },
  );

  return { comercios, total, pagina: paginado.pagina, paginas: paginado.paginas };
}

/** Cuántos comercios hay en cada estado, para las pestañas del listado. */
export async function contarComerciosPorEstado(): Promise<
  Record<EstadoComercio, number>
> {
  const grupos = await prisma.comercio.groupBy({
    by: ["estado"],
    _count: { _all: true },
  });

  const cuenta: Record<EstadoComercio, number> = {
    PENDIENTE: 0,
    APROBADO: 0,
    RECHAZADO: 0,
  };
  for (const grupo of grupos) cuenta[grupo.estado] = grupo._count._all;
  return cuenta;
}

/** Cuántos renglones del historial entran en la ficha de un comercio. */
const MAXIMO_DE_HISTORIAL = 100;
const MAXIMO_DE_CUPONES_EN_FICHA = 200;

/**
 * Un comercio con **todo**: lo público, lo restringido, la cuenta que lo
 * pidió, sus cupones, sus números y el historial de decisiones. `null` si el
 * id no es un UUID o no existe.
 */
export async function obtenerComercioParaAdmin(
  id: string,
  ahora: Date,
  quienMira: QuienMira,
) {
  if (!esUuid(id)) return null;
  const comercioId = id.toLowerCase();

  const comercio = await prisma.comercio.findUnique({
    where: { id: comercioId },
    select: {
      id: true,
      nombre: true,
      slug: true,
      rubro: true,
      descripcion: true,
      planta: true,
      numeroLocal: true,
      horarios: true,
      whatsapp: true,
      telefono: true,
      email: true,
      instagram: true,
      sitioWeb: true,
      logo: true,
      imagenPortada: true,
      responsable: true,
      cuit: true,
      estado: true,
      motivoRechazo: true,
      revisadoEn: true,
      revisadoPor: { select: { nombre: true } },
      esEjemplo: true,
      creadoEn: true,
      actualizadoEn: true,
      // De la cuenta, lo que identifica a la persona. Nunca `passwordHash`.
      usuario: {
        select: {
          nombre: true,
          email: true,
          documento: true,
          rol: true,
          creadoEn: true,
        },
      },
      cupones: {
        select: {
          id: true,
          titulo: true,
          sello: true,
          estado: true,
          pausadoPorAdmin: true,
          vigenteDesde: true,
          vigenteHasta: true,
          cupoTotal: true,
          canjesRealizados: true,
        },
        orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
        take: MAXIMO_DE_CUPONES_EN_FICHA,
      },
      registrosDeAdmin: {
        select: {
          id: true,
          accion: true,
          motivo: true,
          creadoEn: true,
          admin: { select: { nombre: true } },
          cupon: { select: { titulo: true } },
        },
        orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
        take: MAXIMO_DE_HISTORIAL,
      },
    },
  });
  if (!comercio) return null;

  const delComercio: Prisma.CanjeWhereInput = { cupon: { comercioId } };

  const [canjeados, anulados, vigentes, cuponesALaVista, ultimo] =
    await Promise.all([
      prisma.canje.count({ where: { ...delComercio, estado: "CANJEADO" } }),
      prisma.canje.count({ where: { ...delComercio, estado: "ANULADO" } }),
      prisma.canje.count({
        where: { ...delComercio, estado: "EMITIDO", expiraEn: { gt: ahora } },
      }),
      prisma.cupon.count({ where: { ...filtroALaVista(ahora), comercioId } }),
      prisma.canje.findFirst({
        where: { ...delComercio, estado: "CANJEADO" },
        select: { canjeadoEn: true },
        orderBy: { canjeadoEn: "desc" },
      }),
    ]);

  return {
    // Responsable, CUIT y cuenta, sólo si quien mira los puede ver.
    ...fichaParaQuienMira(quienMira, comercio),
    numeros: {
      canjeados,
      anulados,
      /** Códigos pedidos que todavía se podrían usar. */
      codigosVigentes: vigentes,
      /** Cero si el comercio no está aprobado: nada suyo se ve. */
      cuponesALaVista: comercio.estado === "APROBADO" ? cuponesALaVista : 0,
      ultimoCanje: ultimo?.canjeadoEn ?? null,
    },
  };
}

export type ComercioParaAdmin = NonNullable<
  Awaited<ReturnType<typeof obtenerComercioParaAdmin>>
>;

export type ResultadoDeDecision =
  | { ok: true; comercio: { id: string; slug: string; nombre: string } }
  | { ok: false; motivo: "no-encontrado" | "cambio" }
  | { ok: false; motivo: "no-permitido"; texto: string };

/**
 * Aplica una decisión municipal sobre el alta de un comercio.
 *
 * La regla (`transicionDeComercio`) se mira dos veces, y las dos hacen falta:
 * primero con lo leído, para poder decir **por qué** no se puede; después en el
 * `WHERE` del `UPDATE`, que es lo único que de verdad impide que dos
 * decisiones simultáneas se pisen. Con una aprobación y un rechazo saliendo a
 * la vez de dos pestañas, las dos pasan la primera mirada; el `UPDATE` de la
 * segunda espera al de la primera y, cuando le toca, la fila ya no está
 * PENDIENTE: no toca nada, no escribe registro y devuelve `cambio`.
 *
 * Qué deja cada una en el comercio:
 *
 *  · aprobar   → `revisadoEn`, `revisadoPorId`, y limpia `motivoRechazo`.
 *  · rechazar y suspender → lo mismo, con el motivo, que el comerciante lee en
 *    su panel.
 *  · reabrir   → vuelve a PENDIENTE como un alta sin revisar: sin motivo y sin
 *    revisor. Quién la había rechazado y por qué queda en el registro.
 *
 * No toca el rol de la cuenta ni sus cupones. Un local suspendido deja de
 * verse porque todas las consultas públicas piden comercio APROBADO, y sus
 * códigos emitidos dejan de poder confirmarse por lo mismo
 * (`registrarConfirmacion`); cuando se lo vuelva a aprobar, sus cupones siguen
 * como estaban.
 */
export async function decidirSobreComercio({
  comercioId,
  decision,
  motivo,
  adminId,
  adminEsDemo,
  ahora,
}: {
  comercioId: string;
  decision: DecisionDeComercio;
  /** Ya validado. Se ignora en las decisiones que no lo piden. */
  motivo: string | null;
  adminId: string;
  /** El administrador de demostración sólo decide sobre locales de ejemplo. */
  adminEsDemo: boolean;
  ahora: Date;
}): Promise<ResultadoDeDecision> {
  if (!esUuid(comercioId)) return { ok: false, motivo: "no-encontrado" };
  const id = comercioId.toLowerCase();

  const comercio = await prisma.comercio.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      nombre: true,
      estado: true,
      esEjemplo: true,
    },
  });
  if (!comercio) return { ok: false, motivo: "no-encontrado" };

  // Antes que la transición: contra lo que dice **la base** de este comercio,
  // no contra nada que haya mandado el formulario. Y de nuevo en el `WHERE`
  // de abajo, como todo lo que autoriza un cambio.
  const alcance = puedeDecidirSobre({ esDemo: adminEsDemo }, comercio);
  if (!alcance.ok) {
    return { ok: false, motivo: "no-permitido", texto: alcance.motivo };
  }

  const transicion = transicionDeComercio(comercio.estado, decision);
  if (!transicion.ok) {
    return { ok: false, motivo: "no-permitido", texto: transicion.motivo };
  }

  const motivoGuardado = transicion.pideMotivo ? motivo : null;
  // Una decisión que pide motivo no se registra sin él, llegue como llegue.
  if (transicion.pideMotivo && !motivoGuardado) {
    return {
      ok: false,
      motivo: "no-permitido",
      texto: "Esta decisión necesita un motivo.",
    };
  }

  const aplicada = await prisma.$transaction(async (tx) => {
    const { count } = await tx.comercio.updateMany({
      where: {
        id,
        estado: transicion.desde,
        ...(adminEsDemo ? { esEjemplo: true } : {}),
      },
      data:
        decision === "reabrir"
          ? {
              estado: transicion.hasta,
              motivoRechazo: null,
              revisadoEn: null,
              revisadoPorId: null,
            }
          : {
              estado: transicion.hasta,
              motivoRechazo: motivoGuardado,
              revisadoEn: ahora,
              revisadoPorId: adminId,
            },
    });
    if (count !== 1) return false;

    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: transicion.accion,
        comercioId: id,
        motivo: motivoGuardado,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return true;
  });

  if (!aplicada) return { ok: false, motivo: "cambio" };

  return {
    ok: true,
    comercio: { id: comercio.id, slug: comercio.slug, nombre: comercio.nombre },
  };
}

// --------------------------------------------------------------------------
// Cupones
// --------------------------------------------------------------------------

export const CUPONES_POR_PAGINA = 20;

const CUPON_EN_LISTA_DE_ADMIN = {
  id: true,
  titulo: true,
  sello: true,
  estado: true,
  pausadoPorAdmin: true,
  motivoPausa: true,
  vigenteDesde: true,
  vigenteHasta: true,
  cupoTotal: true,
  canjesRealizados: true,
  comercio: {
    select: { id: true, nombre: true, estado: true, esEjemplo: true },
  },
} satisfies Prisma.CuponSelect;

export type CuponEnListaDeAdmin = Prisma.CuponGetPayload<{
  select: typeof CUPON_EN_LISTA_DE_ADMIN;
}>;

/**
 * Todos los cupones, de todos los comercios, del más nuevo al más viejo.
 *
 * `aLaVista` es la misma regla que el listado público —`filtroALaVista` más
 * comercio aprobado—: lo que un vecino puede pedir en este instante.
 */
export async function listarCuponesParaAdmin({
  estado,
  comercioId,
  aLaVista = false,
  pagina = 1,
  ahora,
}: {
  estado?: EstadoCupon;
  comercioId?: string;
  aLaVista?: boolean;
  pagina?: number;
  ahora: Date;
}): Promise<{
  cupones: CuponEnListaDeAdmin[];
  total: number;
  pagina: number;
  paginas: number;
}> {
  const donde: Prisma.CuponWhereInput = {
    AND: [
      estado ? { estado } : {},
      comercioId && esUuid(comercioId)
        ? { comercioId: comercioId.toLowerCase() }
        : {},
      aLaVista
        ? { ...filtroALaVista(ahora), comercio: { estado: "APROBADO" } }
        : {},
    ],
  };

  const total = await prisma.cupon.count({ where: donde });
  const paginado = paginar(total, pagina, CUPONES_POR_PAGINA);

  const cupones = await prisma.cupon.findMany({
    where: donde,
    select: CUPON_EN_LISTA_DE_ADMIN,
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  return { cupones, total, pagina: paginado.pagina, paginas: paginado.paginas };
}

/** Más que esto no entra en un desplegable; el Mercado tiene unos 60 locales. */
const MAXIMO_DE_COMERCIOS_EN_FILTRO = 500;

/** Los comercios, para el desplegable de los filtros de cupones y canjes. */
export async function comerciosParaFiltro(): Promise<
  Array<{ id: string; nombre: string }>
> {
  return prisma.comercio.findMany({
    select: { id: true, nombre: true },
    orderBy: [{ nombre: "asc" }, { id: "asc" }],
    take: MAXIMO_DE_COMERCIOS_EN_FILTRO,
  });
}

export type ResultadoDePausa =
  | { ok: true; cupon: { id: string; titulo: string; slugDelComercio: string } }
  | { ok: false; motivo: "no-encontrado" | "cambio" }
  | { ok: false; motivo: "no-permitido"; texto: string };

const CUPON_PARA_PAUSA = {
  id: true,
  titulo: true,
  estado: true,
  pausadoPorAdmin: true,
  comercioId: true,
  comercio: { select: { slug: true, esEjemplo: true } },
} satisfies Prisma.CuponSelect;

/**
 * Pone o levanta la pausa municipal de un cupón.
 *
 *  · **Pausar**: `pausadoPorAdmin`, el motivo —que el comerciante lee en su
 *    panel— y estado PAUSADO. Desde ahí el comerciante no puede editarlo ni
 *    reanudarlo (`cupones-reglas.ts`); sí finalizarlo.
 *  · **Levantar**: vuelve a PUBLICADO y limpia el motivo. Sólo si la pausa era
 *    municipal. Si antes de la pausa municipal el cupón estaba pausado por su
 *    dueño, igual vuelve publicado: ese dato no se guarda, y quien levanta la
 *    pausa lo lee en la confirmación.
 *
 * Misma forma que `decidirSobreComercio`: la regla para poder explicar, y otra
 * vez en el `WHERE` para que dos personas a la vez no registren dos pausas.
 */
export async function cambiarPausaMunicipal({
  cuponId,
  pausar,
  motivo,
  adminId,
  adminEsDemo,
  ahora,
}: {
  cuponId: string;
  pausar: boolean;
  /** Ya validado. Sólo se usa al pausar. */
  motivo: string | null;
  adminId: string;
  /** El administrador de demostración sólo pausa cupones de locales de
   *  ejemplo. */
  adminEsDemo: boolean;
  ahora: Date;
}): Promise<ResultadoDePausa> {
  if (!esUuid(cuponId)) return { ok: false, motivo: "no-encontrado" };
  const id = cuponId.toLowerCase();

  const cupon = await prisma.cupon.findUnique({
    where: { id },
    select: CUPON_PARA_PAUSA,
  });
  if (!cupon) return { ok: false, motivo: "no-encontrado" };

  // El cupón es de ejemplo si lo es **su comercio**, según la base.
  const alcance = puedeDecidirSobre({ esDemo: adminEsDemo }, cupon.comercio);
  if (!alcance.ok) {
    return { ok: false, motivo: "no-permitido", texto: alcance.motivo };
  }

  const veredicto = pausar
    ? puedePausarseDesdeAdmin(cupon)
    : puedeLevantarsePausa(cupon);
  if (!veredicto.ok) {
    return { ok: false, motivo: "no-permitido", texto: veredicto.motivo };
  }
  if (pausar && !motivo) {
    return {
      ok: false,
      motivo: "no-permitido",
      texto: "La pausa necesita un motivo.",
    };
  }

  const aplicada = await prisma.$transaction(async (tx) => {
    const { count } = await tx.cupon.updateMany({
      where: {
        id,
        pausadoPorAdmin: !pausar,
        estado: { in: ["PUBLICADO", "PAUSADO"] },
        ...(adminEsDemo ? { comercio: { esEjemplo: true } } : {}),
      },
      data: pausar
        ? { estado: "PAUSADO", pausadoPorAdmin: true, motivoPausa: motivo }
        : { estado: "PUBLICADO", pausadoPorAdmin: false, motivoPausa: null },
    });
    if (count !== 1) return false;

    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: pausar ? "PAUSAR_CUPON" : "REANUDAR_CUPON",
        comercioId: cupon.comercioId,
        cuponId: id,
        motivo: pausar ? motivo : null,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return true;
  });

  if (!aplicada) return { ok: false, motivo: "cambio" };

  return {
    ok: true,
    cupon: {
      id: cupon.id,
      titulo: cupon.titulo,
      slugDelComercio: cupon.comercio.slug,
    },
  };
}

// --------------------------------------------------------------------------
// Canjes
// --------------------------------------------------------------------------

export const CANJES_POR_PAGINA_DE_ADMIN = 25;

/**
 * Lo que la auditoría ve de un canje. Está el nombre completo del vecino —es
 * zona restringida y es lo que permite auditar— y **no** está `codigo`, ni
 * tampoco `codigoCorto`: ninguno de los dos hace falta para revisar qué pasó.
 */
const CANJE_PARA_ADMIN = {
  id: true,
  estado: true,
  emitidoEn: true,
  expiraEn: true,
  canjeadoEn: true,
  anuladoEn: true,
  // El correo no sale de este archivo: sólo sirve para saber si la cuenta es
  // ficticia (ver `veDatosDeLaPersona`).
  usuario: { select: { nombre: true, email: true } },
  cupon: {
    select: {
      titulo: true,
      comercio: { select: { id: true, nombre: true, esEjemplo: true } },
    },
  },
} satisfies Prisma.CanjeSelect;

type FilaDeCanje = Prisma.CanjeGetPayload<{ select: typeof CANJE_PARA_ADMIN }>;

export type CanjeParaAdmin = Omit<FilaDeCanje, "usuario"> & {
  /** El nombre del vecino, o «Oculto en la demostración». */
  usuario: { nombre: string };
};

/**
 * El filtro por estado **efectivo**.
 *
 * El vencimiento es perezoso (`estadoEfectivoDelCanje`): un código que nadie
 * usó sigue diciendo EMITIDO en la base aunque haya vencido hace una semana.
 * Filtrar por la columna a secas mostraría como «sin usar» códigos muertos.
 */
function filtroPorEstadoEfectivo(
  estado: EstadoCanje,
  ahora: Date,
): Prisma.CanjeWhereInput {
  switch (estado) {
    case "EMITIDO":
      return { estado: "EMITIDO", expiraEn: { gt: ahora } };
    case "VENCIDO":
      return {
        OR: [
          { estado: "VENCIDO" },
          { estado: "EMITIDO", expiraEn: { lte: ahora } },
        ],
      };
    case "CANJEADO":
    case "ANULADO":
      return { estado };
  }
}

/**
 * Todos los canjes —también los códigos que nadie usó—, del más nuevo al más
 * viejo por la fecha en que se pidieron.
 *
 * `desde` y `hasta` son instantes ya calculados (el comienzo de un día y el
 * comienzo del siguiente, en hora de Tucumán): `hasta` queda afuera.
 */
export async function listarCanjesParaAdmin({
  comercioId,
  estado,
  desde,
  hasta,
  pagina = 1,
  ahora,
  quienMira,
}: {
  comercioId?: string;
  estado?: EstadoCanje;
  desde?: Date;
  hasta?: Date;
  pagina?: number;
  ahora: Date;
  quienMira: QuienMira;
}): Promise<{
  canjes: CanjeParaAdmin[];
  total: number;
  pagina: number;
  paginas: number;
}> {
  const donde: Prisma.CanjeWhereInput = {
    AND: [
      comercioId && esUuid(comercioId)
        ? { cupon: { comercioId: comercioId.toLowerCase() } }
        : {},
      estado ? filtroPorEstadoEfectivo(estado, ahora) : {},
      desde || hasta
        ? {
            emitidoEn: {
              ...(desde ? { gte: desde } : {}),
              ...(hasta ? { lt: hasta } : {}),
            },
          }
        : {},
    ],
  };

  const total = await prisma.canje.count({ where: donde });
  const paginado = paginar(total, pagina, CANJES_POR_PAGINA_DE_ADMIN);

  const filas = await prisma.canje.findMany({
    where: donde,
    select: CANJE_PARA_ADMIN,
    orderBy: [{ emitidoEn: "desc" }, { id: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  const canjes = filas.map(({ usuario, ...canje }) => ({
    ...canje,
    usuario: { nombre: nombreParaQuienMira(quienMira, usuario) },
  }));

  return { canjes, total, pagina: paginado.pagina, paginas: paginado.paginas };
}

/** Cuántos días para atrás miran las señales. */
export const DIAS_DE_SENALES = 30;

/**
 * Tope de canjes que se traen para calcular las señales. Con el Mercado lleno
 * son unos pocos cientos por mes; si algún día se pasara, se miran los más
 * recientes y la pantalla avisa que el cálculo es parcial.
 */
const MAXIMO_PARA_SENALES = 5000;

export interface SenalesDeAuditoria {
  pares: Array<{
    vecino: string;
    comercio: { id: string; nombre: string };
    cantidad: number;
    desde: Date;
    hasta: Date;
  }>;
  anulaciones: Array<{
    comercio: { id: string; nombre: string };
    confirmados: number;
    anulados: number;
    proporcion: number;
  }>;
  /** Hubo más canjes que el tope: las señales salen sólo de los últimos. */
  parcial: boolean;
}

/**
 * Las señales para auditoría selectiva, sobre los canjes confirmados de los
 * últimos `DIAS_DE_SENALES` días. Las reglas están en `src/lib/senales.ts`;
 * acá sólo se arma la lista y se le pone nombre a lo que salió.
 */
export async function senalesDeAuditoria(
  ahora: Date,
  quienMira: QuienMira,
): Promise<SenalesDeAuditoria> {
  const filas = await prisma.canje.findMany({
    where: {
      estado: { in: ["CANJEADO", "ANULADO"] },
      canjeadoEn: { gte: new Date(ahora.getTime() - DIAS_DE_SENALES * DIA) },
    },
    select: {
      usuarioId: true,
      estado: true,
      canjeadoEn: true,
      usuario: { select: { nombre: true, email: true } },
      cupon: { select: { comercio: { select: { id: true, nombre: true } } } },
    },
    orderBy: [{ canjeadoEn: "desc" }, { id: "asc" }],
    take: MAXIMO_PARA_SENALES + 1,
  });

  const parcial = filas.length > MAXIMO_PARA_SENALES;
  const vecinos = new Map<string, string>();
  const comercios = new Map<string, string>();
  const canjes: CanjeParaSenales[] = [];

  for (const fila of filas.slice(0, MAXIMO_PARA_SENALES)) {
    if (fila.canjeadoEn === null) continue;
    const { id, nombre } = fila.cupon.comercio;
    vecinos.set(fila.usuarioId, nombreParaQuienMira(quienMira, fila.usuario));
    comercios.set(id, nombre);
    canjes.push({
      usuarioId: fila.usuarioId,
      comercioId: id,
      estado: fila.estado,
      canjeadoEn: fila.canjeadoEn,
    });
  }

  const comercioDe = (id: string) => ({ id, nombre: comercios.get(id) ?? "—" });

  return {
    pares: paresConMuchosCanjes(canjes).map((par) => ({
      vecino: vecinos.get(par.usuarioId) ?? "—",
      comercio: comercioDe(par.comercioId),
      cantidad: par.cantidad,
      desde: par.desde,
      hasta: par.hasta,
    })),
    anulaciones: comerciosConMuchasAnulaciones(canjes).map((caso) => ({
      comercio: comercioDe(caso.comercioId),
      confirmados: caso.confirmados,
      anulados: caso.anulados,
      proporcion: caso.proporcion,
    })),
    parcial,
  };
}

// --------------------------------------------------------------------------
// Cuentas por invitación
// --------------------------------------------------------------------------

export const CUENTAS_POR_PAGINA = 20;

/**
 * Qué cuentas se administran desde `/admin/cuentas`: las que entran **con
 * contraseña** y **no son de administración**. Son las que creó la
 * Municipalidad para un comerciante.
 *
 * Es un `where` y está en un solo lugar porque es a la vez lo que se lista y
 * lo que autoriza a restablecer una clave: lo que no aparece en la lista no se
 * puede tocar desde ahí. Quedan afuera, a propósito:
 *
 *  · Las cuentas ADMIN. Su clave se cambia con `npm run db:clave`, que pasa
 *    por alguien con acceso al servidor: que un administrador pudiera
 *    restablecer la de otro desde el panel sería una forma de quedarse con su
 *    cuenta.
 *  · Las cuentas sin contraseña, o sea las de CiDiTuc. Ponerles una les
 *    abriría una segunda puerta que la persona no pidió.
 */
const CUENTA_INVITADA = {
  passwordHash: { not: null },
  rol: { not: "ADMIN" },
} satisfies Prisma.UsuarioWhereInput;

/** Sin `passwordHash`: de la contraseña sólo se muestra si es temporal. */
const CUENTA_EN_LISTA = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  claveTemporal: true,
  documento: true,
  creadoEn: true,
  creadoPor: { select: { nombre: true } },
  comercio: { select: { id: true, nombre: true, estado: true } },
} satisfies Prisma.UsuarioSelect;

export interface CuentaEnLista {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  /** Todavía no cambió la clave que le dio la administración. */
  claveTemporal: boolean;
  /** Tiene cargado el documento: puede entrar también por CiDiTuc. */
  conDocumento: boolean;
  creadoEn: Date;
  /** Nulo si no la creó nadie desde el panel (las de prueba del seed). */
  creadoPor: { nombre: string } | null;
  comercio: { id: string; nombre: string; estado: EstadoComercio } | null;
}

/**
 * Las cuentas invitadas, la más nueva arriba.
 *
 * `q` busca por nombre o correo y tiene que llegar saneado por
 * `leerBusqueda`. El documento no viaja a la página: alcanza con saber si
 * está.
 */
export async function listarCuentasInvitadas({
  q = "",
  pagina = 1,
  quienMira,
}: {
  q?: string;
  pagina?: number;
  quienMira: QuienMira;
}): Promise<{
  cuentas: CuentaEnLista[];
  total: number;
  pagina: number;
  paginas: number;
  /**
   * Cuántas cuentas hay que quien mira no puede ver. Siempre 0 para un
   * administrador de verdad, y 0 también cuando hay búsqueda: si no, buscar
   * un correo y mirar este número diría si esa persona tiene cuenta.
   */
  ocultas: number;
}> {
  // El administrador de demostración sólo ve las cuentas ficticias (las del
  // seed, con correo `.invalid`). Las de comerciantes reales no se listan ni
  // se pueden buscar: va en el `where`, no en un filtro posterior. Es el
  // `esCuentaFicticia` de `admin-reglas.ts`, dicho en SQL.
  const visibles: Prisma.UsuarioWhereInput = quienMira.esDemo
    ? { email: { endsWith: ".invalid", mode: "insensitive" } }
    : {};

  const donde: Prisma.UsuarioWhereInput = {
    AND: [
      CUENTA_INVITADA,
      visibles,
      q ? { OR: [{ nombre: contiene(q) }, { email: contiene(q) }] } : {},
    ],
  };

  const ocultas =
    quienMira.esDemo && !q
      ? await prisma.usuario.count({
          where: { AND: [CUENTA_INVITADA, { NOT: visibles }] },
        })
      : 0;

  const total = await prisma.usuario.count({ where: donde });
  const paginado = paginar(total, pagina, CUENTAS_POR_PAGINA);

  const filas = await prisma.usuario.findMany({
    where: donde,
    select: CUENTA_EN_LISTA,
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  const cuentas = filas.map(({ documento, ...cuenta }) => ({
    ...cuenta,
    conDocumento: Boolean(documento),
  }));

  return {
    cuentas,
    total,
    pagina: paginado.pagina,
    paginas: paginado.paginas,
    ocultas,
  };
}

/** ¿Es el error de Prisma por una restricción única (P2002)? */
function esChoqueDeUnicidad(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export type ResultadoDeCuentaNueva =
  | { ok: true; cuenta: { id: string; nombre: string; email: string } }
  | { ok: false; motivo: "correo-en-uso" | "documento-en-uso" };

/**
 * Crea la cuenta de un comerciante y lo anota, en una sola transacción.
 *
 * Recibe el **hash** de la clave temporal, no la clave: de esta función para
 * abajo —la base, el registro— la clave no existe.
 *
 * La cuenta nace VECINO, como cualquiera: a COMERCIANTE la pasa el pedido de
 * alta de su local (`pedirAltaDeComercio`), igual que a quien entra por
 * CiDiTuc. Así hay un solo circuito de alta y no dos.
 *
 * El documento, si viene, es lo que le va a permitir a esa persona entrar a
 * esta misma cuenta por CiDiTuc (`cuentaPorDocumento`). Por eso no se acepta
 * uno que ya es de otra cuenta: la búsqueda se queda con la más antigua, y la
 * nueva sería una cuenta a la que su dueño no llega nunca por esa puerta.
 *
 * El correo se mira antes para dar un mensaje claro, pero lo que de verdad
 * impide el duplicado es el `UNIQUE` de la columna: dos altas simultáneas con
 * el mismo correo pasan las dos la primera mirada, y la segunda choca.
 */
export async function crearCuentaInvitada({
  nombre,
  email,
  documento,
  passwordHash,
  adminId,
  ahora,
}: {
  nombre: string;
  /** Ya normalizado: sin espacios y en minúsculas. */
  email: string;
  /** Sólo dígitos, o `null`. */
  documento: string | null;
  passwordHash: string;
  adminId: string;
  ahora: Date;
}): Promise<ResultadoDeCuentaNueva> {
  const existente = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existente) return { ok: false, motivo: "correo-en-uso" };

  if (documento && (await cuentaPorDocumento(documento))) {
    return { ok: false, motivo: "documento-en-uso" };
  }

  const id = randomUUID();

  try {
    await prisma.$transaction([
      prisma.usuario.create({
        data: {
          id,
          email,
          nombre,
          rol: "VECINO",
          passwordHash,
          claveTemporal: true,
          documento,
          creadoPorId: adminId,
          creadoEn: ahora,
        },
        select: { id: true },
      }),
      prisma.registroDeAdmin.create({
        data: {
          id: randomUUID(),
          adminId,
          accion: "CREAR_CUENTA",
          usuarioId: id,
          creadoEn: ahora,
        },
        select: { id: true },
      }),
    ]);
  } catch (error) {
    if (esChoqueDeUnicidad(error)) return { ok: false, motivo: "correo-en-uso" };
    throw error;
  }

  return { ok: true, cuenta: { id, nombre, email } };
}

export type ResultadoDeRestablecer =
  | { ok: true; cuenta: { id: string; nombre: string; email: string } }
  | { ok: false; motivo: "no-encontrada" | "es-admin" | "sin-clave" };

/**
 * Le pone a una cuenta invitada una clave temporal nueva y le cierra las
 * sesiones, anotándolo en la misma transacción.
 *
 * Igual que al crear, recibe el hash y no la clave.
 *
 * Lo que autoriza el cambio va en el `WHERE` (`CUENTA_INVITADA`): si entre la
 * lectura y la escritura la cuenta pasó a ADMIN, el `UPDATE` no toca nada y no
 * queda registro de algo que no pasó.
 *
 * **Cierra las sesiones** moviendo `sesionesValidasDesde`: se restablece una
 * clave porque la persona la perdió o porque la sabe alguien más, y en el
 * segundo caso dejar vivas las sesiones abiertas no arregla nada. Acá la
 * fecha va al segundo **siguiente** y no al actual, que es lo que hace
 * `instanteDeInvalidacion` a secas: aquélla cede el segundo en curso porque
 * acto seguido se emite un token nuevo (cambio de clave, cambio de rol), y acá
 * no se emite ninguno. Así no sobrevive ni un token emitido una décima antes.
 * Lo que se cede es que la clave nueva no sirve para entrar durante lo que
 * queda de ese segundo, que no le alcanza a nadie ni para copiarla.
 */
export async function restablecerClaveDeCuenta({
  usuarioId,
  passwordHash,
  adminId,
  ahora,
}: {
  usuarioId: string;
  passwordHash: string;
  adminId: string;
  ahora: Date;
}): Promise<ResultadoDeRestablecer> {
  if (!esUuid(usuarioId)) return { ok: false, motivo: "no-encontrada" };
  const id = usuarioId.toLowerCase();

  const cuenta = await prisma.usuario.findUnique({
    where: { id },
    select: { id: true, nombre: true, email: true, rol: true },
  });
  if (!cuenta) return { ok: false, motivo: "no-encontrada" };
  if (cuenta.rol === "ADMIN") return { ok: false, motivo: "es-admin" };

  const aplicada = await prisma.$transaction(async (tx) => {
    const { count } = await tx.usuario.updateMany({
      where: { id, ...CUENTA_INVITADA },
      data: {
        passwordHash,
        claveTemporal: true,
        sesionesValidasDesde: new Date(
          instanteDeInvalidacion(ahora).getTime() + 1000,
        ),
      },
    });
    if (count !== 1) return false;

    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: "RESTABLECER_CLAVE",
        usuarioId: id,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return true;
  });

  // Existe y no es ADMIN: lo que queda es que no tenga contraseña.
  if (!aplicada) return { ok: false, motivo: "sin-clave" };

  return {
    ok: true,
    cuenta: { id: cuenta.id, nombre: cuenta.nombre, email: cuenta.email },
  };
}

// --------------------------------------------------------------------------
// Actividad
// --------------------------------------------------------------------------

export const REGISTROS_POR_PAGINA = 30;

const REGISTRO_EN_LISTA = {
  id: true,
  accion: true,
  motivo: true,
  creadoEn: true,
  admin: { select: { nombre: true } },
  comercio: { select: { id: true, nombre: true } },
  cupon: { select: { titulo: true } },
  // La cuenta, en las acciones sobre una cuenta (crearla, restablecerle la
  // clave). Nombre y correo: es como la administración la tiene identificada.
  usuario: { select: { id: true, nombre: true, email: true } },
} satisfies Prisma.RegistroDeAdminSelect;

export type RegistroEnLista = Prisma.RegistroDeAdminGetPayload<{
  select: typeof REGISTRO_EN_LISTA;
}>;

/** El registro de lo que se hizo desde el panel municipal, lo último primero. */
export async function listarActividad(
  pagina: number,
  quienMira: QuienMira,
): Promise<{
  registros: RegistroEnLista[];
  total: number;
  pagina: number;
  paginas: number;
}> {
  const total = await prisma.registroDeAdmin.count();
  const paginado = paginar(total, pagina, REGISTROS_POR_PAGINA);

  const filas = await prisma.registroDeAdmin.findMany({
    select: REGISTRO_EN_LISTA,
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  // La cuenta sobre la que se actuó (crearla, restablecerle la clave) es de
  // un comerciante: para el administrador de demostración va sin nombre y
  // sin correo. El correo vacío le dice a la página que no arme el enlace.
  const registros = filas.map((registro) =>
    registro.usuario && !veDatosDeLaPersona(quienMira, registro.usuario)
      ? { ...registro, usuario: { id: "", nombre: OCULTO_EN_DEMO, email: "" } }
      : registro,
  );

  return { registros, total, pagina: paginado.pagina, paginas: paginado.paginas };
}
